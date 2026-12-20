import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {ChatMaterial,LocalTextFile,Provider,Run,RunPlan,RunScope,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('branch, selective transfer, summary and reviewed return persist and constrain actual requests',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'chat-branch-'));
  const provider=await fixture('json',['ANSWER_ONE','ANSWER_TWO','BRANCH_ANSWER','TRANSFER_ANSWER','SUMMARY_ANSWER','RETURN_ANSWER'],0);
  let app=createApp({directory}),base='';
  async function listen() {
    await app.app.listen({host:'127.0.0.1',port:0});
    base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;
  }
  async function request<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<1000;i++) {
      const r=await request<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timed out '+status);
  }
  async function send(w:WorkflowRecord,text:string,source?:string,extra:Partial<RunScope>={}) {
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,...(source?{continueConversationFrom:source}:{}),...extra};
    const plan=await request<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
    assert.equal(plan.calls,1);
    let r=await request<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,approved:true,planHash:plan.hash,maxCalls:1});
    r=await wait(r.id,'waiting_for_human');
    const interaction=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await request('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text,recipients:'["assistant"]'}});
    return await wait(r.id,'succeeded');
  }
  const material=(id:string,run?:string)=>request<ChatMaterial>('/chats/'+id+'/material'+(run?'?runId='+run:''));
  try {
    await listen();
    const p=await request<Provider>('/providers','POST',{alias:'fixture',endpoint:provider.endpoint,model:'fixture',stream:false});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    let w=await request<WorkflowRecord>('/workflows','POST',{graph});
    await request('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await request<WorkflowRecord>('/workflows/'+w.id);
    const first=await send(w,'FIRST_QUESTION');
    const second=await send(w,'LATER_SECRET',first.id);
    const original=await material(w.id,second.id);
    const point=original.state.events[1]!;
    const branch=await request<WorkflowRecord>('/chats/'+w.id+'/create','POST',
      {sourceRunId:second.id,mode:'branch',eventIds:[point.id]});
    const sibling=await request<WorkflowRecord>('/chats/'+w.id+'/create','POST',
      {sourceRunId:second.id,mode:'branch',eventIds:[point.id]});
    assert.match(branch.definition.name,/^Branch(?: \(\d+\))?$/);
    assert.notEqual(sibling.definition.name,branch.definition.name);
    const branchSeed=await material(branch.id);
    assert.deepEqual(branchSeed.state.events.map(e=>e.content),['FIRST_QUESTION','ANSWER_ONE']);
    assert.equal(branchSeed.parent?.eventId,point.id);
    const branchRun=await send(branch,'BRANCH_QUESTION');
    const branchBody=JSON.stringify(provider.requests[2]!.body);
    assert.ok(branchBody.includes('FIRST_QUESTION') && branchBody.includes('ANSWER_ONE') && branchBody.includes('BRANCH_QUESTION'));
    assert.ok(!branchBody.includes('LATER_SECRET') && !branchBody.includes('ANSWER_TWO'));
    assert.deepEqual((await material(w.id,second.id)).state,original.state);
    const selected=[original.state.events[0]!,original.state.events[3]!];
    const transfer=await request<WorkflowRecord>('/chats/'+w.id+'/create','POST',{
      sourceRunId:second.id,mode:'transfer',eventIds:selected.map(e=>e.id),edits:{[selected[0]!.id]:'REVIEWED_FIRST'}
    });
    const transferRun=await send(transfer,'TRANSFER_QUESTION');
    const transferBody=JSON.stringify(provider.requests[3]!.body);
    assert.ok(transferBody.includes('REVIEWED_FIRST') && transferBody.includes('ANSWER_TWO'));
    assert.ok(!transferBody.includes('FIRST_QUESTION') && !transferBody.includes('LATER_SECRET') && !transferBody.includes('ANSWER_ONE'));
    const summary=await request<WorkflowRecord>('/chats/'+w.id+'/create','POST',{
      sourceRunId:second.id,mode:'transfer',eventIds:selected.map(e=>e.id),summary:'# Approved\n\nSUMMARY_ONLY',includeOriginals:false
    });
    await send(summary,'SUMMARY_QUESTION');
    const summaryBody=JSON.stringify(provider.requests[4]!.body);
    assert.ok(summaryBody.includes('SUMMARY_ONLY'));
    for(const text of ['FIRST_QUESTION','LATER_SECRET','ANSWER_ONE','ANSWER_TWO']) assert.ok(!summaryBody.includes(text));
    const result=await material(branch.id,branchRun.id);
    const resultEvent=result.state.events.at(-1)!;
    await request('/chats/'+branch.id+'/return','POST',{sourceRunId:branchRun.id,eventId:resultEvent.id,text:'REVIEWED_BRANCH_RESULT'});
    const pending=await material(w.id,second.id);
    assert.equal(pending.state.events.at(-1)?.content,'REVIEWED_BRANCH_RESULT');
    assert.equal(pending.pendingIds.length,1);
    await app.engine.stop();await app.app.close();
    app=createApp({directory});await listen();
    assert.equal((await material(branch.id,branchRun.id)).parent?.chatId,w.id);
    assert.equal((await material(transfer.id,transferRun.id)).origins.length,2);
    assert.equal((await material(w.id,second.id)).pendingIds.length,1);
    const continued=await send(w,'CONTINUE_MAIN',second.id);
    const returned=JSON.stringify(provider.requests[5]!.body);
    assert.ok(returned.includes('REVIEWED_BRANCH_RESULT') && returned.includes('CONTINUE_MAIN'));
    assert.ok(!returned.includes('BRANCH_QUESTION') && !returned.includes('BRANCH_ANSWER'));
    const afterReturn=await material(w.id,continued.id);
    assert.ok(afterReturn.origins.some(o=>o.sources.some(s=>s.chatId===branch.id)));
    assert.equal(afterReturn.pendingIds.length,0);
    const file=await request<LocalTextFile>('/knowledge/files','POST',{name:'Private.md',content:'PRIVATE_KNOWLEDGE',sensitivity:'private'});
    const privateRun=await send(w,'PRIVATE_QUESTION',continued.id,{chatKnowledge:[{kind:'file',fileId:file.id,allowPrivate:true}]});
    const privateMaterial=await material(w.id,privateRun.id);
    assert.equal(privateMaterial.privateState,true);
    const privateBranch=await request<WorkflowRecord>('/chats/'+w.id+'/create','POST',{
      sourceRunId:privateRun.id,mode:'branch',eventIds:[privateMaterial.state.events.at(-1)!.id]
    });
    const portable=JSON.stringify(privateBranch.definition);
    assert.ok(!portable.includes('PRIVATE_QUESTION') && !portable.includes('PRIVATE_KNOWLEDGE'));
    const remote=await request<Provider>('/providers','POST',{alias:'remote',endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true});
    await request('/workflows/'+privateBranch.id+'/provider-bindings/demo-model','PUT',{providerId:remote.id});
    const rebound=await request<WorkflowRecord>('/workflows/'+privateBranch.id);
    const privateScope:RunScope={mode:'workflow',usePins:false,chatTurn:true};
    const privatePlan=await request<RunPlan>('/workflows/'+rebound.id+'/plan','POST',{revision:rebound.revision,scope:privateScope});
    assert.equal(privatePlan.requiresPrivateTransfer,true);
    const denied=await fetch(base+'/api/workflows/'+rebound.id+'/runs',{method:'POST',
      headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({mode:'configured',revision:rebound.revision,
        scope:privateScope,approved:true,planHash:privatePlan.hash,maxCalls:1})});
    assert.equal(denied.status,403);
    assert.equal(provider.requests.length,7);
    const collected=await request<WorkflowRecord>('/chats/'+w.id+'/collect','POST',{
      sources:[{chatId:w.id,runId:second.id,eventId:point.id,text:'Edited opening'},
        {chatId:w.id,runId:privateRun.id,eventId:privateMaterial.state.events.at(-1)!.id}],
      summary:'# Reviewed brief\n\nOnly this summary.',providerId:remote.id
    });
    const collectedMaterial=await material(collected.id);
    assert.equal(collectedMaterial.privateState,true);
    assert.deepEqual(collectedMaterial.state.events.map(e=>e.content),['# Reviewed brief\n\nOnly this summary.']);
    assert.equal(collectedMaterial.origins[0]?.sources.length,2);
    const collectedPlan=await request<RunPlan>('/workflows/'+collected.id+'/plan','POST',{revision:collected.revision,scope:privateScope});
    assert.equal(collectedPlan.requiresPrivateTransfer,true);
    for(const sources of [
      [{chatId:w.id,runId:branchRun.id,eventId:point.id}],
      [{chatId:w.id,runId:second.id,eventId:point.id},{chatId:w.id,runId:second.id,eventId:point.id}],
      [{chatId:w.id,runId:second.id,eventId:'missing'}]
    ]) {
      const invalid=await fetch(base+'/api/chats/'+w.id+'/collect',{method:'POST',
        headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({sources})});
      assert.equal(invalid.status,422);
    }
    assert.equal(provider.requests.length,7);
    if(process.env.CAPTURE_CW2_TRACE) {
      const {mkdirSync,writeFileSync}=await import('node:fs');
      mkdirSync('.data/cw2',{recursive:true});
      writeFileSync('.data/cw2/fixture-requests.json',JSON.stringify(provider.requests.map(r=>r.body),null,2));
    }
  } finally {await app.engine.stop();await app.app.close();await provider.close();rmSync(directory,{recursive:true,force:true});}
});
