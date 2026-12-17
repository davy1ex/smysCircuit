import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RegistryPort } from '@circuits/component-sdk';
import type { AddressInfo } from 'node:net';
import { request as httpRequest } from 'node:http';
import { createApp } from '../../apps/server/src/app/server.ts';
import { fixture } from '../fixtures/provider.ts';
import type { FixtureMode } from '../fixtures/provider.ts';
import type { Provider, Run, RunPlan, WorkflowRecord, RunEvent } from '@circuits/contracts';
import type { ExecutionDataPreview } from '@circuits/contracts';

async function setup(registry?:RegistryPort,providerTimeoutMs?:number) {
  const directory=mkdtempSync(join(tmpdir(),'circuits-test-'));
  const server=createApp({directory,registry,providerTimeoutMs});
  await server.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  async function req<T>(path:string,method='GET',body?:unknown, extra:Record<string,string>={}) {
    const res=await fetch(base+'/api'+path,{method,headers:{...(method==='GET'?{}:{origin:base,'content-type':'application/json'}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:res.status,data:await res.json() as T};
  }
  async function wait(id:string) {
    for(let i=0;i<200;i++) {
      const r=(await req<Run>('/runs/'+id)).data;
      if(!['queued','running'].includes(r.status)) return r;
      await new Promise(resolve=>setTimeout(resolve,15));
    }
    throw new Error('Run did not terminate');
  }
  return {...server,directory,base,req,wait,async close(){await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}};
}
async function configure(s:Awaited<ReturnType<typeof setup>>,endpoint:string,stream=true,key?:string) {
  const p=await s.req<Provider>('/providers','POST',{alias:'demo-model',endpoint,model:'fixture-model',stream,...(key?{key}:{})});
  assert.equal(p.status,201);
  const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
  assert.equal((await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.data.id})).status,200);
  return p.data;
}
async function start(s:Awaited<ReturnType<typeof setup>>,w:WorkflowRecord) {
  const plan=await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
  assert.equal(plan.status,200);
  const started=await s.req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.data.hash,maxCalls:plan.data.calls,sensitivity:'non-sensitive'});
  assert.equal(started.status,202);return started.data;
}
test('clear execution data is scoped, confirmed, stale-safe and preserves configuration',async()=>{
  const f=await fixture('stream'); const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const other=(await s.req<WorkflowRecord>('/workflows/'+w.id+'/duplicate','POST',{revision:w.revision,name:'Other'})).data;
    await s.req('/prompts','POST',{name:'My preset',content:'Keep this prompt'});
    const prompts=(await s.req('/prompts')).data;
    const bindings=(await s.req('/workflows/'+w.id+'/provider-bindings')).data;
    const first=await s.wait((await start(s,w)).id);
    const second=await s.wait((await start(s,other)).id);
    assert.equal(first.status,'succeeded');assert.equal(second.status,'succeeded');
    const path='/workflows/'+w.id+'/execution-data';
    const before=(await s.req<ExecutionDataPreview>(path)).data;
    assert.equal(before.runCount,1);assert.ok(before.artifactCount>0);assert.ok(before.eventCount>0);
    assert.equal((await s.req('/workflows/'+w.id+'/pins/llm','PUT',{runId:first.id})).status,200);
    assert.equal((await s.req(path,'DELETE',{confirmation:w.id,token:before.token})).status,409);
    const preview=(await s.req<ExecutionDataPreview>(path)).data;
    assert.equal(preview.pinCount,1);
    assert.equal((await s.req(path,'DELETE',{confirmation:other.id,token:preview.token})).status,422);
    assert.equal((await s.req(path,'DELETE',{confirmation:w.id,token:preview.token},{origin:'https://evil.example'})).status,403);
    assert.equal((await s.req(path,'DELETE',{confirmation:w.id,token:preview.token})).status,200);
    assert.equal((await s.req<ExecutionDataPreview>(path)).data.runCount,0);
    assert.deepEqual((await s.req('/workflows/'+w.id+'/pins')).data,{});
    assert.deepEqual((await s.req('/workflows/'+w.id+'/runs')).data,[]);
    assert.equal((await s.req('/runs/'+first.id)).status,404);
    assert.equal((await s.req('/runs/'+second.id)).status,200);
    assert.deepEqual((await s.req('/workflows/'+w.id)).data,w);
    assert.deepEqual((await s.req('/workflows/'+w.id+'/provider-bindings')).data,bindings);
    assert.deepEqual((await s.req('/prompts')).data,prompts);
    assert.equal((await s.req<Provider[]>('/providers')).data[0]!.id,p.id);
    for(const table of ['events','artifacts','interactions'] as const)
      assert.equal((s.store.db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE run_id=?`).get(first.id) as {n:number}).n,0);
    assert.equal((await s.wait((await start(s,w)).id)).status,'succeeded');
    assert.equal(f.requests.length,3);
  } finally {await s.close();await f.close();}
});
test('clear rejects running and human-waiting executions',async()=>{
  const f=await fixture('slow'); const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const r=await start(s,w);
    const path='/workflows/'+w.id+'/execution-data';
    const active=(await s.req<ExecutionDataPreview>(path)).data;
    assert.equal(active.active,true);
    assert.equal((await s.req(path,'DELETE',{confirmation:w.id,token:active.token})).status,409);
    s.engine.cancel(r.id);
    await s.engine.stop();
    f.setMode('stream');
    const graph=(await s.req<import('@circuits/contracts').Workflow>('/examples/human-interlock')).data;
    const human=(await s.req<WorkflowRecord>('/workflows','POST',{graph})).data;
    await s.req('/workflows/'+human.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    assert.equal((await s.wait((await start(s,human)).id)).status,'waiting_for_human');
    const humanPath='/workflows/'+human.id+'/execution-data';
    const waiting=(await s.req<ExecutionDataPreview>(humanPath)).data;
    assert.equal(waiting.active,true);assert.ok(waiting.interactionCount>0);
    assert.equal((await s.req(humanPath,'DELETE',{confirmation:human.id,token:waiting.token})).status,409);
  } finally {await s.close();await f.close();}
});
test('real local SSE, provenance, redaction, event replay, persistence and host protection',async()=>{
  const f=await fixture(); const s=await setup();
  try {
    const sentinel='SENTINEL_KEY_8d6a5e';
    const p=await configure(s,f.endpoint,true,sentinel);
    assert.equal(p.hasKey,true);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const r=await start(s,w);const result=await s.wait(r.id);
    assert.equal(result.status,'succeeded');assert.equal(result.calls,1);
    assert.equal(f.requests.length,1);assert.equal(f.requests[0]!.authorization,'Bearer '+sentinel);
    assert.equal(f.requests[0]!.path,'/v1/chat/completions');
    const llm=result.attempts.find(a=>a.nodeId==='llm')!;
    assert.equal(llm.outputs?.response?.value,'# Result\n\nExact text.');
    assert.equal(llm.inputs.input?.[0]?.source?.nodeId,'input');
    assert.equal(llm.usage?.total_tokens,7);
    assert.equal(result.attempts.find(a=>a.nodeId==='viewer')!.inputs.text?.[0]?.id,llm.outputs?.response?.id);
    const stream=await fetch(s.base+'/api/runs/'+r.id+'/events?afterSeq=2');
    const events=(await stream.text()).split('\n').filter(l=>l.startsWith('data: ')).map(l=>JSON.parse(l.slice(6)) as RunEvent);
    assert.equal(events[0]!.seq,3);assert.ok(events.some(e=>e.type==='response.delta'));assert.equal(events.at(-1)!.type,'run.terminal');
    for(let i=1;i<events.length;i++) assert.equal(events[i]!.seq,events[i-1]!.seq+1);
    for(const data of [JSON.stringify(result),JSON.stringify(events),JSON.stringify(p),readFileSync(join(s.directory,'circuits.sqlite')).toString('binary'),readFileSync(join(s.directory,'circuits.sqlite-wal')).toString('binary')]) assert.ok(!data.includes(sentinel));
    assert.equal(statSync(join(s.directory,'vault.key')).mode & 0o777,0o600);
    const hostileStatus=await new Promise<number>((resolve,reject)=>{
      const req=httpRequest(s.base+'/api/health',{headers:{host:'evil.example'}},res=>{res.resume();resolve(res.statusCode!);});
      req.on('error',reject);req.end();
    });
    assert.equal(hostileStatus,403);
    assert.equal((await s.req('/providers','POST',{}, {origin:'https://evil.example'})).status,403);
    const noOrigin=await fetch(s.base+'/api/providers',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
    assert.equal(noOrigin.status,403);
    const again=await s.req<RunEvent[]>('/runs/'+r.id);
    assert.equal(again.status,200);
  } finally {await s.close();await f.close();}
});

test('an open event stream closes safely when its cancelled workflow is deleted',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=await configure(s,f.endpoint,false);
    const graph=(await s.req<import('@circuits/contracts').Workflow>('/examples/human-interlock')).data;
    const created=(await s.req<WorkflowRecord>('/workflows','POST',{graph})).data;
    assert.equal((await s.req('/workflows/'+created.id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
    const w=(await s.req<WorkflowRecord>('/workflows/'+created.id)).data;
    const run=await s.wait((await start(s,w)).id);
    assert.equal(run.status,'waiting_for_human');
    const stream=await fetch(s.base+'/api/runs/'+run.id+'/events');
    assert.equal(stream.status,200);
    assert.equal(s.engine.cancel(run.id).status,'cancelled');
    assert.equal((await s.req('/workflows/'+w.id,'DELETE',{revision:w.revision})).status,200);
    await stream.text();
    assert.equal((await s.req('/health')).status,200);
  } finally {await s.close();await f.close();}
});
test('operator settings survive workflow duplication and portable import without local state',async()=>{
  const s=await setup();
  try {
    const graph=(await s.req<import('@circuits/contracts').Workflow>('/examples/broken-telephone')).data;
    const created=await s.req<WorkflowRecord>('/workflows','POST',{graph});
    assert.equal(created.status,201);
    const w=created.data;
    const duplicate=await s.req<WorkflowRecord>('/workflows/'+w.id+'/duplicate','POST',{revision:w.revision,name:'Copy'});
    assert.equal(duplicate.status,201);
    assert.deepEqual(duplicate.data.definition.nodes.map(n=>n.operator),graph.nodes.map(n=>n.operator));
    const imported=await s.req<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(JSON.stringify(w.definition))});
    assert.equal(imported.status,201);
    assert.deepEqual(imported.data.definition,graph);
    assert.deepEqual((await s.req('/workflows/'+imported.data.id+'/runs')).data,[]);
    const invalid=structuredClone(graph);
    invalid.nodes[0]!.operator=[{controlId:'provider',label:'Provider',order:0}];
    assert.equal((await s.req('/workflows','POST',{graph:invalid})).status,422);
  } finally {await s.close();}
});
test('nonstream and failure variants never commit partial downstream',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    await configure(s,f.endpoint,false);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const r=await s.wait((await start(s,w)).id);
    assert.equal(r.status,'succeeded');assert.equal(r.attempts[1]!.outputs?.response?.value,'# Result\n\nExact text.');
    const providers=(await s.req<Provider[]>('/providers')).data;
    const p=providers[0]!;
    await s.req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:true});
    for(const mode of ['malformed','truncated','error','length'] as FixtureMode[]) {
      f.setMode(mode);
      const fail=await s.wait((await start(s,w)).id);
      assert.equal(fail.status,'failed',mode);
      assert.equal(fail.attempts.find(a=>a.nodeId==='viewer')!.status,'skipped');
      assert.equal(fail.attempts.find(a=>a.nodeId==='llm')!.outputs,undefined);
      assert.ok(!JSON.stringify(fail).includes('secret provider error'));
    }
    assert.equal(f.requests.length,5);
  } finally {await s.close();await f.close();}
});
test('cancel aborts upstream, conflicts prevent duplicate calls, stale plans reject',async()=>{
  const f=await fixture('slow');const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const plan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
    const r=await start(s,w);
    for(let i=0;i<100 && !f.requests.length;i++) await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(f.requests.length,1);
    const auth={approved:true,planHash:plan.hash,maxCalls:1,sensitivity:'non-sensitive'};
    assert.equal((await s.req('/workflows/'+w.id+'/runs','POST',auth)).status,409);
    assert.equal((await s.req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:'changed',stream:true})).status,409);
    await s.req('/runs/'+r.id+'/cancel','POST',{});
    const cancelled=await s.wait(r.id);
    assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.attempts[2]!.status,'skipped');
    for(let i=0;i<100 && !f.closed;i++) await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(f.closed,1);
    await s.req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:'changed',stream:true});
    assert.equal((await s.req('/workflows/'+w.id+'/runs','POST',auth)).status,409);
    assert.equal(f.requests.length,1);
  } finally {await s.close();await f.close();}
});
test('profile key cannot silently follow endpoint; explicit probe and interrupted recovery',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=await configure(s,f.endpoint,false,'key-value');
    assert.equal((await s.req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:'http://127.0.0.1:1234/v1',model:p.model,stream:false})).status,422);
    const probe=await s.req('/providers/'+p.id+'/probe','POST',{approved:true,revision:p.revision,endpoint:p.endpoint,model:p.model,maxCalls:1,sensitivity:'non-sensitive'});
    assert.equal(probe.status,200);assert.equal(f.requests.length,1);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const result=await s.wait((await start(s,w)).id);
    const abandoned={...result,status:'running',attempts:result.attempts.map(a=>({...a,status:'queued'}))};
    s.store.db.prepare('UPDATE runs SET status=?,body=? WHERE id=?').run('running',JSON.stringify(abandoned),result.id);
    await s.app.close();
    const restarted=createApp({directory:s.directory});
    try {
      const recovered=restarted.engine.get(result.id);
      assert.equal(recovered.status,'interrupted');assert.equal(recovered.attempts[0]!.status,'interrupted');
      assert.equal(f.requests.length,2);
    } finally {await restarted.app.close();}
  } finally {rmSync(s.directory,{recursive:true,force:true});await f.close();}
});
test('a registered deterministic component executes without scheduler changes',async()=>{
  const {createRegistry}=await import('@circuits/components');
  const {z}=await import('zod');
  const registry=createRegistry().register({
    manifest:{typeId:'test.upper',version:'1.0.0',label:'Uppercase',category:'Tests',description:'Test extension',
      inputs:[{id:'input',type:'text',required:true}],outputs:[{id:'response',type:'text'}],
      defaults:{},fields:[],capabilities:[],behavior:'pure',configSchema:{type:'object',properties:{},additionalProperties:false}},
    config:z.object({}).strict(),
    async execute(ctx) {return {response:{type:'text',value:String(ctx.inputs.input?.[0]?.value).toUpperCase()}};}
  });
  const directory=mkdtempSync(join(tmpdir(),'circuits-extension-'));
  const server=createApp({directory,registry});
  await server.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  const call=async<T>(path:string,method='GET',body?:unknown):Promise<T>=>{
    const response=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(response.ok,await response.clone().text());return await response.json() as T;
  };
  try {
    const w=(await call<WorkflowRecord[]>('/workflows'))[0]!;
    const graph=structuredClone(w.definition);
    graph.nodes[1]={...graph.nodes[1]!,type:'test.upper',label:'Uppercase',config:{}};
    delete graph.nodes[1]!.operator;
    const saved=await call<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph});
    const plan=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.calls,0);
    const run=await call<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:0,sensitivity:'local'});
    for(let i=0;i<100 && server.engine.busy;i++) await new Promise(resolve=>setTimeout(resolve,10));
    const result=server.engine.get(run.id);
    assert.equal(result.status,'succeeded');assert.equal(result.revision,saved.revision);
    assert.equal(result.attempts[1]!.outputs?.response?.value,graph.nodes[0]!.config.text?.toString().toUpperCase());
  } finally {await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
test('environment profile is explicit, read-only and never persists its key',async()=>{
  const f=await fixture('stream');
  const directory=mkdtempSync(join(tmpdir(),'circuits-env-'));
  const keys=['CIRCUITS_PROVIDER_ENDPOINT','CIRCUITS_PROVIDER_MODEL','CIRCUITS_PROVIDER_KEY'] as const;
  const previous=keys.map(k=>process.env[k]);
  process.env.CIRCUITS_PROVIDER_ENDPOINT=f.endpoint;
  process.env.CIRCUITS_PROVIDER_MODEL='env-fixture';
  process.env.CIRCUITS_PROVIDER_KEY='ENV_SENTINEL_KEY';
  const server=createApp({directory});
  try {
    await server.app.listen({host:'127.0.0.1',port:0});
    const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const profiles=await (await fetch(base+'/api/providers')).json() as Provider[];
    assert.equal(profiles[0]!.managed,true);assert.equal(profiles[0]!.hasKey,true);
    assert.equal(f.requests.length,0);
    const response=await fetch(base+'/api/providers/environment/probe',{method:'POST',headers:{origin:base,'content-type':'application/json'},
      body:JSON.stringify({approved:true,revision:profiles[0]!.revision,endpoint:f.endpoint,model:'env-fixture',maxCalls:1,sensitivity:'non-sensitive'})});
    assert.equal(response.status,200);assert.equal(f.requests[0]!.authorization,'Bearer ENV_SENTINEL_KEY');
    assert.ok(!readFileSync(join(directory,'circuits.sqlite-wal')).toString('binary').includes('ENV_SENTINEL_KEY'));
  } finally {
    await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});
    keys.forEach((k,i)=>{if(previous[i]===undefined) delete process.env[k];else process.env[k]=previous[i];});
  }
});

test('configured runs pin the requested revision and preserve immutable inputs while editing',async()=>{
  const f=await fixture('slow');const s=await setup();
  try {
    await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const plan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision})).data;
    const auth={approved:true,planHash:plan.hash,maxCalls:plan.calls,mode:'configured',revision:w.revision};
    const run=await s.req<Run>('/workflows/'+w.id+'/runs','POST',auth);
    assert.equal(run.status,202);
    for(let i=0;i<100 && !f.requests.length;i++) await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(f.requests.length,1);
    const graph=structuredClone(w.definition);
    graph.nodes.find(n=>n.id==='input')!.config.text='New prompt after start';
    const saved=await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph});
    assert.equal(saved.status,200);
    assert.equal((await s.req('/workflows/'+w.id+'/plan','POST',{revision:w.revision})).status,409);
    await s.req('/runs/'+run.data.id+'/cancel','POST',{});
    const old=await s.wait(run.data.id);
    assert.equal(old.revision,w.revision);
    assert.equal(old.attempts.find(a=>a.nodeId==='llm')!.inputs.input![0]!.value,w.definition.nodes[0]!.config.text);
    assert.equal((await s.req('/workflows/'+w.id+'/runs','POST',auth)).status,409);
    f.setMode('stream');
    const nextPlan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:saved.data.revision})).data;
    const next=await s.req<Run>('/workflows/'+w.id+'/runs','POST',{...auth,revision:saved.data.revision,planHash:nextPlan.hash});
    assert.equal(next.status,202);
    assert.equal((await s.wait(next.data.id)).status,'succeeded');
    assert.equal((f.requests[1]!.body.messages as {content:string}[]).at(-1)!.content,'New prompt after start');
    const snapshot=s.store.db.prepare('SELECT snapshot FROM runs WHERE id=?').get(run.data.id) as {snapshot:string};
    assert.equal(JSON.parse(snapshot.snapshot).workflow.definition.nodes[0].config.text,w.definition.nodes[0]!.config.text);
  } finally {await s.close();await f.close();}
});

test('external trust is explicit, endpoint-bound and enforced before network access',async()=>{
  const s=await setup();
  try {
    const profile={alias:'remote',endpoint:'https://example.com/v1',model:'test',stream:false};
    assert.equal((await s.req('/providers','POST',profile)).status,403);
    const created=await s.req<Provider>('/providers','POST',{...profile,trustEndpoint:true,key:'sentinel'});
    assert.equal(created.status,201);assert.equal(created.data.trusted,true);
    const p=created.data;
    const changed={...profile,endpoint:'https://example.org/v1',removeKey:true};
    assert.equal((await s.req('/providers/'+p.id,'PUT',changed)).status,403);
    assert.equal((await s.req('/providers/'+p.id,'PUT',{...changed,trustEndpoint:true})).status,200);
    assert.equal((await s.req('/providers/'+p.id+'/trust','POST',{approved:true,revision:p.revision,endpoint:p.endpoint})).status,409);
    const local=await s.req<Provider>('/providers/'+p.id,'PUT',{...profile,endpoint:'http://127.0.0.1:1234/v1'});
    assert.equal(local.data.trusted,true);
    assert.equal((await s.req('/providers/'+p.id,'PUT',profile)).status,403);
    assert.equal((await s.req('/providers','POST',{...profile,endpoint:'https://127.0.0.2/v1',trustEndpoint:true})).status,422);
  } finally {await s.close();}
});

test('untrusted existing profiles cannot plan or probe until explicitly trusted',async()=>{
  const s=await setup();
  try {
    s.store.db.prepare('INSERT INTO providers (id,alias,endpoint,model,stream,revision,secret) VALUES (?,?,?,?,?,?,?)')
      .run('legacy','legacy','https://example.com/v1','legacy-model',0,1,null);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:'legacy'});
    const updated=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    assert.equal(updated.revision,w.revision+1);
    assert.equal((await s.req('/workflows/'+w.id+'/plan','POST',{revision:w.revision})).status,409);
    assert.equal((await s.req('/workflows/'+w.id+'/plan','POST',{revision:updated.revision})).status,403);
    const probe=await s.req('/providers/legacy/probe','POST',{approved:true,revision:1,endpoint:'https://example.com/v1',model:'legacy-model',maxCalls:1,sensitivity:'non-sensitive'});
    assert.equal(probe.status,403);
    const trusted=await s.req<Provider>('/providers/legacy/trust','POST',{approved:true,revision:1,endpoint:'https://example.com/v1'});
    assert.equal(trusted.status,200);assert.equal(trusted.data.trusted,true);
    assert.equal((await s.req('/workflows/'+w.id+'/plan','POST',{revision:updated.revision})).status,200);
  } finally {await s.close();}
});

test('Late Friend compares opposite opinions and removes them when context wires are disabled',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'late-friend',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    const graph=(await s.req<WorkflowRecord['definition']>('/examples/late-friend-amnesia')).data;
    const created=await s.req<WorkflowRecord>('/workflows','POST',{graph});
    assert.equal(created.status,201);
    const id=created.data.id;
    assert.equal((await s.req('/workflows/'+id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
    let w=(await s.req<WorkflowRecord>('/workflows/'+id)).data;
    const first=await s.wait((await start(s,w)).id);
    assert.equal(first.status,'succeeded',first.error);assert.equal(first.calls,4);
    const request=(nodeId:string)=>first.attempts.find(a=>a.nodeId===nodeId)!.request!;
    const right=request('right'), wrong=request('wrong'), blind=request('blind'), identified=request('identified');
    const rightText=String(graph.nodes.find(n=>n.id==='right-opinion')!.config.text);
    const wrongText=String(graph.nodes.find(n=>n.id==='wrong-opinion')!.config.text);
    assert.ok(JSON.stringify(right).includes(rightText));
    assert.ok(!JSON.stringify(right).includes(wrongText));
    assert.ok(JSON.stringify(wrong).includes(wrongText));
    assert.ok(!JSON.stringify(wrong).includes(rightText));
    assert.ok(!JSON.stringify(blind).includes('Я тот, кто ушёл'));
    assert.ok(JSON.stringify(identified).includes('Я тот, кто не дождался и ушёл'));
    assert.ok(!JSON.stringify(identified).includes(rightText) && !JSON.stringify(identified).includes(wrongText));
    assert.equal(right.model,blind.model);assert.equal(wrong.model,blind.model);
    const messages=(payload:Record<string,unknown>)=>payload.messages as {role:string;content:string}[];
    assert.equal(messages(right)[0]!.content,messages(blind)[0]!.content);
    assert.equal(messages(wrong)[0]!.content,messages(blind)[0]!.content);
    assert.equal(JSON.parse(messages(right)[1]!.content.split('\n')[1]!).request,messages(blind)[1]!.content);
    assert.equal(JSON.parse(messages(wrong)[1]!.content.split('\n')[1]!).request,messages(blind)[1]!.content);
    const edited=structuredClone(w.definition);
    for(const e of edited.edges) if(['right-context-wire','wrong-context-wire'].includes(e.id)) e.enabled=false;
    const saved=await s.req<WorkflowRecord>('/workflows/'+id,'PUT',{revision:w.revision,graph:edited});
    assert.equal(saved.status,200);w=saved.data;
    const second=await s.wait((await start(s,w)).id);
    assert.equal(second.status,'succeeded');assert.equal(second.calls,4);
    for(const nodeId of ['right','wrong','blind']) {
      const actual=second.attempts.find(a=>a.nodeId===nodeId)!.request;
      assert.deepEqual(actual,blind);
    }
    assert.deepEqual(second.attempts.find(a=>a.nodeId==='identified')!.request,identified);
    assert.equal(f.requests.length,8);
  } finally {await s.close();await f.close();}
});

test('Controlled Amnesia isolates requests, scopes execution, pins and replays explicit inputs',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=await configure(s,f.endpoint,false,'C002_SECRET_SENTINEL');
    const graph=(await s.req<WorkflowRecord['definition']>('/examples/controlled-amnesia')).data;
    const created=await s.req<WorkflowRecord>('/workflows','POST',{graph});
    assert.equal(created.status,201);
    let w=created.data;
    await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    async function scoped(scope?:import('@circuits/contracts').RunScope) {
      const plan=await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{...(scope?{scope}:{})});
      assert.equal(plan.status,200,JSON.stringify(plan.data));
      const started=await s.req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,mode:'configured',revision:w.revision,
        planHash:plan.data.hash,maxCalls:plan.data.calls,...(scope?{scope}:{})});
      assert.equal(started.status,202);
      return s.wait(started.data.id);
    }
    const full=await scoped();
    assert.equal(full.status,'succeeded',full.error);
    assert.equal(f.requests.length,2);
    const blind=full.attempts.find(a=>a.nodeId==='blind')!;
    const aware=full.attempts.find(a=>a.nodeId==='aware')!;
    const opinion=String(graph.nodes.find(n=>n.id==='opinion')!.config.text);
    assert.ok(!JSON.stringify(blind.request).includes(opinion));
    assert.ok(JSON.stringify(aware.request).includes(opinion));
    for(const a of [blind,aware]) {
      const sent=f.requests.find(r=>JSON.stringify(r.body)===JSON.stringify(a.request));
      assert.ok(sent,'Inspector must match the HTTP body');
      assert.ok(!JSON.stringify(a.request).includes('C002_SECRET_SENTINEL'));
    }
    const edited=structuredClone(w.definition);
    edited.edges.find(e=>e.id==='toggle-me')!.enabled=false;
    const saved=await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:edited});
    assert.equal(saved.status,200);w=saved.data;
    const node=await scoped({mode:'node',nodeId:'aware',runId:full.id});
    assert.equal(node.status,'succeeded',node.error);
    assert.equal(node.attempts.length,1);assert.equal(node.calls,1);assert.equal(f.requests.length,3);
    assert.ok(!JSON.stringify(node.attempts[0]!.request).includes(opinion));
    assert.deepEqual(node.attempts[0]!.inputs.context,undefined);
    assert.deepEqual(f.requests[2]!.body,node.attempts[0]!.request);
    assert.equal((await s.req('/workflows/'+w.id+'/pins/aware','PUT',{runId:node.id})).status,200);
    const pinned=await scoped();
    assert.equal(pinned.status,'succeeded');assert.equal(pinned.calls,1);assert.equal(f.requests.length,4);
    assert.equal(pinned.attempts.find(a=>a.nodeId==='aware')!.pinnedFrom?.runId,node.id);
    await s.req('/workflows/'+w.id+'/pins/aware','PUT',{});
    const changed=structuredClone(w.definition);
    changed.nodes.find(n=>n.id==='input')!.config.text='Changed task';
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:changed})).data;
    const stale=await s.req('/workflows/'+w.id+'/plan','POST',{scope:{mode:'node',nodeId:'aware',runId:full.id}});
    assert.equal(stale.status,422);
    const replay=await scoped({mode:'replay',nodeId:'aware',runId:full.id});
    assert.equal(replay.status,'succeeded');assert.equal(replay.calls,1);
    assert.ok(JSON.stringify(replay.attempts[0]!.request).includes(opinion));
    assert.equal(replay.attempts[0]!.inputs.input![0]!.value,graph.nodes.find(n=>n.id==='input')!.config.text);
    const roundtrip=await s.req<WorkflowRecord>('/workflows','POST',{graph:w.definition});
    assert.equal(roundtrip.status,201);
    assert.deepEqual(roundtrip.data.definition,w.definition);
    assert.equal((await s.req('/workflows/'+roundtrip.data.id+'/plan','POST',{})).status,422);
    const unknown=structuredClone(w.definition);unknown.nodes.find(n=>n.id==='opinion')!.version='9.0.0';
    const draft=await s.req<WorkflowRecord>('/workflows','POST',{graph:unknown});
    assert.equal(draft.status,201);
    assert.equal((await s.req('/workflows/'+draft.data.id+'/plan','POST',{})).status,422);
  } finally {await s.close();await f.close();}
});

test('prompt library CRUD is revisioned and persists independently of copied nodes',async()=>{
  const s=await setup();
  try {
    type Preset=import('@circuits/contracts').PromptPreset;
    const builtins=(await s.req<Preset[]>('/prompts')).data;
    assert.equal(builtins.filter(p=>p.builtin).length,9);
    const created=await s.req<Preset>('/prompts','POST',{name:'My prompt',content:'Original'});
    assert.equal(created.status,201);
    const p=created.data;
    const updated=await s.req<Preset>('/prompts/'+p.id,'PUT',{name:'Renamed',content:'Changed',revision:p.revision});
    assert.equal(updated.data.revision,2);
    assert.equal((await s.req('/prompts/'+p.id,'PUT',{name:'Stale',content:'',revision:1})).status,409);
    const copy=await s.req<Preset>('/prompts','POST',{name:'Copy',content:updated.data.content});
    assert.notEqual(copy.data.id,p.id);
    assert.equal((await s.req('/prompts/'+p.id,'DELETE',{revision:2})).status,200);
    assert.equal((await s.req('/prompts/'+builtins[0]!.id,'DELETE',{revision:1})).status,422);
    assert.ok((await s.req<Preset[]>('/prompts')).data.some(x=>x.id===copy.data.id));
    const row=s.store.db.prepare('SELECT content FROM prompts WHERE id=?').get(copy.data.id) as {content:string};
    assert.equal(row.content,'Changed');
  } finally {await s.close();}
});

test('explicit memory and system replace fallbacks without hidden messages',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    await configure(s,f.endpoint,false);
    let w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const graph=structuredClone(w.definition);
    graph.nodes.push(
      {id:'system',type:'core.prompt',version:'1.0.0',label:'System',position:{x:0,y:0},config:{text:'Connected system'}},
      {id:'memory',type:'core.memory',version:'1.0.0',label:'Memory',position:{x:0,y:0},config:{messages:[{role:'user',content:'Earlier'},{role:'assistant',content:'Reply'}]}},
      {id:'context',type:'core.context',version:'1.0.0',label:'Context',position:{x:0,y:0},config:{text:'Evidence'}}
    );
    graph.edges.push(
      {id:'sys',source:'system',sourcePort:'text',target:'llm',targetPort:'system',enabled:true,order:0},
      {id:'mem',source:'memory',sourcePort:'messages',target:'llm',targetPort:'memory',enabled:true,order:0},
      {id:'ctx',source:'context',sourcePort:'context',target:'llm',targetPort:'context',enabled:true,order:0}
    );
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph})).data;
    const run=await s.wait((await start(s,w)).id);
    assert.equal(run.status,'succeeded');
    const messages=f.requests[0]!.body.messages as {role:string;content:string}[];
    assert.deepEqual(messages.map(m=>m.role),['system','user','assistant','user']);
    assert.deepEqual(messages.slice(0,3).map(m=>m.content),['Connected system','Earlier','Reply']);
    const envelope=JSON.parse(messages[3]!.content.slice('Context protocol v1\n'.length));
    assert.equal(envelope.request,graph.nodes[0]!.config.text);
    assert.equal(envelope.additionalContext[0].text,'Evidence');
    assert.deepEqual(run.attempts.find(a=>a.nodeId==='llm')!.request,f.requests[0]!.body);
    graph.edges.find(e=>e.id==='mem')!.enabled=false;
    graph.edges.find(e=>e.id==='sys')!.enabled=false;
    graph.edges.find(e=>e.id==='ctx')!.enabled=false;
    graph.edges.find(e=>e.id==='e1')!.enabled=false;
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph})).data;
    assert.equal((await s.req('/workflows/'+w.id+'/plan','POST',{})).status,422);
    graph.edges.find(e=>e.id==='e1')!.enabled=true;
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph})).data;
    await s.wait((await start(s,w)).id);
    assert.deepEqual((f.requests[1]!.body.messages as {content:string}[]).map(m=>m.content),['Answer concisely.',String(graph.nodes[0]!.config.text)]);
    const unsafe=structuredClone(graph);
    unsafe.nodes[0]!.config.apiKey='secret';
    assert.equal((await s.req('/workflows','POST',{graph:unsafe})).status,422);
  } finally {await s.close();await f.close();}
});

test('Context Laboratory isolates branches, invalidates inputs, pins and roundtrips',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'lab',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    const graph=JSON.parse(readFileSync('examples/workflows/08-context-laboratory.json','utf8'));
    let w=(await s.req<WorkflowRecord>('/workflows','POST',{graph})).data;
    await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    const first=await s.wait((await start(s,w)).id);
    assert.equal(first.status,'succeeded');assert.equal(f.requests.length,2);
    const withAttempt=first.attempts.find(a=>a.nodeId==='with')!;
    const without=first.attempts.find(a=>a.nodeId==='without')!;
    assert.equal(without.inputs.context,undefined);
    assert.deepEqual(withAttempt.request,f.requests.find(r=>JSON.stringify(r.body).includes('Weather station'))!.body);
    assert.ok(!JSON.stringify(without.request).includes('Weather station'));
    const merged=first.attempts.find(a=>a.nodeId==='merge')!.outputs!.context!;
    assert.equal((merged.value as unknown[]).length,3);
    await s.req('/workflows/'+w.id+'/pins/merge','PUT',{runId:first.id});
    const plan=await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{scope:{mode:'upstream',nodeId:'with'}});
    const pinned=await s.req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,mode:'configured',revision:w.revision,
      planHash:plan.data.hash,maxCalls:plan.data.calls,scope:{mode:'upstream',nodeId:'with'}});
    const pinRun=await s.wait(pinned.data.id);
    assert.equal(pinRun.attempts.find(a=>a.nodeId==='merge')!.outputs!.context!.id,merged.id);
    await s.req('/workflows/'+w.id+'/pins/merge','PUT',{});
    const edited=structuredClone(w.definition);
    edited.edges.find(e=>e.id==='manual-merge')!.enabled=false;
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:edited})).data;
    const replayScope={mode:'replay',nodeId:'merge',runId:first.id};
    const replayPlan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{scope:replayScope})).data;
    const replayRun=(await s.req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,mode:'configured',revision:w.revision,
      planHash:replayPlan.hash,maxCalls:replayPlan.calls,scope:replayScope})).data;
    const replayed=await s.wait(replayRun.id);
    assert.equal(replayed.status,'succeeded');
    assert.deepEqual(replayed.attempts[0]!.outputs!.context!.value,merged.value);
    const stale=await s.req('/workflows/'+w.id+'/plan','POST',{scope:{mode:'node',nodeId:'with',runId:first.id}});
    assert.equal(stale.status,422);
    const scope={mode:'upstream',nodeId:'with'};
    const nextPlan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{scope})).data;
    const next=(await s.req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,mode:'configured',revision:w.revision,
      planHash:nextPlan.hash,maxCalls:nextPlan.calls,scope})).data;
    const result=await s.wait(next.id);
    assert.equal(result.status,'succeeded');
    const request=result.attempts.find(a=>a.nodeId==='with')!.request!;
    assert.ok(!JSON.stringify(request).includes('Weather station'));
    assert.ok(JSON.stringify(request).includes('depot closes'));
    const imported=(await s.req<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(JSON.stringify(w.definition))})).data;
    assert.deepEqual(imported.definition,w.definition);
    assert.deepEqual((await s.req('/workflows/'+imported.id+'/provider-bindings')).data,{});
    assert.deepEqual((await s.req('/workflows/'+imported.id+'/runs')).data,[]);
    if(process.env.CAPTURE_C0022) {
      const {writeFileSync}=await import('node:fs');
      writeFileSync('docs/images/c0022-isolation.json',JSON.stringify({evidence:'Actual loopback fixture HTTP bodies',
        withContext:withAttempt.request,withoutContext:without.request,afterDisconnect:request,pinnedArtifactId:merged.id},null,2)+'\n');
    }
  } finally {await s.close();await f.close();}
});

test('custom type executes through registry and invalid outputs are rejected before commit',async()=>{
  const {createRegistry}=await import('@circuits/components');
  const {registerCommunityExample}=await import('../../packages/components/src/community-example.ts');
  const {z}=await import('zod');
  const registry=registerCommunityExample(createRegistry());
  registry.register({manifest:{typeId:'test.invalid',version:'1.0.0',label:'Invalid',category:'Tests',
    description:'Invalid output fixture',inputs:[],outputs:[{id:'text',type:'text'}],defaults:{},fields:[],
    capabilities:[],behavior:'pure',configSchema:{type:'object'}},config:z.object({}).strict(),
    async execute(){return {text:{type:'text',value:42}};}});
  const s=await setup(registry);
  try {
    let w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const graph={...w.definition,bindings:[],nodes:[
      {id:'source',type:'community.context-source',version:'1.0.0',label:'Source',position:{x:0,y:0},
        config:{documents:[{sourceId:'one',label:'One',text:'Example',sensitivity:'private'}]}},
      {id:'count',type:'community.context-count',version:'1.0.0',label:'Count',position:{x:300,y:0},config:{}},
      {id:'label',type:'community.count-label',version:'1.0.0',label:'Label',position:{x:600,y:0},config:{}}
    ],edges:[
      {id:'a',source:'source',sourcePort:'context',target:'count',targetPort:'context',enabled:true,order:0},
      {id:'b',source:'count',sourcePort:'count',target:'label',targetPort:'count',enabled:true,order:0}
    ]};
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph})).data;
    const run=await s.wait((await start(s,w)).id);
    assert.equal(run.status,'succeeded');
    assert.equal(run.attempts.find(a=>a.nodeId==='label')!.outputs!.text!.value,'1 documents');
    assert.equal(run.attempts.find(a=>a.nodeId==='label')!.outputs!.text!.metadata!.sensitivity,'private');
    if(process.env.CAPTURE_C0022) {
      const {writeFileSync}=await import('node:fs');
      writeFileSync('docs/images/c0022-extension.json',JSON.stringify({evidence:'Actual deterministic execution through the registered component interface',
        type:registry.types.catalog().find(t=>t.wireId==='community.document-count@1.0.0'),
        outputs:run.attempts.map(a=>({nodeId:a.nodeId,outputs:a.outputs}))},null,2)+'\n');
    }
    const invalid={...graph,nodes:[{id:'bad',type:'test.invalid',version:'1.0.0',label:'Bad',position:{x:0,y:0},config:{}}],edges:[]};
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:invalid})).data;
    const fail=await s.wait((await start(s,w)).id);
    assert.equal(fail.status,'failed');assert.equal(fail.attempts[0]!.outputs,undefined);
    assert.match(fail.error!,/Invalid component output/);
  } finally {await s.close();}
});

test('private context requires separate authorization for a remote destination',async()=>{
  const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'remote',endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true})).data;
    const graph=JSON.parse(readFileSync('examples/workflows/08-context-laboratory.json','utf8'));
    graph.nodes.find((n:{id:string})=>n.id==='manual').config.documents[0].sensitivity='private';
    const w=(await s.req<WorkflowRecord>('/workflows','POST',{graph})).data;
    await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=(await s.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
    assert.equal(plan.requiresPrivateTransfer,true);
    const current=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    const denied=await s.req('/workflows/'+w.id+'/runs','POST',{approved:true,mode:'configured',revision:current.revision,
      planHash:plan.hash,maxCalls:plan.calls});
    assert.equal(denied.status,403);
    assert.deepEqual((await s.req('/workflows/'+w.id+'/runs')).data,[]);
  } finally {await s.close();}
});

test('workspace lifecycle isolates copies, bindings, history and active deletion',async()=>{
  const f=await fixture('slow');const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const original=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const run=await start(s,original);
    assert.equal((await s.req('/workflows/'+original.id,'DELETE',{revision:original.revision})).status,409);
    const active=await s.req<{run:Run|null}>('/execution/active');
    assert.equal(active.data.run?.workflowId,original.id);
    await s.engine.stop();
    const copy=await s.req<WorkflowRecord>('/workflows/'+original.id+'/duplicate','POST',{revision:original.revision,name:'Independent copy'});
    assert.equal(copy.status,201);assert.notEqual(copy.data.id,original.id);
    assert.deepEqual((await s.req('/workflows/'+copy.data.id+'/provider-bindings')).data,{['demo-model']:p.id});
    assert.deepEqual((await s.req('/workflows/'+copy.data.id+'/runs')).data,[]);
    assert.deepEqual((await s.req('/workflows/'+copy.data.id+'/pins')).data,{});
    const edited=structuredClone(copy.data.definition);edited.nodes[0]!.label='Changed copy';
    assert.equal((await s.req('/workflows/'+copy.data.id,'PUT',{revision:1,graph:edited})).status,200);
    assert.deepEqual((await s.req<WorkflowRecord>('/workflows/'+original.id)).data.definition,original.definition);
    assert.equal((await s.req('/workflows/'+original.id,'DELETE',{revision:999})).status,409);
    assert.equal((await s.req('/workflows/'+original.id,'DELETE',{revision:original.revision})).status,200);
    assert.equal((await s.req('/runs/'+run.id)).status,404);
    assert.equal((await s.req('/workflows/'+copy.data.id)).status,200);
    assert.equal((await s.req('/providers')).status,200);
  } finally {await s.close();await f.close();}
});
test('user examples validate with existing components and import without execution',async()=>{
  const s=await setup();
  try {
    for(const id of ['controlled-amnesia','internet-argument-machine','broken-telephone','context-laboratory']) {
      const template=await s.req<WorkflowRecord['definition']>('/examples/'+id);
      assert.equal(template.status,200);
      const a=await s.req<WorkflowRecord>('/workflows','POST',{graph:template.data});
      const b=await s.req<WorkflowRecord>('/workflows','POST',{graph:template.data});
      assert.equal(a.status,201);assert.equal(b.status,201);
      assert.notEqual(a.data.id,b.data.id);assert.deepEqual(a.data.definition,b.data.definition);
      assert.deepEqual((await s.req('/workflows/'+a.data.id+'/runs')).data,[]);
    }
  } finally {await s.close();}
});

test('user demonstration circuits execute through the existing registry',async()=>{
  const f=await fixture('stream');const s=await setup();
  try {
    const p=await s.req<Provider>('/providers','POST',{alias:'demo-fixture',endpoint:f.endpoint,model:'fixture',stream:true});
    for(const id of ['internet-argument-machine','broken-telephone']) {
      const definition=(await s.req<WorkflowRecord['definition']>('/examples/'+id)).data;
      const created=(await s.req<WorkflowRecord>('/workflows','POST',{graph:definition})).data;
      const bound=await s.req('/workflows/'+created.id+'/provider-bindings/demo-model','PUT',{providerId:p.data.id});
      assert.equal(bound.status,200);
      const result=await s.wait((await start(s,created)).id);
      assert.equal(result.status,'succeeded');assert.equal(result.calls,id==='broken-telephone'?5:3);
      if(id==='broken-telephone') {
        const relays=result.attempts.filter(a=>a.nodeId.startsWith('relay-'));
        assert.equal(relays.length,5);
        assert.ok(relays.every(a=>!a.inputs.context));
        for(let i=1;i<5;i++) {
          const previous=relays.find(a=>a.nodeId==='relay-'+i)!;
          const next=relays.find(a=>a.nodeId==='relay-'+(i+1))!;
          assert.equal(next.inputs.input![0]!.id,previous.outputs!.response!.id);
        }
        assert.ok(result.attempts.some(a=>a.nodeId==='original-view' && a.status==='succeeded'));
      }
    }
    assert.equal(f.requests.length,8);
  } finally {await s.close();await f.close();}
});

test('recording collection instantiates, runs and roundtrips without altering templates',async()=>{
  const f=await fixture('json');const s=await setup();
  const cases=[['hello-intelligence',1],['chatgpt-disassembled',1],['controlled-amnesia',2],
    ['internet-argument-machine',3],['broken-telephone',5],['human-interlock',2],['brain-gym',2],['context-laboratory',2]] as const;
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'collection-fixture',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    for(const [id,calls] of cases) {
      const before=f.requests.length;
      const template=(await s.req<WorkflowRecord['definition']>('/examples/'+id)).data;
      const a=await s.req<WorkflowRecord>('/workflows','POST',{graph:template});
      const b=await s.req<WorkflowRecord>('/workflows','POST',{graph:template});
      assert.equal(a.status,201,id);assert.equal(b.status,201,id);assert.notEqual(a.data.id,b.data.id);
      assert.equal(f.requests.length,before,'Opening must be inert');
      assert.equal((await s.req('/workflows/'+a.data.id+'/plan','POST',{})).status,422,'Provider must be selected');
      const changed=structuredClone(a.data.definition);changed.name='Edited copy';
      assert.equal((await s.req('/workflows/'+a.data.id,'PUT',{revision:a.data.revision,graph:changed})).status,200);
      assert.deepEqual((await s.req<WorkflowRecord['definition']>('/examples/'+id)).data,template);
      assert.deepEqual((await s.req<WorkflowRecord>('/workflows/'+b.data.id)).data.definition,template);
      assert.equal((await s.req('/workflows/'+a.data.id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
      let run=await s.wait((await start(s,a.data)).id);
      if(id==='human-interlock' || id==='brain-gym') {
        assert.equal(run.status,'waiting_for_human');assert.equal(f.requests.length,before+1);
        const interaction=run.attempts.find(a=>a.interaction)!.interaction!;
        const action=id==='human-interlock'?{action:'edit',value:'Discuss alternatives only.'}:{action:'submit',value:'My independent answer.'};
        assert.equal((await s.req('/workflows/'+a.data.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',action)).status,200);
        run=await s.wait(run.id);
      }
      assert.equal(run.status,'succeeded',id+': '+run.error);assert.equal(run.calls,calls,id);
      assert.equal(f.requests.length,before+calls,id);
      if(id==='chatgpt-disassembled') {
        const attempt=run.attempts.find(a=>a.nodeId==='llm')!;
        for(const port of ['input','system','context','memory','model']) assert.equal(attempt.inputs[port]?.length,1,port);
      }
      if(id==='human-interlock') assert.equal(run.attempts.find(a=>a.nodeId==='executor')!.inputs.input![0]!.value,'Discuss alternatives only.');
      if(id==='brain-gym') {
        const evaluator=run.attempts.find(a=>a.nodeId==='evaluate')!;
        assert.equal(evaluator.inputs.input![0]!.value,'My independent answer.');assert.equal(evaluator.inputs.context?.length,1);
      }
      const imported=await s.req<WorkflowRecord>('/workflows','POST',{graph:changed});
      assert.equal(imported.status,201);assert.deepEqual((await s.req('/workflows/'+imported.data.id+'/runs')).data,[]);
      assert.deepEqual((await s.req('/workflows/'+imported.data.id+'/provider-bindings')).data,{});
      const current=(await s.req<WorkflowRecord>('/workflows/'+a.data.id)).data;
      assert.equal((await s.req('/workflows/'+a.data.id,'DELETE',{revision:current.revision})).status,200);
    }
  } finally {await s.close();await f.close();}
});

test('a stream that remains open reaches the absolute deadline with uncommitted evidence',async()=>{
  const f=await fixture('slow');const s=await setup(undefined,250);
  try {
    await configure(s,f.endpoint,true,'private-test-key');
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const result=await s.wait((await start(s,w)).id);
    const failed=result.attempts.find(a=>a.nodeId==='llm')!;
    assert.equal(result.status,'failed');
    assert.equal(failed.status,'failed');
    assert.equal(failed.error,'Inference exceeded the configured 0.25-second request deadline.');
    assert.equal(failed.diagnostic?.code,'REQUEST_DEADLINE');
    assert.equal(failed.diagnostic?.stage,'streaming');
    assert.equal(failed.diagnostic?.timeoutMs,250);
    assert.equal(failed.diagnostic?.phase,'streaming');
    assert.ok((failed.diagnostic?.elapsedMs ?? 0) >= 240);
    assert.ok(failed.partial?.length);
    assert.equal(failed.outputs,undefined);
    assert.equal(result.attempts.find(a=>a.nodeId==='viewer')?.status,'skipped');
    assert.ok(!JSON.stringify(result).includes('private-test-key'));
    assert.equal(f.requests.length,1);
    const persisted=(await s.req<Run>('/runs/'+result.id)).data;
    assert.deepEqual(persisted.attempts.find(a=>a.nodeId==='llm')?.diagnostic,failed.diagnostic);
  } finally {await s.close();await f.close();}
});
test('provider failures expose safe classifications without response bodies',async()=>{
  const f=await fixture('malformed');const s=await setup();
  try {
    await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    for(const [mode,code] of [['malformed','INVALID_STREAM'],['error','PROVIDER_RESPONSE'],['truncated','INVALID_STREAM'],['length','INVALID_STREAM']] as const) {
      f.setMode(mode);
      const result=await s.wait((await start(s,w)).id);
      const diagnostic=result.attempts.find(a=>a.nodeId==='llm')?.diagnostic;
      assert.equal(diagnostic?.code,code);
      assert.equal(diagnostic?.stage,mode==='error'?'connecting':'streaming');
      if(mode==='error') assert.equal(diagnostic?.httpStatus,500);
      assert.ok(!JSON.stringify(result).includes('secret provider error'));
    }
    assert.equal(f.requests.length,4);
  } finally {await s.close();await f.close();}
});

test('configured inactivity preserves partial evidence and skips downstream work',async()=>{
  const f=await fixture('slow');const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const limits={requestDeadlineSeconds:300,streamInactivitySeconds:1,maxOutputTokens:512};
    const updated=await s.req<Provider>('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:true,runtimeLimits:limits});
    assert.equal(updated.status,200);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const run=await s.wait((await start(s,w)).id);
    const attempt=run.attempts.find(a=>a.nodeId==='llm')!;
    assert.equal(run.status,'failed');assert.equal(attempt.diagnostic?.code,'STREAM_INACTIVITY');
    assert.equal(attempt.diagnostic?.timeoutMs,1000);assert.ok(attempt.partial);
    assert.equal(attempt.outputs,undefined);assert.equal(run.attempts.find(a=>a.nodeId==='viewer')?.status,'skipped');
    assert.deepEqual(attempt.provider?.runtimeLimits,limits);assert.equal(attempt.request?.max_tokens,512);
    assert.equal(attempt.requestRuntime?.requestDeadlineMs,300000);
    assert.equal(attempt.requestRuntime?.streamInactivityMs,1000);
    assert.equal(f.requests.length,1);
    const events=(await fetch(s.base+'/api/runs/'+run.id+'/events')).text();
    const list=(await events).split('\n').filter(l=>l.startsWith('data: ')).map(l=>JSON.parse(l.slice(6)) as RunEvent);
    assert.deepEqual(list.find(e=>e.type==='request.sent')?.data.runtimeLimits,limits);
    assert.deepEqual(list.find(e=>e.type==='request.sent')?.data.requestRuntime,attempt.requestRuntime);
    assert.equal((list.find(e=>e.type==='node.terminal' && e.nodeId==='llm')?.data.diagnostic as {code:string}).code,'STREAM_INACTIVITY');
    assert.ok(!list.some(e=>e.type==='artifact.committed' && e.nodeId==='llm'));
  } finally {await s.close();await f.close();}
});

test('subsequent runs capture updated limits without rewriting historical evidence',async()=>{
  const f=await fixture();const s=await setup();
  try {
    const p=await configure(s,f.endpoint);
    const w=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!;
    const first=await s.wait((await start(s,w)).id);
    const old=first.attempts.find(a=>a.nodeId==='llm')!;
    assert.equal(old.requestRuntime?.requestDeadlineMs,60000);
    const update=await s.req<Provider>('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:true,
      runtimeLimits:{requestDeadlineSeconds:600,streamInactivitySeconds:180}});
    assert.equal(update.status,200);
    const second=await s.wait((await start(s,w)).id);
    const next=second.attempts.find(a=>a.nodeId==='llm')!;
    assert.equal(next.requestRuntime?.requestDeadlineMs,600000);
    assert.equal(next.requestRuntime?.streamInactivityMs,180000);
    assert.equal(next.provider?.revision,update.data.revision);
    const historical=(await s.req<Run>('/runs/'+first.id)).data.attempts.find(a=>a.nodeId==='llm')!;
    assert.deepEqual(historical.requestRuntime,old.requestRuntime);
    assert.equal(f.requests.length,2);
  } finally {await s.close();await f.close();}
});

test('department active budget applies across sequential calls and can be increased for a later run',async()=>{
  const f=await fixture('stream',undefined,250);const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'budget-fixture',endpoint:f.endpoint,model:'fixture',stream:true})).data;
    const graph=(await s.req<import('@circuits/contracts').Workflow>('/examples/intellectual-department')).data;
    const short={...graph,budget:{maxModelCalls:20,activeSeconds:1}};
    const w=(await s.req<WorkflowRecord>('/workflows','POST',{graph:short})).data;
    await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const first=await s.wait((await start(s,w)).id);
    assert.equal(first.status,'limited');assert.equal(first.termination,'budget_exhausted');
    assert.equal(first.error,'Active execution duration exhausted');
    assert.ok(first.calls<6);
    const current=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    const update=await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:current.revision,graph:{...short,budget:{maxModelCalls:20,activeSeconds:30}}});
    assert.equal(update.status,200);
    const second=await s.wait((await start(s,update.data)).id);
    assert.equal(second.status,'succeeded');assert.equal(second.calls,6);
    assert.equal((await s.req<Run>('/runs/'+first.id)).data.termination,'budget_exhausted');
  } finally {await s.close();await f.close();}
});

test('Intellectual Department isolates independent requests and grouping leaves execution unchanged',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'department-fixture',endpoint:f.endpoint,model:'fixture-model',stream:false})).data;
    const graph=(await s.req<import('@circuits/contracts').Workflow>('/examples/intellectual-department')).data;
    assert.equal(graph.budget?.activeSeconds,1800);
    assert.equal(graph.budget?.maxModelCalls,20);
    const created=await s.req<WorkflowRecord>('/workflows','POST',{graph});
    assert.equal(created.status,201);
    const w=created.data;
    assert.equal((await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
    const r=await s.wait((await start(s,w)).id);
    assert.equal(r.status,'succeeded');assert.equal(r.calls,6);assert.equal(f.requests.length,6);
    assert.deepEqual(r.groups,graph.groups);
    const requests=f.requests.map(r=>r.body);
    const find=(phrase:string)=>requests.find(b=>JSON.stringify(b).includes(phrase))!;
    const independent=find('Analyze the situation independently'), review=find('Review the independent analysis');
    const advocate=find('Construct the strongest reasonable argument');
    assert.ok(independent && review && advocate);
    for(const body of [independent,review]) {
      assert.doesNotMatch(JSON.stringify(body),/taken for granted|firm start time/);
    }
    assert.match(JSON.stringify(advocate),/taken for granted/);
    assert.match(JSON.stringify(advocate),/firm start time/);
    if(process.env.CAPTURE_C0036_REQUESTS) writeFileSync('docs/images/c0036-fixture-requests.json',JSON.stringify({
      description:'Actual loopback fixture request bodies. No credentials or headers are included.',
      requests
    },null,2)+'\n');
    const ungrouped=structuredClone(graph);delete ungrouped.groups;
    const plain=(await s.req<WorkflowRecord>('/workflows','POST',{graph:ungrouped})).data;
    await s.req('/workflows/'+plain.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const second=await s.wait((await start(s,plain)).id);
    assert.equal(second.status,'succeeded');
    assert.deepEqual(f.requests.slice(6).map(r=>r.body),requests);
    const latest=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    const dup=await s.req<WorkflowRecord>('/workflows/'+w.id+'/duplicate','POST',{revision:latest.revision,name:'Department copy'});
    assert.equal(dup.status,201);
    assert.deepEqual(dup.data.definition.groups,graph.groups);
    const imported=await s.req<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(JSON.stringify(w.definition))});
    assert.deepEqual(imported.data.definition,graph);
  } finally {await s.close();await f.close();}
});

test('Genesis Machine executes independent branches, preserves criticism and roundtrips',async()=>{
  const responses=Array.from({length:8},(_,i)=>'Distinct fixture response '+(i+1));
  const f=await fixture('stream',responses,5);const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'genesis-fixture',endpoint:f.endpoint,model:'fixture',stream:true})).data;
    const graph=(await s.req<WorkflowRecord['definition']>('/examples/genesis-machine')).data;
    assert.equal(graph.nodes.length,20);assert.equal(graph.groups?.length,5);
    assert.deepEqual(graph.budget,{maxModelCalls:20,activeSeconds:3600});
    const created=await s.req<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(JSON.stringify(graph))});
    assert.equal(created.status,201);assert.deepEqual(created.data.definition,graph);
    assert.deepEqual((await s.req('/workflows/'+created.data.id+'/runs')).data,[]);
    assert.equal((await s.req('/workflows/'+created.data.id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
    const run=await s.wait((await start(s,created.data)).id);
    assert.equal(run.status,'succeeded',run.error);assert.equal(run.calls,8);assert.equal(f.requests.length,8);
    assert.deepEqual(run.groups,graph.groups);
    const attempt=(id:string)=>run.attempts.find(a=>a.nodeId===id)!;
    for(const id of ['inventor','engineer','radical']) {
      assert.equal(attempt(id).inputs.input![0]!.source?.nodeId,'problem');
      assert.equal(attempt(id).inputs.context,undefined);
    }
    for(const id of ['feasibility','logic','agency']) {
      assert.equal(attempt(id).inputs.context![0]!.source?.nodeId,'ideas-context');
      assert.equal(attempt(id).inputs.input![0]!.source?.nodeId,'problem');
    }
    assert.equal(attempt('refine').inputs.context![0]!.source?.nodeId,'criticism-context');
    assert.equal(attempt('synthesis').inputs.context![0]!.source?.nodeId,'evidence-context');
    assert.equal(attempt('report').inputs.text![0]!.id,attempt('synthesis').outputs!.response!.id);
    assert.deepEqual((await s.req<WorkflowRecord['definition']>('/examples/genesis-machine')).data,graph);
  } finally {await s.close();await f.close();}
});

test('Temperature Bench sends three distinct configurations and preserves historical evidence',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=(await s.req<Provider>('/providers','POST',{alias:'bench',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    const template=(await s.req<import('@circuits/contracts').Workflow>('/examples/temperature-bench')).data;
    let w=(await s.req<WorkflowRecord>('/workflows','POST',{graph:template})).data;
    assert.equal((await s.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id})).status,200);
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id)).data;
    const first=await s.wait((await start(s,w)).id);
    assert.equal(first.status,'succeeded');assert.equal(first.calls,3);
    const branches=['llm-1','llm-2','llm-3'].map(id=>first.attempts.find(a=>a.nodeId===id)!);
    assert.deepEqual(branches.map(a=>a.request?.temperature),[0.1,0.5,1]);
    for(const a of branches) {
      assert.deepEqual(a.request?.messages,branches[0]!.request?.messages);
      assert.ok(f.requests.some(r=>JSON.stringify(r.body)===JSON.stringify(a.request)));
      assert.equal(a.generation?.sources.temperature,'connected');
    }
    const edited=structuredClone(w.definition);
    edited.nodes.find(n=>n.id==='number-1')!.config.value=0.3;
    edited.nodes.find(n=>n.id==='sampling-2')!.config.settings={temperature:0.7};
    edited.edges.find(e=>e.target==='sampling-2')!.enabled=false;
    w=(await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:edited})).data;
    const second=await s.wait((await start(s,w)).id);
    assert.equal(second.status,'succeeded');
    assert.equal(second.attempts.find(a=>a.nodeId==='llm-1')?.request?.temperature,0.3);
    assert.equal(second.attempts.find(a=>a.nodeId==='llm-2')?.request?.temperature,0.7);
    const historical=(await s.req<Run>('/runs/'+first.id)).data;
    assert.deepEqual(historical.attempts.find(a=>a.nodeId==='llm-1')?.generation,branches[0]!.generation);
    assert.equal(historical.attempts.find(a=>a.nodeId==='llm-1')?.request?.temperature,0.1);
    assert.equal(f.requests.length,6);
    const imported=(await s.req<WorkflowRecord>('/workflows','POST',{graph:w.definition})).data;
    assert.deepEqual(imported.definition,w.definition);
    assert.deepEqual((await s.req('/workflows/'+imported.id+'/provider-bindings')).data,{});
    if(process.env.CAPTURE_C0039) writeFileSync('docs/images/c0039-request-evidence.json',JSON.stringify({
      evidence:'Actual loopback fixture request bodies. Identical fixture responses do not measure model behavior.',
      branches:branches.map(a=>({nodeId:a.nodeId,request:a.request,generation:a.generation})),
      secondRun:second.attempts.filter(a=>a.request).map(a=>({nodeId:a.nodeId,request:a.request,generation:a.generation}))
    },null,2)+'\n');
  } finally {await s.close();await f.close();}
});

test('conditional routing never invokes the inactive model branch and merges only active values',async()=>{
  const f=await fixture('json');const s=await setup();
  try {
    const p=await configure(s,f.endpoint,false);
    const original=(await s.req<WorkflowRecord[]>('/workflows')).data[0]!.definition;
    const template=(type:string,id:string,config:Record<string,unknown>={})=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
    const edge=(source:string,sourcePort:string,target:string,targetPort:string)=>({id:source+sourcePort+target+targetPort,source,sourcePort,target,targetPort,enabled:true,order:0});
    const graph={...original,name:'Branch test',nodes:[
      template('core.text','text',{text:'Question'}),template('core.boolean','condition',{value:false}),
      template('core.route-text','route'),template('core.llm','model',{modelMode:'inline',profileAlias:'demo-model',systemMode:'inline',systemPrompt:''}),
      template('core.merge-text','merge'),template('core.markdown','view')
    ],edges:[edge('text','text','route','data'),edge('condition','boolean','route','condition'),
      edge('route','true','model','input'),edge('model','response','merge','first'),
      edge('route','false','merge','second'),edge('merge','result','view','text')]};
    const created=(await s.req<WorkflowRecord>('/workflows','POST',{graph})).data;
    await s.req('/workflows/'+created.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    let w=(await s.req<WorkflowRecord>('/workflows/'+created.id)).data;
    let r=await s.wait((await start(s,w)).id);
    assert.equal(r.status,'succeeded');assert.equal(r.calls,0);assert.equal(f.requests.length,0);
    assert.equal(r.attempts.find(a=>a.nodeId==='model')?.status,'inactive');
    assert.equal(r.attempts.find(a=>a.nodeId==='merge')?.outputs?.result?.value,'Question');
    graph.nodes.find(n=>n.id==='condition')!.config={value:true};
    const saved=await s.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph});
    assert.equal(saved.status,200);w=saved.data;
    r=await s.wait((await start(s,w)).id);
    assert.equal(r.status,'succeeded');assert.equal(r.calls,1);assert.equal(f.requests.length,1);
    assert.equal(r.attempts.find(a=>a.nodeId==='route')?.outputs?.false,undefined);
    assert.equal(r.attempts.find(a=>a.nodeId==='merge')?.outputs?.result?.value,'# Result\n\nExact text.');
  } finally {await s.close();await f.close();}
});
