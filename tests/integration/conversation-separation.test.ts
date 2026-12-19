import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {ChatMaterial,Provider,Run,RunPlan,RunScope,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('one graph supports isolated concurrent conversations, branches and revision adoption across restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'separate-chats-'));
  const model=await fixture('stream',['A_REPLY','B_REPLY','BRANCH_REPLY'],150);
  let instance=createApp({directory});
  async function request<T>(path:string,method:'GET'|'POST'|'PUT'='GET',body?:unknown):Promise<T> {
    const response=await instance.app.inject({url:'/api'+path,method,headers:{host:'localhost:0',origin:'http://localhost:0'},
      ...(body===undefined?{}:{payload:body as object})});
    assert.ok(response.statusCode<300,response.body);return response.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<500;i++) {
      const r=await request<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(['failed','cancelled','interrupted'].includes(r.status)) throw new Error(r.error ?? r.status);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timeout '+status);
  }
  async function begin(chat:WorkflowRecord,extra:Partial<RunScope>={}) {
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,...extra};
    const plan=await request<RunPlan>('/workflows/'+chat.id+'/plan','POST',{revision:chat.revision,scope});
    return request<Run>('/workflows/'+chat.id+'/runs','POST',{mode:'configured',revision:chat.revision,scope,
      approved:true,planHash:plan.hash,maxCalls:plan.calls});
  }
  async function send(chat:WorkflowRecord,run:Run,text:string) {
    const waiting=await wait(run.id,'waiting_for_human');
    const interaction=waiting.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await request('/workflows/'+chat.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text,recipients:'["assistant"]'}});
  }
  try {
    const p=await request<Provider>('/providers','POST',{alias:'local',endpoint:model.endpoint,model:'fixture',stream:true});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    let w=await request<WorkflowRecord>('/workflows','POST',{graph});
    await request('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await request<WorkflowRecord>('/workflows/'+w.id);
    const chats=await Promise.all(['One','Two','Three'].map(name=>request<WorkflowRecord>('/chats','POST',{workflowId:w.id,name})));
    const [one,two,three]=chats as [WorkflowRecord,WorkflowRecord,WorkflowRecord];
    assert.equal(new Set(chats.map(c=>c.id)).size,3);
    const [a,b]=await Promise.all([begin(one),begin(two)]);
    assert.equal(a.workflowId,w.id);assert.equal(b.workflowId,w.id);
    assert.notEqual(a.conversationId,b.conversationId);
    await Promise.all([wait(a.id,'waiting_for_human'),wait(b.id,'waiting_for_human')]);
    await instance.engine.stop(true);await instance.app.close();
    instance=createApp({directory});
    await send(one,a,'ONLY_ONE');await send(two,b,'ONLY_TWO');
    assert.equal(instance.engine.busy,true);
    const [doneA,doneB]=await Promise.all([wait(a.id,'succeeded'),wait(b.id,'succeeded')]);
    assert.equal(model.requests.length,2);
    const bodies=model.requests.map(r=>JSON.stringify(r.body));
    assert.ok(bodies.some(s=>s.includes('ONLY_ONE') && !s.includes('ONLY_TWO')));
    assert.ok(bodies.some(s=>s.includes('ONLY_TWO') && !s.includes('ONLY_ONE')));
    const material=await request<ChatMaterial>('/chats/'+one.id+'/material');
    const point=material.state.events[0]!.id;
    const graphCount=(await request<WorkflowRecord[]>('/workflows')).length;
    const branches=await Promise.all([1,2].map(()=>request<WorkflowRecord>('/chats/'+one.id+'/create','POST',
      {mode:'branch',sourceRunId:doneA.id,eventIds:[point]})));
    assert.equal((await request<WorkflowRecord[]>('/workflows')).length,graphCount);
    const branch=branches[0]!;
    const branchRun=await begin(branch);await send(branch,branchRun,'BRANCH_ONLY');await wait(branchRun.id,'succeeded');
    assert.ok(!JSON.stringify(model.requests.at(-1)!.body).includes('ONLY_TWO'));
    const updated=structuredClone(w.definition);
    updated.nodes.find(n=>n.id==='model-assistant')!.config.systemPrompt='VERSION_TWO_MARKER';
    const newer=await request<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph:updated});
    const old=await request<WorkflowRecord>('/chats/'+two.id+'/workspace');
    assert.equal(old.revision,w.revision);
    const follow=await begin(two,{continueConversationFrom:doneB.id});await send(two,follow,'FOLLOW_TWO');await wait(follow.id,'succeeded');
    assert.ok(!JSON.stringify(model.requests.at(-1)!.body).includes('VERSION_TWO_MARKER'));
    const adopted=await request<WorkflowRecord>('/chats/'+two.id+'/adopt','POST',{revision:newer.revision});
    assert.equal(adopted.revision,newer.revision);
    const next=await begin(adopted,{continueConversationFrom:follow.id});await send(adopted,next,'AFTER_ADOPT');await wait(next.id,'succeeded');
    assert.ok(JSON.stringify(model.requests.at(-1)!.body).includes('VERSION_TWO_MARKER'));
    const fresh=await begin(three);await wait(fresh.id,'waiting_for_human');
    await request('/runs/'+fresh.id+'/cancel','POST',{});
    const edited=await begin(one,{continueConversationFrom:doneA.id,editConversationEvent:point});
    await send(one,edited,'EDITED_ONE');await wait(edited.id,'succeeded');
    const editBody=JSON.stringify(model.requests.at(-1)!.body);
    assert.ok(editBody.includes('EDITED_ONE') && !editBody.includes('ONLY_ONE'));
    model.setMode('slow');
    const stopped=await begin(one,{continueConversationFrom:edited.id});await send(one,stopped,'STOP_ME');
    for(let i=0;i<100 && model.requests.length<7;i++) await new Promise(resolve=>setTimeout(resolve,10));
    await request('/runs/'+stopped.id+'/cancel','POST',{});
    for(let i=0;i<500;i++) {const r=await request<Run>('/runs/'+stopped.id);if(r.status==='cancelled') break;await new Promise(resolve=>setTimeout(resolve,10));}
    model.setMode('stream');
    const retry=await begin(one,{continueConversationFrom:stopped.id,retryConversation:true});
    await send(one,retry,'RETRIED');await wait(retry.id,'succeeded');
    assert.ok(!JSON.stringify(model.requests.at(-1)!.body).includes('ONLY_TWO'));
  } finally {await instance.engine.stop();await instance.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});
