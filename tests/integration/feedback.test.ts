import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,WorkflowRecord,Provider,Workflow} from '@circuits/contracts';
import {summarizeInference} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('bounded feedback preserves attempts, state and a second durable human request',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-feedback-'));
  const responses=['{"correct":false,"hint":"Subtract 5"}','{"correct":true,"hint":"Well done"}'];
  const f=await fixture('json',responses);
  let server=createApp({directory}),base='';
  async function listen(){await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;}
  async function req<T>(path:string,method='GET',body?:unknown) {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:res.status,data:await res.json() as T};
  }
  async function wait(id:string,status:string) {
    for(let i=0;i<300;i++) {const r=(await req<Run>('/runs/'+id)).data;if(r.status===status)return r;await new Promise(r=>setTimeout(r,10));}
    throw new Error('Did not reach '+status);
  }
  const node=(type:string,id:string,config:Record<string,unknown>={})=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
  const edge=(source:string,sourcePort:string,target:string,targetPort:string)=>({id:source+'-'+sourcePort+'-'+target+'-'+targetPort,source,sourcePort,target,targetPort,enabled:true,order:0});
  try {
    await listen();
    const p=(await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false})).data;
    const original=(await req<WorkflowRecord[]>('/workflows')).data[0]!.definition;
    const schema=JSON.stringify({type:'object',properties:{correct:{type:'boolean'},hint:{type:'string'}},required:['correct','hint'],additionalProperties:false});
    const graph:Workflow={...original,name:'Feedback test',groups:undefined,nodes:[
      node('core.structured-value','initial',{value:'{"hint":"Begin"}'}),node('core.loop-state','state'),
      node('core.field-extractor','hint',{field:'hint',type:'text'}),node('core.human-interlock','human',{mode:'response'}),
      node('core.structured-llm','evaluate',{profileAlias:'demo-model',systemPrompt:'Evaluate answer',schema,mode:'local'}),
      node('core.field-extractor','correct',{field:'correct',type:'boolean'})
    ],edges:[edge('initial','value','state','initial'),edge('state','state','hint','data'),edge('hint','text','human','proposal'),
      edge('human','approved','evaluate','input'),edge('evaluate','result','correct','data')],loops:[{
      id:'loop',label:'Feedback',members:['state','hint','human','evaluate','correct'],stateNode:'state',
      stateSource:{nodeId:'evaluate',port:'result'},condition:{nodeId:'correct',port:'boolean'},maxIterations:5
    }],bindings:[{alias:'demo-model',kind:'provider',label:'Fixture'}]};
    const w=(await req<WorkflowRecord>('/workflows','POST',{graph})).data;
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=(await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
    assert.equal(plan.calls,5);
    const started=(await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'})).data;
    let r=await wait(started.id,'waiting_for_human');
    const first=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    assert.equal(first.iteration,1);
    const action=(id:string)=>'/workflows/'+w.id+'/runs/'+started.id+'/interactions/'+id;
    assert.equal((await req(action(first.id),'POST',{action:'submit',value:'9'})).status,200);
    for(let i=0;i<300;i++) {r=(await req<Run>('/runs/'+started.id)).data;if(r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===2)) break;await new Promise(r=>setTimeout(r,10));}
    const second=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    assert.equal(second.iteration,2);assert.notEqual(first.id,second.id);
    assert.equal(second.request.value.value,'Subtract 5');assert.equal(f.requests.length,1);
    assert.equal((await req(action(first.id),'POST',{action:'submit',value:'5'})).status,409);
    await server.app.close();server=createApp({directory});await listen();
    assert.equal(f.requests.length,1);
    assert.equal((await req(action(second.id),'POST',{action:'submit',value:'5 because 3x=15'})).status,200);
    r=await wait(started.id,'succeeded');
    assert.equal(f.requests.length,2);assert.equal(r.calls,2);assert.equal(r.loops?.loop?.reason,'condition');
    const evaluations=r.attempts.filter(a=>a.nodeId==='evaluate');
    assert.equal(summarizeInference(r.attempts).calls,2);
    assert.equal(summarizeInference(r.attempts).total,14);
    assert.ok(evaluations.every(a=>a.metrics?.status==='succeeded' && a.metrics.firstTokenMs===undefined));
    assert.equal(evaluations.length,2);assert.notEqual(evaluations[0]!.outputs?.result?.id,evaluations[1]!.outputs?.result?.id);
    assert.equal(evaluations[1]!.outputs?.result?.source?.iteration,2);
    assert.equal(r.attempts.filter(a=>a.nodeId==='state')[1]!.inputs.initial?.[0]?.id,evaluations[0]!.outputs?.result?.id);
    assert.equal((await req(action(second.id),'POST',{action:'submit',value:'again'})).status,409);
    assert.equal((await req('/workflows/'+w.id+'/plan','POST',{scope:{mode:'node',nodeId:'evaluate',runId:r.id}})).status,422);
    assert.equal((await req('/workflows/'+w.id+'/pins/evaluate','PUT',{runId:r.id})).status,422);
    // The condition takes precedence on the last allowed iteration.
    responses.push('{"correct":false,"hint":"Try again"}','{"correct":true,"hint":"Correct"}');
    let saved=(await req<WorkflowRecord>('/workflows/'+w.id)).data;
    const two=structuredClone(saved.definition);two.loops![0]!.maxIterations=2;
    saved=(await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:two})).data;
    async function begin() {
      const plan=(await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
      return (await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'})).data;
    }
    async function answer(runId:string,value:string) {
      for(let i=0;i<300;i++) {
        const run=(await req<Run>('/runs/'+runId)).data;
        const pending=run.attempts.find(a=>a.status==='waiting_for_human')?.interaction;
        if(pending) {
          const res=await req('/workflows/'+w.id+'/runs/'+runId+'/interactions/'+pending.id,'POST',{action:'submit',value});
          assert.equal(res.status,200);return;
        }
        await new Promise(r=>setTimeout(r,10));
      }
      throw new Error('No pending interaction');
    }
    let next=await begin();await answer(next.id,'9');await answer(next.id,'5');
    let completed=await wait(next.id,'succeeded');
    assert.equal(completed.loops?.loop?.reason,'condition');assert.equal(completed.loops?.loop?.iteration,2);
    responses.push('{"correct":false,"hint":"Again"}','{"correct":false,"hint":"Review"}');
    next=await begin();await answer(next.id,'9');await answer(next.id,'8');
    completed=await wait(next.id,'succeeded');
    assert.equal(completed.loops?.loop?.reason,'iteration_limit');
    const limited=structuredClone(saved.definition);limited.budget={maxModelCalls:1,activeSeconds:300};
    saved=(await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:limited})).data;
    responses.push('{"correct":false,"hint":"Again"}');
    next=await begin();await answer(next.id,'9');await answer(next.id,'8');
    completed=await wait(next.id,'limited');
    assert.equal(completed.calls,1);assert.equal(completed.termination,'budget_exhausted');
    next=await begin();
    const waiting=await wait(next.id,'waiting_for_human');
    const pending=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    server.engine.cancel(next.id);
    assert.equal((await wait(next.id,'cancelled')).calls,0);
    assert.equal((await req('/workflows/'+w.id+'/runs/'+next.id+'/interactions/'+pending.id,'POST',{action:'submit',value:'5'})).status,409);
    // A stop during a dispatched provider request prevents later iterations.
    await req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:true});
    f.setMode('slow');next=await begin();await answer(next.id,'9');
    for(let i=0;i<300;i++) {
      const current=(await req<Run>('/runs/'+next.id)).data;
      if(current.calls) break;
      await new Promise(r=>setTimeout(r,10));
    }
    server.engine.cancel(next.id);
    completed=await wait(next.id,'cancelled');
    assert.equal(completed.calls,1);assert.equal(completed.loops?.loop?.iteration,1);
    assert.equal(completed.attempts.find(a=>a.metrics)?.metrics?.status,'cancelled');
    assert.equal(summarizeInference(completed.attempts).total,undefined);
    await req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:true,
      runtimeLimits:{requestDeadlineSeconds:1,streamInactivitySeconds:1}});
    next=await begin();await answer(next.id,'9');
    completed=await wait(next.id,'failed');
    assert.equal(completed.calls,1);
    assert.ok(['REQUEST_DEADLINE','STREAM_INACTIVITY'].includes(completed.attempts.find(a=>a.nodeId==='evaluate')?.diagnostic?.code ?? ''));
    assert.equal(completed.loops?.loop?.iteration,1);
    // Native mode sends a schema only to an explicitly selected OpenAI dialect.
    f.setMode('json');
    await req('/providers/'+p.id,'PUT',{alias:p.alias,endpoint:p.endpoint,model:p.model,stream:false,dialect:'openai'});
    const native=structuredClone(saved.definition);
    native.nodes.find(n=>n.id==='evaluate')!.config.mode='native';
    saved=(await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:native})).data;
    responses[f.requests.length]='{"correct":true,"hint":"Correct"}';
    next=await begin();await answer(next.id,'5');
    completed=await wait(next.id,'succeeded');
    assert.equal(completed.loops?.loop?.reason,'condition');
    assert.equal((f.requests.at(-1)!.body.response_format as {type:string}).type,'json_schema');



  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
