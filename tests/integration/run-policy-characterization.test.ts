import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Provider,RunPlan,RunScope,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('ordinary and conversation plans retain distinct loop bounds and reject foreign identity',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'policy-characterization-'));
  const app=createApp({directory});
  async function request<T>(method:'GET'|'POST'|'PUT',path:string,body?:unknown,status=200) {
    const response=await app.app.inject({method,url:'/api'+path,headers:{host:'localhost:0',origin:'http://localhost:0'},...(body===undefined?{}:{payload:body as object})});
    assert.equal(response.statusCode,status,response.body);
    return response.json() as T;
  }
  try {
    const p=await request<Provider>('POST','/providers',{alias:'local',endpoint:'http://127.0.0.1:12345/v1',model:'fixture',stream:false},201);
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const w=await request<WorkflowRecord>('POST','/workflows',{graph},201);
    await request('PUT','/workflows/'+w.id+'/provider-bindings/demo-model',{providerId:p.id});
    const saved=await request<WorkflowRecord>('GET','/workflows/'+w.id);
    const [a,b]=await Promise.all(['A','B'].map(name=>request<WorkflowRecord>('POST','/chats',{workflowId:w.id,name},201)));
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true};
    const plan=(id:string,s:RunScope,status=200)=>request<RunPlan>('POST','/workflows/'+id+'/plan',{revision:saved.revision,scope:s},status);
    assert.equal((await plan(w.id,{mode:'workflow',usePins:false})).calls,10);
    const first=await plan(a!.id,scope);
    assert.equal(first.calls,1);
    assert.deepEqual(await plan(a!.id,scope),first);
    await plan(a!.id,{...scope,conversationId:b!.id},422);
    await plan(w.id,{mode:'workflow',conversationId:a!.id},422);
    await request('POST','/workflows/'+a!.id+'/plan',{scope:{...scope,policy:{admission:{kind:'keyed',key:'other'}}}},422);
    await request('POST','/workflows/'+a!.id+'/plan',{scope:{...scope,maxIterations:100}},422);
  } finally {await app.engine.stop();await app.app.close();rmSync(directory,{recursive:true,force:true});}
});
