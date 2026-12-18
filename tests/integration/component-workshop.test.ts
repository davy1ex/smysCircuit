import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import type {Provider,Run,RunPlan,Workflow,WorkflowRecord} from '@circuits/contracts';

test('component presets survive restart, exclude bindings and remain independent',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'workshop-'));
  let server=createApp({directory});
  try {
    let p=server.componentPresets.create({name:'Logic Auditor',type:'core.llm',version:'1.0.0',
      config:{modelMode:'inline',profileAlias:'local',systemMode:'inline',systemPrompt:'Audit logic.'},fields:['systemPrompt']});
    assert.deepEqual(p.config,{systemPrompt:'Audit logic.'});
    assert.throws(()=>server.componentPresets.create({name:'Bad',type:'core.llm',version:'1.0.0',
      config:{profileAlias:'secret'},fields:['profileAlias']}));
    assert.throws(()=>server.componentPresets.create({name:'Bad',type:'core.context',version:'1.0.0',
      config:{documents:[]},fields:['documents']}));
    const instance={...p.config};
    p=server.componentPresets.rename(p.id,{name:'Auditor',revision:p.revision});
    assert.throws(()=>server.componentPresets.delete(p.id,1));
    await server.app.close();
    server=createApp({directory});
    assert.equal(server.componentPresets.list()[0]?.name,'Auditor');
    server.componentPresets.delete(p.id,p.revision);
    assert.deepEqual(instance,{systemPrompt:'Audit logic.'});
    assert.deepEqual(server.componentPresets.list(),[]);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('portable detector executes structured fixture responses and reports unavailable components',async()=>{
  const f=await fixture('json',['{"position":"support"}','{"position":"oppose"}']);
  const directory=mkdtempSync(join(tmpdir(),'workshop-'));
  const server=createApp({directory});
  await server.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  async function req<T>(path:string,method='GET',body?:unknown) {
    const response=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:await response.json() as T};
  }
  try {
    const graph=JSON.parse(readFileSync('examples/workflows/25-flip-flop-detector.json','utf8')) as Workflow;
    const unknown=structuredClone(graph);unknown.nodes.find(n=>n.id==='compare')!.type='missing.comparator';
    const draft=(await req<WorkflowRecord>('/workflows','POST',{graph:unknown})).data;
    const invalid=await req<{message:string}>('/workflows/'+draft.id+'/plan','POST',{});
    assert.equal(invalid.status,422);assert.match(invalid.data.message,/Unknown component or version: missing.comparator/);
    const provider=(await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    const w=(await req<WorkflowRecord>('/workflows','POST',{graph})).data;
    for(const alias of ['demo-a','demo-b']) assert.equal((await req('/workflows/'+w.id+'/provider-bindings/'+alias,'PUT',{providerId:provider.id})).status,200);
    const plan=(await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
    assert.equal(plan.calls,2);
    const started=(await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:2,sensitivity:'non-sensitive'})).data;
    let run=started;
    for(let i=0;i<200 && ['queued','running'].includes(run.status);i++) {
      await new Promise(resolve=>setTimeout(resolve,15));run=(await req<Run>('/runs/'+started.id)).data;
    }
    assert.equal(run.status,'succeeded',run.error);
    const comparison=run.attempts.find(a=>a.nodeId==='compare');
    assert.equal(comparison?.outputs?.reversal?.value,true);
    assert.equal(f.requests.length,2);
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
