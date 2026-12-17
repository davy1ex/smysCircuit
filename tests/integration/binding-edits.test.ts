import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Provider,Run,RunPlan,WorkflowRecord,Workflow} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('binding edits during a human wait leave the active snapshot unchanged',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-binding-edits-'));
  const original=await fixture('json',['Original proposal','Original result']);
  const replacement=await fixture('json',['New proposal','New result']);
  const server=createApp({directory});
  try {
    await server.app.listen({host:'127.0.0.1',port:0});
    const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    async function request(path:string,method='GET',body?:unknown) {
      return fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
        ...(body===undefined?{}:{body:JSON.stringify(body)})});
    }
    async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
      const r=await request(path,method,body);
      assert.ok(r.ok,await r.clone().text());return await r.json() as T;
    }
    const p=await req<Provider>('/providers','POST',{alias:'original',endpoint:original.endpoint,model:'fixture',stream:false});
    const q=await req<Provider>('/providers','POST',{alias:'replacement',endpoint:replacement.endpoint,model:'fixture',stream:false});
    const graph=await req<Workflow>('/examples/human-interlock');
    const a=await req<WorkflowRecord>('/workflows','POST',{graph});
    const b=await req<WorkflowRecord>('/workflows','POST',{graph:{...graph,name:'Other circuit'}});
    await req('/workflows/'+a.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    async function start() {
      const plan=await req<RunPlan>('/workflows/'+a.id+'/plan','POST',{});
      return req<Run>('/workflows/'+a.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    }
    async function wait(id:string,status:string) {
      for(let n=0;n<400;n++) {
        const r=await req<Run>('/runs/'+id);
        if(r.status===status) return r;
        if(['failed','cancelled','limited'].includes(r.status)) throw Error(r.error ?? r.status);
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      throw Error('Timed out waiting for '+status);
    }
    const run=await start();
    const waiting=await wait(run.id,'waiting_for_human');
    assert.equal(original.requests.length,1);
    // Autosave sends the graph and its local bindings together.
    const edited=await req<WorkflowRecord>('/workflows/'+b.id,'PUT',{
      revision:b.revision,graph:{...b.definition,name:'Edited during wait'},providerBindings:{'demo-model':q.id}
    });
    assert.equal(edited.revision,b.revision+1);
    assert.deepEqual(await req('/workflows/'+b.id+'/provider-bindings'),{'demo-model':q.id});
    // The direct binding endpoint follows the same rule, even for the running workflow.
    await req('/workflows/'+a.id+'/provider-bindings/demo-model','PUT',{providerId:q.id});
    assert.equal((await request('/workflows/'+b.id,'PUT',{revision:b.revision,graph:b.definition})).status,409);
    assert.equal((await request('/providers/'+p.id,'PUT',{alias:'changed',endpoint:original.endpoint,model:'other',stream:false})).status,409);
    assert.equal((await req<{run:{id:string}}>('/execution/active')).run.id,run.id);
    const interaction=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await req('/workflows/'+a.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',{action:'approve'});
    await wait(run.id,'succeeded');
    assert.equal(original.requests.length,2);assert.equal(replacement.requests.length,0);
    const next=await start();
    const nextWait=await wait(next.id,'waiting_for_human');
    const nextInteraction=nextWait.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await req('/workflows/'+a.id+'/runs/'+next.id+'/interactions/'+nextInteraction.id,'POST',{action:'approve'});
    await wait(next.id,'succeeded');
    assert.equal(original.requests.length,2);assert.equal(replacement.requests.length,2);
  } finally {await server.engine.stop();await server.app.close();await original.close();await replacement.close();rmSync(directory,{recursive:true,force:true});}
});
