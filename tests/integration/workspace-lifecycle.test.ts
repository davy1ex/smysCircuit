import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {WorkflowRecord,Run,RunPlan,RunScope,Provider,ChatMaterial} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('workspace lifecycle preserves shared graphs, branches, evidence and restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'workspace-lifecycle-'));
  const model=await fixture('stream',['A concrete opening shot.'],30,true);
  let instance=createApp({directory});
  async function call<T>(path:string,method='GET',body?:unknown,status=200):Promise<T> {
    const r=await instance.app.inject({url:'/api'+path,method,headers:{host:'localhost:0',origin:'http://localhost:0'},...(body===undefined?{}:{payload:body as object})});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<500;i++) {
      const r=await call<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timed out');
  }
  try {
    const p=await call<Provider>('/providers','POST',{alias:'fixture',endpoint:model.endpoint,model:'fixture',stream:true},201);
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const w=await call<WorkflowRecord>('/workflows','POST',{graph},201);
    await call('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const c=await call<WorkflowRecord>('/chats','POST',{workflowId:w.id,name:'YouTube script'},201);
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true};
    const plan=await call<RunPlan>('/workflows/'+c.id+'/plan','POST',{revision:c.revision,scope});
    const run=await call<Run>('/workflows/'+c.id+'/runs','POST',{mode:'configured',revision:c.revision,scope,approved:true,planHash:plan.hash,maxCalls:plan.calls},202);
    const waiting=await wait(run.id,'waiting_for_human');
    const deletion=await call<{active:boolean;token:string}>('/chats/'+c.id+'/deletion');
    assert.equal(deletion.active,true);
    await call('/chats/'+c.id,'DELETE',{token:deletion.token},409);
    const interaction=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await call('/workflows/'+c.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text:'Draft a quiet opening.',recipients:'["assistant"]'}});
    await wait(run.id,'succeeded');
    const material=await call<ChatMaterial>('/chats/'+c.id+'/material');
    const answer=material.state.events.at(-1)!;
    assert.equal(material.responses?.[answer.id]?.model,'fixture-revision');
    const branch=await call<WorkflowRecord>('/chats/'+c.id+'/create','POST',{mode:'branch',eventIds:[answer.id]},201);
    const copied=await call<ChatMaterial>('/chats/'+branch.id+'/material');
    assert.equal(copied.responses?.[copied.state.events.at(-1)!.id]?.model,'fixture-revision');
    const project=await call<{projects:{id:string}[]}>('/workspace/projects','POST',{name:'Video'});
    await call('/workspace/pipelines/'+w.id+'/project','PUT',{projectId:project.projects[0]!.id});
    await call('/chats/'+c.id,'PATCH',{name:'Opening',lifecycle:'archived'});
    await call('/workflows/'+c.id+'/plan','POST',{revision:c.revision,scope},409);
    await instance.engine.stop(true);await instance.app.close();
    instance=createApp({directory});
    const nav=await call<{conversations:{id:string;name:string;lifecycle:string;parentId:string|null}[];pipelines:{id:string;projectId:string|null}[]}>('/workspace/navigation');
    assert.equal(nav.conversations.find(x=>x.id===c.id)?.lifecycle,'archived');
    assert.equal(nav.conversations.find(x=>x.id===branch.id)?.parentId,c.id);
    assert.equal(nav.pipelines.find(x=>x.id===w.id)?.projectId,project.projects[0]!.id);
    await call('/chats/'+c.id,'PATCH',{lifecycle:'active'});
    const preview=await call<{items:{id:string}[];token:string}>('/chats/'+c.id+'/deletion');
    assert.equal(preview.items.length,2);
    await call('/chats/'+c.id,'PATCH',{name:'Renamed'});
    await call('/chats/'+c.id,'DELETE',{token:preview.token},409);
    const fresh=await call<{token:string}>('/chats/'+c.id+'/deletion');
    await call('/chats/'+c.id,'DELETE',{token:fresh.token});
    assert.equal((await call<WorkflowRecord>('/workflows/'+w.id)).id,w.id);
    await call('/chats/'+branch.id+'/material','GET',undefined,410);
    const stats=await call<{database:{bytes:number};events:{count:number;bytes:number}[];artifacts:{count:number;bytes:number}[]}>('/workspace/storage');
    assert.ok(stats.database.bytes>0);
    assert.ok(Array.isArray(stats.events) && Array.isArray(stats.artifacts));
  } finally {await instance.engine.stop();await instance.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});
