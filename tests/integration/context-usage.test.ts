import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Provider,Run,RunPlan,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('Context Usage Laboratory measures actual sends, disconnected inputs and durable snapshots',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'context-usage-'));
  const f=await fixture('json');
  let server=createApp({directory});
  async function listen(){await server.app.listen({host:'127.0.0.1',port:0});}
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function run(w:WorkflowRecord) {
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const started=await req<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls});
    for(let i=0;i<300;i++) {
      const r=await req<Run>('/runs/'+started.id);
      if(!['queued','running'].includes(r.status)) {assert.equal(r.status,'succeeded',r.error);return r;}
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Run timeout');
  }
  try {
    await listen();
    const p=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture-model',stream:false,
      runtimeLimits:{contextWindowTokens:32}});
    const w=await req<WorkflowRecord>('/workflow-templates/context-usage-laboratory/instantiate','POST',{});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const saved=await req<WorkflowRecord>('/workflows/'+w.id);
    const first=await run(saved);
    const calls=first.attempts.filter(a=>a.contextUsage);
    assert.equal(calls.length,3);
    assert.equal(f.requests.length,3);
    const byId=(id:string)=>calls.find(a=>a.nodeId===id)!;
    assert.equal(byId('baseline').contextUsage!.categories.history,0);
    assert.ok(byId('history-call').contextUsage!.categories.history>0);
    assert.ok(byId('knowledge-call').contextUsage!.categories.knowledge>0);
    const trace=calls.map(a=>{
      const u=a.contextUsage!;
      const sent=f.requests.find(r=>JSON.stringify(r.body)===JSON.stringify(a.request))!;
      assert.ok(sent);
      const messages=sent.body.messages as {content:string}[];
      assert.equal(u.contentBytes,messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0));
      assert.equal(u.estimatedTokens,Math.ceil(u.contentBytes/4));
      assert.equal(a.metrics?.usage?.input,4);
      assert.notEqual(u.estimatedTokens,4);
      return {node:a.nodeId,contentBytes:u.contentBytes,estimatedTokens:u.estimatedTokens,categories:u.categories,
        windowTokens:u.windowTokens,providerInput:a.metrics?.usage?.input};
    });
    if(process.env.CAPTURE_C007_2_TRACE) writeFileSync('docs/examples/c007-2-context-trace.json',JSON.stringify({
      fixture:'Loopback JSON, fictional inputs; no request content or resource identifiers',calls:trace},null,2)+'\n');
    const changed=structuredClone(saved.definition);
    for(const e of changed.edges) if(e.targetPort==='memory' || e.targetPort==='context') e.enabled=false;
    const updated=await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:changed});
    const second=await run(updated);
    assert.ok(second.attempts.filter(a=>a.contextUsage).every(a=>a.contextUsage!.categories.history===0 && a.contextUsage!.categories.knowledge===0));
    await server.app.close();server=createApp({directory});await listen();
    assert.deepEqual((await req<Run>('/runs/'+first.id)).attempts,first.attempts);
  } finally {await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
