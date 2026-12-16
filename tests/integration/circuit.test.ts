import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { request as httpRequest } from 'node:http';
import { createApp } from '../../apps/server/src/app/server.ts';
import { fixture } from '../fixtures/provider.ts';
import type { FixtureMode } from '../fixtures/provider.ts';
import type { Provider, Run, RunPlan, WorkflowRecord, RunEvent } from '@circuits/contracts';

async function setup() {
  const directory=mkdtempSync(join(tmpdir(),'circuits-test-'));
  const server=createApp({directory});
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
    s.store.db.prepare('INSERT INTO providers VALUES (?,?,?,?,?,?,?)')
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
