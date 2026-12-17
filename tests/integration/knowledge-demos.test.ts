import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Workflow,WorkflowRecord,Provider,RunPlan,Run,LocalTextFile} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('fictional demonstrations execute with explicit context and private transfer gates',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-demo-')),server=createApp({directory});
  const f=await fixture('json');
  await server.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(server.app.server.address() as {port:number}).port;
  async function call<T>(path:string,method='GET',body?:unknown,status=200):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.equal(r.status,status,await r.clone().text());return await r.json() as T;
  }
  async function run(w:WorkflowRecord) {
    const p=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const started=await call<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,approved:true,planHash:p.hash,maxCalls:p.calls},202);
    for(let i=0;i<200;i++) {
      const r=await call<Run>('/runs/'+started.id);
      if(!['queued','running'].includes(r.status)) {assert.equal(r.status,'succeeded',r.error);return r;}
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Run timeout');
  }
  try {
    const provider=await call<Provider>('/providers','POST',{alias:'fixture-demo',endpoint:f.endpoint,model:'fixture',stream:false},201);
    for(const id of ['personal-context-laboratory','digital-conscience','writing-style-context']) {
      const graph=await call<Workflow>('/knowledge/examples/'+id,'POST',{});
      const w=await call<WorkflowRecord>('/workflows','POST',{graph},201);
      await call('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
      const saved=await call<WorkflowRecord>('/workflows/'+w.id);
      const before=f.requests.length;
      const result=await run(saved);
      const sent=f.requests.slice(before).map(r=>JSON.stringify(r.body));
      if(id==='writing-style-context') {
        assert.equal(sent.length,1);assert.match(sent[0]!,/A library shelf can be a map/);assert.match(sent[0]!,/short paragraphs/);
        const files=await call<LocalTextFile[]>('/knowledge/files');
        const file=files.at(-1)!;
        await call('/knowledge/files/'+file.id,'PUT',{revision:file.revision,file:{name:file.name,content:'Refreshed example',sensitivity:'private'}});
        await run(saved);
        assert.match(JSON.stringify(f.requests.at(-1)!.body),/Refreshed example/);
      } else {
        assert.equal(sent.length,2);
        assert.equal(sent.filter(s=>s.includes('additionalContext')).length,1);
        assert.ok(result.attempts.find(a=>a.nodeId==='inspect')?.outputs?.text);
        const changed=structuredClone(saved.definition);
        for(const e of changed.edges.filter(e=>e.target==='personal' && e.targetPort==='context')) e.enabled=false;
        const disconnected=await call<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:changed});
        const start=f.requests.length;await run(disconnected);
        assert.ok(f.requests.slice(start).every(r=>!JSON.stringify(r.body).includes('additionalContext')));
        if(id==='digital-conscience') assert.match(sent.join(''),/opportunity cost/);
      }
    }
    const remote=await call<Provider>('/providers','POST',{alias:'remote-test',endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true},201);
    const graph=await call<Workflow>('/knowledge/examples/digital-conscience','POST',{});
    const w=await call<WorkflowRecord>('/workflows','POST',{graph},201);
    await call('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:remote.id});
    const saved=await call<WorkflowRecord>('/workflows/'+w.id);
    const plan=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.requiresPrivateTransfer,true);
    await call('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:saved.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},403);
    assert.ok(!JSON.stringify(w.definition).includes('opportunity cost'));
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
