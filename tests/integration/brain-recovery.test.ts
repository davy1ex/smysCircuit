import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,WorkflowRecord,Provider} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('Brain Gym v2 restores the second interaction without repeating inference',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'brain-recovery-'));
  const f=await fixture('json',['Solve 3x + 5 = 20. Explain your reasoning.',
    '{"correct":false,"assessment":"incorrect","feedback":"Nine is incorrect.","hint":"Subtract 5 first."}',
    '{"correct":true,"assessment":"correct","feedback":"Correct.","hint":"Well done."}']);
  let server=createApp({directory}),base='';
  async function listen(){await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;}
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:string,iteration?:number) {
    for(let i=0;i<300;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Did not reach '+status);
  }
  try {
    await listen();
    const p=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<WorkflowRecord['definition']>('/examples/brain-gym-v2');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const r=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    const first=await wait(r.id,'waiting_for_human',1);
    const interaction=(run:Run)=>run.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    const act=(id:string)=>'/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+id;
    await req(act(interaction(first).id),'POST',{action:'submit',value:'9'});
    const second=await wait(r.id,'waiting_for_human',2);
    const pending=interaction(second);
    await server.app.close();server=createApp({directory});await listen();
    const restored=await wait(r.id,'waiting_for_human',2);
    assert.equal(interaction(restored).id,pending.id);assert.equal(f.requests.length,2);
    await req(act(pending.id),'POST',{action:'submit',value:'5. Subtract 5, then divide by 3.'});
    const done=await wait(r.id,'succeeded');
    assert.equal(done.loops?.['training-loop']?.reason,'condition');assert.equal(f.requests.length,3);
    if(process.env.CAPTURE_C00310) {
      mkdirSync('docs/images/c00310',{recursive:true});
      writeFileSync('docs/images/c00310/restart-evidence.json',JSON.stringify({
        source:'Local deterministic provider and SQLite server restart',
        before:{status:second.status,iteration:pending.iteration,calls:second.calls},
        restored:{status:restored.status,iteration:interaction(restored).iteration,sameInteraction:interaction(restored).id===pending.id,calls:restored.calls},
        completed:{status:done.status,calls:done.calls,reason:done.loops?.['training-loop']?.reason},
        requests:f.requests.map(r=>r.body)
      },null,2)+'\n');
    }
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
