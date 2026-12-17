import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,Workflow,WorkflowRecord,Provider,Interaction} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
const assessment=(feedback:string,correct=false,assessment='other',task=exercise)=>JSON.stringify({task,feedback,expected:5,correct,assessment});
test('adaptive tutor keeps actions, attempts, language and recovery explicit',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'adaptive-tutor-'));
  const f=await fixture('json',[
    JSON.stringify({task:exercise,expected:5,topic:'Linear equations',language:'English',difficulty:'standard'}),
    assessment('Nine does not satisfy the equation. Subtract 5 first.',false,'incorrect'),
    assessment('The number is right. Explain how you isolated x.',false,'incomplete'),
    assessment('Subtract 5 from both sides.'),
    assessment('The left side contains a variable term.'),
    JSON.stringify({action:'language',text:'Russian'}),
    assessment('Теперь решаем уравнение.',false,'other','Решите 3x + 5 = 20 и объясните решение.'),
    JSON.stringify({action:'offtopic',text:'хочу какать'}),
    assessment('Можно продолжить или закончить.'),
    assessment('Верно. Вычли 5 и разделили на 3.',true,'correct')
  ]);
  let server=createApp({directory}),base='';
  async function listen(){await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;}
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:string,iteration?:number):Promise<Run> {
    for(let i=0;i<500;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      if(['failed','limited','cancelled'].includes(r.status)) throw Error(JSON.stringify({status:r.status,error:r.error,attempt:r.attempts.find(a=>a.status==='failed')}));
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Timed out waiting for '+status);
  }
  const pending=(r:Run)=>r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
  try {
    await listen();
    const p=await req<Provider>('/providers','POST',{alias:'adaptive-fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<Workflow>('/examples/brain-gym-v3');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const run=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    const path=(i:Interaction)=>'/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+i.id;
    let current=await wait(run.id,'waiting_for_human',1);
    const first=pending(current);
    assert.equal(first.request.specification?.task,exercise);
    for(const action of [{action:'choose',id:'unknown',values:{}},{action:'choose',id:'check',values:{}},{action:'submit',value:'9'}]) {
      const res=await fetch(base+'/api'+path(first),{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(action)});
      assert.equal(res.status,422);
    }
    async function choose(id:string,text='') {
      const i=pending(current);
      await req(path(i),'POST',{action:'choose',id,values:text?{text}:{}});
    }
    await choose('check','9');current=await wait(run.id,'waiting_for_human',2);
    assert.match(pending(current).request.specification!.feedback!,/Nine/);
    const stale=await fetch(base+'/api'+path(first),{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({action:'choose',id:'check',values:{text:'5'}})});
    assert.equal(stale.status,409);
    await choose('check','x = 5');current=await wait(run.id,'waiting_for_human',3);
    assert.match(pending(current).request.specification!.feedback!,/Explain/);
    await choose('hint');current=await wait(run.id,'waiting_for_human',4);
    await choose('clarify');current=await wait(run.id,'waiting_for_human',5);
    const before=pending(current);
    await server.app.close();server=createApp({directory});await listen();
    current=await wait(run.id,'waiting_for_human',5);
    assert.equal(pending(current).id,before.id);assert.equal(f.requests.length,5);
    const recovery={sameInteraction:pending(current).id===before.id,callsBefore:5,callsAfter:current.calls};
    await choose('message','пиши на русском');current=await wait(run.id,'waiting_for_human',6);
    assert.equal(pending(current).request.specification!.state!.language,'Russian');
    assert.equal(pending(current).request.specification!.state!.answers,2);
    assert.equal(pending(current).request.specification!.state!.assistance,2);
    await choose('message','хочу какать');current=await wait(run.id,'waiting_for_human',7);
    assert.equal(pending(current).request.specification!.state!.answers,2);
    await choose('check','5. Subtract 5 then divide by 3.');
    const done=await wait(run.id,'succeeded');
    assert.equal(done.loops?.['tutor-loop']?.reason,'condition');
    const final=done.attempts.filter(a=>a.nodeId==='update').at(-1)!.outputs!.result!.value as Record<string,unknown>;
    assert.equal(final.answers,3);assert.equal(final.incorrect,1);assert.equal(final.assistance,2);assert.equal(final.reason,'learning completed');
    assert.equal(f.requests.length,10);
    if(process.env.CAPTURE_C003101) {
      mkdirSync('docs/images/c003101',{recursive:true});
      writeFileSync('docs/images/c003101/tutor-trace.json',JSON.stringify({source:'Deterministic loopback fixture',recovery,pending:[first,before],
        final,attempts:done.attempts.filter(a=>a.nodeId==='human').map(a=>a.interaction),calls:done.calls,requests:f.requests.map(r=>r.body)},null,2)+'\n');
    }
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});

test('adaptive interview records corrections, continues and ends without inference',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'adaptive-interview-'));
  const server=createApp({directory});let base='';
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  try {
    await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const graph=await req<Workflow>('/examples/adaptive-interview');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const r=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    async function wait(iteration:number) {
      for(let i=0;i<300;i++) {
        const run=await req<Run>('/runs/'+r.id);
        const a=run.attempts.find(a=>a.status==='waiting_for_human' && a.iteration===iteration);
        if(a) return a.interaction!;
        if(run.status==='failed') throw Error(run.error);
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      throw Error('No pending interview');
    }
    async function choose(iteration:number,id:string,text='') {
      const i=await wait(iteration);
      await req('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+i.id,'POST',{action:'choose',id,values:text?{text}:{}});
    }
    await choose(1,'answer','Build a circuit');await choose(2,'correct','Build an interview');await choose(3,'clarify');
    await choose(4,'continue');await choose(5,'answer','A useful summary');await choose(6,'continue');
    let done:Run|undefined;
    for(let i=0;i<300;i++) {done=await req<Run>('/runs/'+r.id);if(done.status==='succeeded') break;await new Promise(resolve=>setTimeout(resolve,10));}
    assert.equal(done?.status,'succeeded');assert.equal(done?.calls,0);
    const state=done?.attempts.filter(a=>a.nodeId==='update').at(-1)?.outputs?.result?.value as Record<string,unknown>;
    assert.equal(state.answerOne,'Build an interview');assert.equal(state.answerTwo,'A useful summary');assert.equal(state.reason,'interview completed');
    if(process.env.CAPTURE_C003101) {
      mkdirSync('docs/images/c003101',{recursive:true});
      writeFileSync('docs/images/c003101/interview-trace.json',JSON.stringify({source:'Deterministic local execution',state,calls:done?.calls,
        interactions:done?.attempts.filter(a=>a.nodeId==='human').map(a=>a.interaction)},null,2)+'\n');
    }
  } finally {await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('tutor termination bypasses inference and a reduced call budget stops further work',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'adaptive-budget-'));
  const initial=JSON.stringify({task:exercise,expected:5,topic:'Linear equations',language:'English',difficulty:'standard'});
  const f=await fixture('json',[initial,initial]);
  const server=createApp({directory});let base='';
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function wait(id:string,status:string) {
    for(let i=0;i<400;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(['failed','limited','cancelled'].includes(r.status)) throw Error(r.error ?? r.status);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Timed out');
  }
  try {
    await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const p=await req<Provider>('/providers','POST',{alias:'budget-fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<Workflow>('/examples/brain-gym-v3');graph.budget!.maxModelCalls=1;
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    async function start() {
      const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
      return req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    }
    async function act(run:Run,id:string) {
      const waiting=await wait(run.id,'waiting_for_human');
      const i=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
      return req('/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+i.id,'POST',{action:'choose',id,values:{}});
    }
    const first=await start();await act(first,'end');
    const ended=await wait(first.id,'succeeded');
    const state=ended.attempts.filter(a=>a.nodeId==='update').at(-1)!.outputs!.result!.value as Record<string,unknown>;
    assert.equal(state.reason,'operator ended session');assert.equal(state.answers,0);assert.equal(ended.calls,1);
    const second=await start();await act(second,'hint');
    const limited=await wait(second.id,'limited');
    assert.equal(limited.termination,'budget_exhausted');assert.equal(limited.calls,1);assert.equal(f.requests.length,2);
    if(process.env.CAPTURE_C003101) writeFileSync('docs/images/c003101/budget-and-termination.json',JSON.stringify({
      source:'Deterministic loopback fixture',ended:{status:ended.status,calls:ended.calls,state},
      limited:{status:limited.status,calls:limited.calls,termination:limited.termination}
    },null,2)+'\n');
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});

test('ambiguous free text preserves attempts and invalid classification fails without retry',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'adaptive-classify-'));
  const f=await fixture('json',[
    JSON.stringify({task:exercise,expected:5,topic:'Equations',language:'English',difficulty:'standard'}),
    JSON.stringify({action:'ambiguous',text:'Maybe'}),assessment('Please clarify what you want to do.'),
    '{"action":"invented","text":"5"}'
  ]);
  const server=createApp({directory});let base='';
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function wait(id:string,status:string,iteration?:number) {
    for(let i=0;i<400;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      if(r.status==='failed') throw Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Timed out');
  }
  try {
    await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const p=await req<Provider>('/providers','POST',{alias:'classify-fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<Workflow>('/examples/brain-gym-v3');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const run=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    async function message(iteration:number) {
      const waiting=await wait(run.id,'waiting_for_human',iteration);
      const i=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
      await req('/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+i.id,'POST',{action:'choose',id:'message',values:{text:'Maybe'}});
      return i;
    }
    await message(1);
    const second=await wait(run.id,'waiting_for_human',2);
    assert.equal(second.attempts.find(a=>a.status==='waiting_for_human')!.interaction!.request.specification!.state!.answers,0);
    await message(2);
    const failed=await wait(run.id,'failed');
    assert.match(failed.error ?? '',/Structured output validation/);
    assert.equal(f.requests.length,4);
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
