import { randomUUID } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { z } from 'zod';
import type { Provider, ProviderInput, ExplicitMessage, Context, RuntimeLimits, FailureDiagnostic, GenerationResolution, JsonShape, RequestRuntimeEvidence } from '@circuits/contracts';
import { providerInputSchema, buildChatPayload, runtimeLimitsSchema, dialectSchema, generationSchema, resolveGeneration, nativeSchemaSupported, modelPriceSchema } from '@circuits/contracts';
import { abortable, CallLimits, resolveRequestRuntime } from './runtime-limits.ts';
import type { RuntimeClock } from './runtime-limits.ts';
import type { ProviderGateway } from '../application/port.ts';
import type { Store } from '../../../shared/store.ts';
import { SafeError } from '../../../shared/errors.ts';

type Row = { id: string; alias: string; endpoint: string; model: string; stream: number; revision: number; secret: string | null; runtime_limits:string|null; generation_profile:string|null; model_price:string|null };
function limitsFor(row:Row):RuntimeLimits {
  return runtimeLimitsSchema.parse(row.runtime_limits ? JSON.parse(row.runtime_limits) : {});
}
const denied = new BlockList();
for (const [ip, bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const) denied.addSubnet(ip, bits, 'ipv4');
function fail(message: string): never { throw new SafeError('PROVIDER', message, 422); }
function responseAdvice(status:number|undefined) {
  const advice:Record<number,string>={
    400:'Check the API dialect and generation parameters in Models & Providers.',
    401:'Check the provider API key.',
    404:'Check the base URL and model ID.',
    429:'Check the provider quota or rate limit before trying again.'
  };
  return status===undefined?'':advice[status]?' '+advice[status]:'';
}
export function normalizeEndpoint(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { return fail('Invalid endpoint'); }
  if (url.username || url.password || url.search || url.hash) return fail('Endpoint cannot contain credentials, query or fragment');
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
  if (!(url.protocol === 'https:' || (local && url.protocol === 'http:'))) return fail('Use HTTPS or explicit loopback HTTP');
  if (url.hostname.startsWith('[') || (!local && isIP(url.hostname) && denied.check(url.hostname, 'ipv4'))) return fail('Private network endpoints are not allowed');
  return url.origin + url.pathname.replace(/\/+$/, '');
}
export function isLoopbackEndpoint(endpoint: string) {
  const host = new URL(endpoint).hostname;
  return host === 'localhost' || host === '127.0.0.1';
}
function generationFor(row:Row) {
  return z.object({dialect:dialectSchema,reasoningModel:z.boolean().optional(),streamUsage:z.boolean().optional(),generationDefaults:generationSchema.optional()}).parse(
    row.generation_profile ? JSON.parse(row.generation_profile) : {dialect:'generic'});
}
function dto(row: Row, trusted: boolean, envKey?:string): Provider {
  return { id: row.id, alias: row.alias, endpoint: row.endpoint, model: row.model, stream: !!row.stream, ...generationFor(row), ...(row.model_price ? {price:modelPriceSchema.parse(JSON.parse(row.model_price))} : {}), runtimeLimits:limitsFor(row), revision: row.revision, trusted, hasKey: !!row.secret || (row.id==='environment' && !!envKey), ...(row.id==='environment' ? {managed:true} : {}) };
}
export class Providers implements ProviderGateway {
  private envEnabled=false;
  private envKey?:string;
  constructor(private store: Store, private readonly timeoutMs?:number, private readonly clock?:RuntimeClock) {
    const endpoint=process.env.CIRCUITS_PROVIDER_ENDPOINT, model=process.env.CIRCUITS_PROVIDER_MODEL;
    this.envKey=process.env.CIRCUITS_PROVIDER_KEY;
    const deadline=process.env.CIRCUITS_PROVIDER_REQUEST_DEADLINE_SECONDS;
    const inactivity=process.env.CIRCUITS_PROVIDER_STREAM_INACTIVITY_SECONDS;
    const tokens=process.env.CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS;
    if (endpoint || model || this.envKey || deadline!==undefined || inactivity!==undefined || tokens!==undefined) {
      if (!endpoint || !model) throw new SafeError('PROVIDER','Environment provider requires endpoint and model',500);
      const limits=runtimeLimitsSchema.safeParse({
        ...(deadline!==undefined ? {requestDeadlineSeconds:Number(deadline)} : {}),
        ...(inactivity!==undefined ? {streamInactivitySeconds:Number(inactivity)} : {}),
        ...(tokens!==undefined ? {maxOutputTokens:Number(tokens)} : {})
      });
      if (!limits.success) throw new SafeError('PROVIDER','Invalid environment provider runtime limits',500);
      const normalized=normalizeEndpoint(endpoint);
      const collision=this.store.db.prepare('SELECT id FROM providers WHERE alias=? AND id<>?').get('environment','environment');
      if(collision) throw new SafeError('PROVIDER','Environment alias is already in use',500);
      this.store.db.prepare('DELETE FROM provider_trust WHERE provider_id=? AND endpoint<>?').run('environment',normalized);
      this.store.db.prepare(`INSERT INTO providers (id,alias,endpoint,model,stream,revision,secret,runtime_limits) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET endpoint=excluded.endpoint, model=excluded.model, stream=excluded.stream, revision=providers.revision+1, secret=NULL, runtime_limits=excluded.runtime_limits`)
        .run('environment','environment',normalized,model,1,1,null,JSON.stringify(limits.data));
      this.envEnabled=true;
    }
  }
  private dto(row:Row) {
    const trust=this.store.db.prepare('SELECT endpoint FROM provider_trust WHERE provider_id=?').get(row.id) as {endpoint:string} | undefined;
    const preferred=this.store.db.prepare('SELECT provider_id FROM default_provider WHERE id=1').get() as {provider_id:string}|undefined;
    return {...dto(row,isLoopbackEndpoint(row.endpoint) || trust?.endpoint===row.endpoint,this.envKey),isDefault:preferred?.provider_id===row.id};
  }
  private requireTrust(profile:Provider) {
    if (!profile.trusted) throw new SafeError('TRUST_REQUIRED','Trust this external destination in provider settings first',403);
    return profile;
  }
  trust(id:string, revision:number, endpoint:string) {
    const row=this.row(id);
    if (row.revision!==revision || row.endpoint!==endpoint) throw new SafeError('STALE','Provider changed',409);
    this.store.db.prepare('INSERT INTO provider_trust VALUES (?,?) ON CONFLICT(provider_id) DO UPDATE SET endpoint=excluded.endpoint').run(id,endpoint);
    return this.dto(row);
  }
  list(): Provider[] { return (this.store.db.prepare('SELECT * FROM providers ORDER BY alias').all() as Row[]).filter(r=>r.id!=='environment' || this.envEnabled).map(r=>this.dto(r)); }
  row(id: string): Row {
    if(id==='environment' && !this.envEnabled) throw new SafeError('PROVIDER','Environment provider is unavailable',422);
    const row = this.store.db.prepare('SELECT * FROM providers WHERE id=?').get(id) as Row | undefined;
    if (!row) throw new SafeError('NOT_FOUND', 'Provider not found', 404);
    return row;
  }
  alias(alias: string): Provider {
    const row = this.store.db.prepare('SELECT * FROM providers WHERE alias=?').get(alias) as Row | undefined;
    if (!row) throw new SafeError('PROVIDER', 'Select a configured provider: ' + (alias || 'none'), 422);
    return this.dto(row);
  }
  bindings(workflowId:string): Record<string,string> {
    return Object.fromEntries((this.store.db.prepare('SELECT alias,provider_id FROM provider_bindings WHERE workflow_id=? ORDER BY alias').all(workflowId) as {alias:string;provider_id:string}[]).map(r=>[r.alias,r.provider_id]));
  }
  bind(workflowId:string, alias:string, providerId:string) {
    if (!/^[a-zA-Z0-9_-]{1,200}$/.test(alias)) throw new SafeError('BINDING','Invalid provider alias',422);
    this.row(providerId);
    this.store.db.prepare('INSERT INTO provider_bindings VALUES (?,?,?) ON CONFLICT(workflow_id,alias) DO UPDATE SET provider_id=excluded.provider_id').run(workflowId,alias,providerId);
    return this.bindings(workflowId);
  }
  setDefault(id:string) {
    const profile=this.requireTrust(this.dto(this.row(id)));
    this.store.db.prepare('INSERT INTO default_provider VALUES (1,?) ON CONFLICT(id) DO UPDATE SET provider_id=excluded.provider_id').run(id);
    return this.dto(this.row(profile.id));
  }
  clearDefault(id:string) {
    const row=this.row(id);
    this.store.db.prepare('DELETE FROM default_provider WHERE id=1 AND provider_id=?').run(id);
    return this.dto(row);
  }
  resolveBinding(binding:string|undefined,alias:string,allowDefault=false):Provider {
    const preferred=this.store.db.prepare('SELECT provider_id FROM default_provider WHERE id=1').get() as {provider_id:string}|undefined;
    const id=binding ?? (allowDefault?preferred?.provider_id:undefined);
    if (!id) throw new SafeError('PROVIDER','Select a configured provider: ' + (alias || 'none'),422);
    return this.requireTrust(this.dto(this.row(id)));
  }
  bound(workflowId:string,alias:string,allowDefault=false):Provider {return this.resolveBinding(this.bindings(workflowId)[alias],alias,allowDefault);}
  async discover(id:string, revision:number):Promise<{supported:boolean;models:string[]}> {
    const row=this.row(id);
    if(row.revision!==revision) throw new SafeError('STALE','Provider changed',409);
    this.requireTrust(this.dto(row));
    const key=row.id==='environment'?this.envKey:row.secret?this.store.decrypt(row.secret,row.id,row.endpoint):undefined;
    return this.listModels(row.endpoint,key);
  }
  async discoverDraft(endpoint:string,key?:string,trustEndpoint?:boolean) {
    const normalized=normalizeEndpoint(endpoint);
    if(!isLoopbackEndpoint(normalized) && !trustEndpoint)
      throw new SafeError('TRUST_REQUIRED','Trust this external destination before discovering models',403);
    return this.listModels(normalized,key);
  }
  private async listModels(endpoint:string,key?:string):Promise<{supported:boolean;models:string[]}> {
    const url=new URL(endpoint+'/models');
    const local=isLoopbackEndpoint(endpoint);
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),15000);
    let response:import('node:http').IncomingMessage|undefined;
    try {
      let address='127.0.0.1';
      if(!local) {
        const addresses=await abortable(lookup(url.hostname,{all:true,family:4}),controller.signal);
        if(!addresses.length || addresses.some(a=>a.family!==4 || denied.check(a.address,'ipv4')))
          throw new SafeError('PROVIDER','Provider resolves to a private or reserved address',422);
        address=addresses[0]!.address;
      }
      response=await new Promise<import('node:http').IncomingMessage>((resolve,reject)=>{
        const req=(url.protocol==='https:'?httpsRequest:httpRequest)(url,{
          method:'GET',signal:controller.signal,headers:key?{authorization:'Bearer '+key}:{},
          lookup:(_host,_options,callback)=>callback(null,address,4)
        },resolve);
        req.on('error',reject);req.end();
      });
      if(response.statusCode===404 || response.statusCode===405 || response.statusCode===501)
        return {supported:false,models:[]};
      if(response.statusCode!==200) throw new SafeError('PROVIDER_RESPONSE','Model discovery returned HTTP '+response.statusCode,502);
      const chunks:Buffer[]=[];let size=0;
      for await(const chunk of response) {
        const b=Buffer.from(chunk);size+=b.length;
        if(size>1048576) throw new SafeError('PROVIDER_RESPONSE','Model list exceeds 1 MiB',502);
        chunks.push(b);
      }
      let body:unknown;
      try {body=JSON.parse(Buffer.concat(chunks).toString('utf8'));} catch {
        throw new SafeError('PROVIDER_RESPONSE','Endpoint returned an invalid JSON model list',502);
      }
      const parsed=z.object({data:z.array(z.object({id:z.string().min(1).max(200)})).max(10000)}).safeParse(body);
      if(!parsed.success) throw new SafeError('PROVIDER_RESPONSE','Endpoint returned an unsupported model list',502);
      return {supported:true,models:[...new Set(parsed.data.data.map(m=>m.id))]};
    } catch(e) {
      if(e instanceof SafeError) throw e;
      throw new SafeError('PROVIDER_CONNECTION',controller.signal.aborted?'Model discovery timed out':'Cannot read model list from the server',502);
    } finally {clearTimeout(timer);response?.destroy();}
  }
  save(raw: unknown, id?: string): Provider {
    const parsed = providerInputSchema.safeParse(raw);
    if (!parsed.success) throw new SafeError('VALIDATION', 'Invalid provider settings', 422);
    const input: ProviderInput = parsed.data;
    if(id==='environment' || input.alias==='environment') throw new SafeError('PROVIDER','Environment profile is read-only',422);
    const endpoint = normalizeEndpoint(input.endpoint);
    const old = id ? this.row(id) : undefined;
    const previous=old?generationFor(old):undefined;
    const generationProfile={dialect:input.dialect ?? previous?.dialect ?? 'generic',
      reasoningModel:input.reasoningModel ?? previous?.reasoningModel ?? false,
      streamUsage:input.streamUsage ?? previous?.streamUsage ?? false,
      generationDefaults:input.generationDefaults ?? previous?.generationDefaults ?? {}};
    try {resolveGeneration({dialect:generationProfile.dialect,reasoningModel:generationProfile.reasoningModel,profile:generationProfile.generationDefaults,legacyMax:(input.runtimeLimits ?? (old?limitsFor(old):runtimeLimitsSchema.parse({}))).maxOutputTokens});}
    catch(e) {throw new SafeError('GENERATION',e instanceof Error?e.message:'Invalid generation defaults',422);}
    const keyId = id ?? randomUUID();
    const alreadyTrusted=old?.endpoint===endpoint && this.dto(old).trusted;
    if (!isLoopbackEndpoint(endpoint) && !alreadyTrusted && !input.trustEndpoint)
      throw new SafeError('TRUST_REQUIRED','Explicitly trust this external destination before saving',403);
    let secret = old?.secret ?? null;
    if (old && old.endpoint !== endpoint && secret && !input.key && !input.removeKey) throw new SafeError('KEY', 'Replace or remove the key when changing endpoint', 422);
    if (input.removeKey) secret = null;
    if (input.key) secret = this.store.encrypt(input.key, keyId, endpoint);
    const duplicate = this.store.db.prepare('SELECT id FROM providers WHERE alias=?').get(input.alias) as { id: string } | undefined;
    if (duplicate && duplicate.id !== keyId) throw new SafeError('CONFLICT', 'Provider alias already exists', 409);
    this.store.transaction(()=>{
      this.store.db.prepare(`INSERT INTO providers (id,alias,endpoint,model,stream,revision,secret,runtime_limits) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET alias=excluded.alias, endpoint=excluded.endpoint, model=excluded.model, stream=excluded.stream, revision=excluded.revision, secret=excluded.secret, runtime_limits=excluded.runtime_limits`)
        .run(keyId,input.alias,endpoint,input.model,Number(input.stream),(old?.revision ?? 0)+1,secret,JSON.stringify(input.runtimeLimits ?? (old ? {...limitsFor(old),...(old.model!==input.model || old.endpoint!==endpoint ? {contextWindowTokens:undefined} : {})} : runtimeLimitsSchema.parse({}))));
      const price=input.price===undefined ? (old && old.model===input.model && old.endpoint===endpoint ? old.model_price : null) : input.price===null ? null : JSON.stringify(input.price);
      this.store.db.prepare('UPDATE providers SET model_price=? WHERE id=?').run(price,keyId);
      this.store.db.prepare('UPDATE providers SET generation_profile=? WHERE id=?').run(JSON.stringify(generationProfile),keyId);
      if (old?.endpoint!==endpoint) this.store.db.prepare('DELETE FROM provider_trust WHERE provider_id=?').run(keyId);
      if (!isLoopbackEndpoint(endpoint) && input.trustEndpoint)
        this.store.db.prepare('INSERT INTO provider_trust VALUES (?,?) ON CONFLICT(provider_id) DO UPDATE SET endpoint=excluded.endpoint').run(keyId,endpoint);
    });
    return this.dto(this.row(keyId));
  }
  async infer(profile: Provider, system: string, input: string, signal: AbortSignal,
    onDelta: (s: string) => void, onUsage: (u: Record<string,number>, final?:boolean) => void, onSend: (payload: Record<string,unknown>, runtime:RequestRuntimeEvidence) => void, extra?:{tools?:import('@circuits/contracts').ModelTool[];context?:Context;memory?:ExplicitMessage[];generation?:GenerationResolution;structured?:{schema:JsonShape;mode:'local'|'native'};onModel?:(model:string)=>void;onReasoning?:(text:string)=>void}): Promise<string> {
    const row = this.row(profile.id);
    this.requireTrust(this.dto(row));
    if (row.revision !== profile.revision) throw new SafeError('STALE', 'Provider changed since approval', 409);
    const limits=limitsFor(row);
    const gp=generationFor(row);
    let generation:GenerationResolution;
    try {
      generation=resolveGeneration({dialect:gp.dialect,reasoningModel:gp.reasoningModel,legacyMax:limits.maxOutputTokens,
        profile:gp.generationDefaults,connected:extra?.generation?.effective});
    } catch(e) {throw new SafeError('GENERATION',e instanceof Error?e.message:'Invalid generation settings',422);}
    if(extra?.structured?.mode==='native' && gp.dialect!=='openai') throw new SafeError('STRUCTURED','Native schema output requires the OpenAI dialect',422);
    const structured=extra?.structured;
    if(structured?.mode==='native' && !nativeSchemaSupported(structured.schema))
      throw new SafeError('STRUCTURED','Native schema requires an object root and all properties required',422);
    const instructions=structured?.mode==='local' ? '\nReturn only JSON matching this schema. Do not use Markdown fences.\n'+JSON.stringify(structured.schema) : '';
    const payload = buildChatPayload({model:row.model,stream:!!row.stream,system:system+instructions,input,tools:extra?.tools,context:extra?.context,memory:extra?.memory,apiFields:generation.apiFields});
    if(row.stream && (gp.dialect==='openai' || gp.streamUsage)) Object.assign(payload,{stream_options:{include_usage:true}});
    if(structured?.mode==='native') Object.assign(payload,{response_format:{type:'json_schema',json_schema:{name:'circuit_result',strict:true,schema:structured.schema}}});
    const body = JSON.stringify(payload);
    if (Buffer.byteLength(body) > 262144) throw new SafeError('LIMIT', 'Request exceeds 256 KiB', 422);
    const url = new URL(row.endpoint + '/chat/completions');
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    const runtime=resolveRequestRuntime(limits,!!row.stream,this.timeoutMs);
    const timing=new CallLimits(limits,!!row.stream,this.clock,runtime.requestDeadlineMs);
    const combined=AbortSignal.any([signal,timing.signal]);
    let stage: 'connecting'|'reading'|'streaming' = 'connecting';
    let response:import('node:http').IncomingMessage|undefined;
    let request:import('node:http').ClientRequest|undefined;
    let responseBytes=0;
    const diagnostic=():Omit<FailureDiagnostic,'code'>=>({stage,elapsedMs:timing.elapsedMs,responseBytes,requestRuntime:runtime,
      phase:stage==='reading'?'reading':timing.phase});
    try {
      if (combined.aborted) throw new Error('Aborted');
      let address = '127.0.0.1';
      if (!local) {
        const addresses=await abortable(lookup(url.hostname,{all:true,family:4}),combined);
        if (!addresses.length || addresses.some(a => a.family !== 4 || denied.check(a.address, 'ipv4'))) return fail('Provider resolves to a private or reserved address');
        address = addresses[0]!.address;
      }
      const key = row.id==='environment' ? this.envKey : row.secret ? this.store.decrypt(row.secret, row.id, row.endpoint) : undefined;
      timing.check();
      if (combined.aborted) throw new Error('Aborted');
      onSend(payload,runtime);
      response = await new Promise<import('node:http').IncomingMessage>((resolve, reject) => {
        request = (url.protocol === 'https:' ? httpsRequest : httpRequest)(url, {
          method: 'POST', signal: combined,
          headers: { 'content-type': 'application/json', ...(key ? { authorization: 'Bearer ' + key } : {}) },
          lookup: (_host, _options, callback) => callback(null, address, 4)
        }, resolve);
        request.on('error', reject); request.end(body);
      });
      if (response.statusCode !== 200) {
        const httpStatus=response.statusCode;
        throw new SafeError('PROVIDER_RESPONSE', 'Provider returned HTTP ' + httpStatus + responseAdvice(httpStatus), 502, {...diagnostic(),httpStatus});
      }
      stage = row.stream ? 'streaming' : 'reading';
      let output = '';
      let toolName='',toolArguments='',toolFinished=false;
      const toolPart=(index:number,name?:string,args?:string)=>{
        if(!extra?.tools?.length || index!==0 || toolFinished) throw new SafeError('INVALID_TOOL','Unexpected tool call',502);
        toolName+=name ?? '';toolArguments+=args ?? '';
        if(toolName.length>80 || toolArguments.length>8192) throw new SafeError('LIMIT','Tool call exceeds limits',422);
      };
      const toolReply=()=>{
        if(!toolFinished || !extra?.tools?.some(t=>t.name===toolName) || output.trim())
          throw new SafeError('INVALID_TOOL','Invalid or unsupported tool call',502);
        return JSON.stringify({kind:'tool',name:toolName,arguments:toolArguments});
      };
      const add = (s: string) => {
        timing.check();
        if (combined.aborted) throw new Error('Aborted');
        output += s;
        if (Buffer.byteLength(output) > runtime.maxOutputBytes) throw new SafeError('LIMIT', 'Output exceeds 256 KiB', 422);
        if (s) onDelta(s);
      };
      const usage = (u: unknown,final=false) => {
        if (!u || typeof u !== 'object') return;
        const obj = u as Record<string,unknown>;
        const safe: Record<string,number> = {};
        const take=(key:string,value:unknown)=>{if(typeof value==='number' && Number.isSafeInteger(value) && value>=0) safe[key]=value;};
        for (const k of ['prompt_tokens','completion_tokens','total_tokens']) take(k,obj[k]);
        const details=(v:unknown)=>v && typeof v==='object' ? v as Record<string,unknown> : {};
        take('cached_tokens',details(obj.prompt_tokens_details).cached_tokens ?? obj.cached_tokens);
        take('reasoning_tokens',details(obj.completion_tokens_details).reasoning_tokens ?? obj.reasoning_tokens);
        if (Object.keys(safe).length) onUsage(safe,final);
      };
      const modelIdentity=(data:unknown)=>{
        if(data && typeof data==='object' && 'model' in data && typeof data.model==='string' && data.model.length>0 && data.model.length<=200) extra?.onModel?.(data.model);
      };
      if (!row.stream) {
        const chunks: Buffer[] = [];
        for await (const chunk of response) {
          const b = Buffer.from(chunk); responseBytes += b.length;
          if (responseBytes > runtime.maxResponseBytes) throw new SafeError('RESPONSE_LIMIT','Response exceeds 1 MiB',422,{...diagnostic(),limitBytes:runtime.maxResponseBytes});
          chunks.push(b);
        }
        const parsed:unknown=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (parsed && typeof parsed==='object' && 'error' in parsed) throw new SafeError('PROVIDER_RESPONSE','Provider reported a response error',502);
        modelIdentity(parsed);
        const data = z.object({choices:z.array(z.object({message:z.object({content:z.string().nullable().optional(),
          tool_calls:z.array(z.object({type:z.literal('function'),function:z.object({name:z.string(),arguments:z.string()})})).max(1).optional()}),
          finish_reason:z.string()})).min(1),usage:z.unknown().optional()}).parse(parsed);
        usage(data.usage,true);
        const choice=data.choices[0]!;
        if(choice.finish_reason==='tool_calls' && choice.message.tool_calls?.length===1) {
          if(choice.message.content?.trim()) throw new SafeError('INVALID_TOOL','Mixed text and tool call',502);
          const f=choice.message.tool_calls[0]!.function;toolPart(0,f.name,f.arguments);toolFinished=true;
        }
        else {
          if(choice.finish_reason!=='stop' || choice.message.tool_calls?.length) throw new SafeError('INVALID_RESPONSE','Provider did not finish normally',502);
          add(choice.message.content ?? '');
        }
      } else {
        const decoder = new TextDecoder();
        let pending = '', done = false, finish = false;
        const consume = (frame: string) => {
          if (Buffer.byteLength(frame)>runtime.maxFrameBytes!) throw new SafeError('STREAM_LIMIT','Stream frame exceeds 1 MiB',422,{...diagnostic(),limitBytes:runtime.maxFrameBytes!});
          const data = frame.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
          if (!data) return;
          if (done) throw new SafeError('INVALID_STREAM', 'Unexpected data after stream end', 502);
          if (data === '[DONE]') { done = true; return; }
          const parsed:unknown=JSON.parse(data);
          if (parsed && typeof parsed==='object' && 'error' in parsed) throw new SafeError('PROVIDER_RESPONSE','Provider reported a stream error',502);
          modelIdentity(parsed);
          const chunk = z.object({ choices: z.array(z.object({ delta: z.object({
            content: z.string().nullable().optional(),
            tool_calls:z.array(z.object({index:z.number().int().min(0),function:z.object({name:z.string().optional(),arguments:z.string().optional()}).optional()})).max(1).optional(),
            reasoning_content:z.string().nullable().optional(),
            reasoning:z.string().nullable().optional()
          }).optional(), finish_reason: z.string().nullable().optional() })), usage: z.unknown().optional() }).parse(parsed);
          usage(chunk.usage,finish || chunk.choices[0]?.finish_reason==='stop');
          const choice = chunk.choices[0];
          const delta=choice?.delta;
          if(delta?.tool_calls?.length) {
            if(finish) throw new SafeError('INVALID_STREAM','Unexpected tool data after finish',502);
            timing.progress();
            for(const call of delta.tool_calls) toolPart(call.index,call.function?.name,call.function?.arguments);
          }
          // Reasoning is a separate transient provider channel.
          if (delta && (delta.content?.length || delta.reasoning_content?.length || delta.reasoning?.length)) {
            if (finish) throw new SafeError('INVALID_STREAM','Unexpected content after finish',502);
            timing.progress();
            if (combined.aborted) throw new Error('Aborted');
            const reasoning=delta.reasoning_content || delta.reasoning;
            if(reasoning) extra?.onReasoning?.(reasoning);
            if (delta.content) add(delta.content);
          }
          if (choice?.finish_reason) {
            if(finish || (choice.finish_reason!=='stop' && !(choice.finish_reason==='tool_calls' && toolName)))
              throw new SafeError('INVALID_STREAM','Provider did not finish normally',502);
            toolFinished=choice.finish_reason==='tool_calls';finish=true;
          }
        };
        for await (const chunk of response) {
          const b = Buffer.from(chunk); responseBytes += b.length;
          if (responseBytes > runtime.maxResponseBytes) throw new SafeError('STREAM_LIMIT','Stream exceeds 16 MiB',422,{...diagnostic(),limitBytes:runtime.maxResponseBytes});
          pending += decoder.decode(b, { stream: true });
          pending = pending.replace(/\r\n/g, '\n');
          let split: number;
          while ((split = pending.indexOf('\n\n')) >= 0) { const frame = pending.slice(0, split); pending = pending.slice(split + 2); consume(frame); }
          if (Buffer.byteLength(pending)>runtime.maxFrameBytes!+1) throw new SafeError('STREAM_LIMIT','Stream frame exceeds 1 MiB',422,{...diagnostic(),limitBytes:runtime.maxFrameBytes!});
        }
        pending += decoder.decode();
        if (pending.trim() || !done || !finish) throw new SafeError('INVALID_STREAM', 'Incomplete provider stream', 502);
      }
      if(toolName && !toolFinished) throw new SafeError('INVALID_TOOL','Incomplete tool call',502);
      if(toolFinished) {timing.check();if(combined.aborted) throw new Error('Aborted');return toolReply();}
      if (!output.trim()) throw new SafeError('INVALID_RESPONSE', 'Provider returned empty text', 502);
      timing.check();
      if (combined.aborted) throw new Error('Aborted');
      return extra?.tools?.length ? JSON.stringify({kind:'text',text:output}) : output;
    } catch (e) {
      if (signal.aborted) {
        if(signal.reason instanceof SafeError && signal.reason.code==='LIMIT')
          throw new SafeError('ACTIVE_BUDGET',signal.reason.message,408,diagnostic());
        throw new SafeError('CANCELLED', 'Cancelled by operator', 400, diagnostic());
      }
      if (timing.reason) {
        const total=timing.reason==='REQUEST_DEADLINE';
        const ms=total ? runtime.requestDeadlineMs : limits.streamInactivitySeconds*1000;
        const message=total ? `Inference exceeded the configured ${ms/1000}-second request deadline.` :
          `Inference exceeded the configured ${ms/1000}-second stream inactivity timeout.`;
        throw new SafeError(timing.reason,message,504,{...diagnostic(),timeoutMs:ms});
      }
      if (e instanceof SafeError) {
        if (!e.diagnostic) e.diagnostic=diagnostic();
        throw e;
      }
      if (e instanceof SyntaxError || e instanceof z.ZodError)
        throw new SafeError(stage==='streaming'?'INVALID_STREAM':'INVALID_RESPONSE','Provider returned an invalid response',502,diagnostic());
      if (stage==='streaming') throw new SafeError('INVALID_STREAM','Provider stream ended unexpectedly',502,diagnostic());
      throw new SafeError('PROVIDER_CONNECTION', 'Provider connection failed. Check the server and base URL in Models & Providers.', 502, diagnostic());
    } finally {
      timing.dispose();
      response?.destroy();
      request?.destroy();
    }
  }
}
