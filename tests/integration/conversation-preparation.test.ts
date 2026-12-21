import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Provider,Run,RunPlan,RunScope,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {SqliteRunRepository} from '../../apps/server/src/modules/execution/infrastructure/sqlite.ts';

test('conversation preparation binds plans to local providers without changing the saved graph',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'conversation-preparation-'));
  const instance=createApp({directory});
  async function request<T>(method:'GET'|'POST'|'PUT',path:string,body?:unknown,status=200):Promise<T> {
    const response=await instance.app.inject({method,url:'/api'+path,headers:{host:'localhost:0',origin:'http://localhost:0'},
      ...(body===undefined?{}:{payload:body as object})});
    assert.equal(response.statusCode,status,response.body);
    return response.json() as T;
  }
  try {
    const providers=await Promise.all(['first','second'].map(alias=>request<Provider>('POST','/providers',
      {alias,endpoint:'http://127.0.0.1:12345/v1',model:alias,stream:false},201)));
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const workflow=await request<WorkflowRecord>('POST','/workflows',{graph},201);
    await request('PUT','/workflows/'+workflow.id+'/provider-bindings/demo-model',{providerId:providers[0]!.id});
    const saved=await request<WorkflowRecord>('GET','/workflows/'+workflow.id);
    const chat=await request<WorkflowRecord>('POST','/chats',{workflowId:workflow.id,name:'Local'},201);
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true};
    const plan=()=>request<RunPlan>('POST','/workflows/'+chat.id+'/plan',{revision:chat.revision,scope});
    const original=await plan();
    assert.deepEqual(await plan(),original);
    assert.deepEqual(original.destinations.map(p=>p.id),[providers[0]!.id]);
    await request('PUT','/workflows/'+chat.id+'/provider-bindings/demo-model',{providerId:providers[1]!.id});
    const start=(p:RunPlan,status:number)=>request<Run>('POST','/workflows/'+chat.id+'/runs',
      {mode:'configured',revision:chat.revision,scope,approved:true,planHash:p.hash,maxCalls:p.calls},status);
    await start(original,409);
    const updated=await plan();
    assert.notEqual(updated.hash,original.hash);
    assert.deepEqual(updated.destinations.map(p=>p.id),[providers[1]!.id]);
    const run=await start(updated,202);
    for(let i=0;i<500 && instance.engine.get(run.id).status!=='waiting_for_human';i++)
      await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(instance.engine.get(run.id).status,'waiting_for_human');
    const snapshot=new SqliteRunRepository(instance.store).snapshot(run.id) as {
      workflow:WorkflowRecord;bindings:Record<string,Provider>;plan:RunPlan};
    assert.equal(snapshot.bindings['demo-model']?.id,providers[1]!.id);
    assert.deepEqual(snapshot.plan,updated);
    assert.deepEqual((await request<WorkflowRecord>('GET','/workflows/'+workflow.id)).definition,saved.definition);
  } finally {await instance.engine.stop();await instance.app.close();rmSync(directory,{recursive:true,force:true});}
});
