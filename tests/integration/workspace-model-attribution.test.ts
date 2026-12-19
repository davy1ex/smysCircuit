import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {WorkflowRecord,Provider,Run,RunPlan,Workflow} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('one multi-participant pipeline records the model for each response',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'model-attribution-'));
  const model=await fixture('stream',['Engineering view','Critique','Alternative'],20);
  const instance=createApp({directory});
  async function call<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const r=await instance.app.inject({url:'/api'+path,method,headers:{host:'localhost:0',origin:'http://localhost:0'},...(body===undefined?{}:{payload:body as object})});
    assert.ok(r.statusCode<300,r.body);return r.json() as T;
  }
  async function wait(id:string,status:Run['status'],iteration=1) {
    for(let i=0;i<500;i++) {
      const r=await call<Run>('/runs/'+id);
      if(r.status===status && (status!=='waiting_for_human' || r.attempts.some(a=>a.status===status && a.iteration===iteration))) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timed out');
  }
  try {
    const a=await call<Provider>('/providers','POST',{alias:'First',endpoint:model.endpoint,model:'model-a',stream:true});
    const b=await call<Provider>('/providers','POST',{alias:'Second',endpoint:model.endpoint,model:'model-b',stream:true});
    const graph=JSON.parse(readFileSync('examples/workflows/22-multichat.json','utf8')) as Workflow;
    graph.bindings.push({alias:'critic-model',kind:'provider',label:'Critic provider'});
    graph.nodes.find(n=>n.id==='model-critic')!.config.profileAlias='critic-model';
    const w=await call<WorkflowRecord>('/workflows','POST',{graph});
    await call('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:a.id});
    await call('/workflows/'+w.id+'/provider-bindings/critic-model','PUT',{providerId:b.id});
    const plan=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const run=await call<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'local'});
    const waiting=await wait(run.id,'waiting_for_human');
    const interaction=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await call('/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text:'Review the opening.',recipients:'["engineer","critic","inventor"]'}});
    const next=await wait(run.id,'waiting_for_human',2);
    assert.equal(next.attempts.find(a=>a.nodeId==='model-engineer' && a.metrics)?.metrics?.requestedModel,'model-a');
    assert.equal(next.attempts.find(a=>a.nodeId==='model-critic' && a.metrics)?.metrics?.requestedModel,'model-b');
    assert.deepEqual(model.requests.map(r=>r.body.model),['model-a','model-b','model-a']);
  } finally {await instance.engine.stop();await instance.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});
