import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Provider,Run,RunPlan,RunScope,WorkflowRecord,Workflow,LocalTextFile} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture,fixtureUsage} from '../fixtures/provider.ts';

test('ordinary chat turns continue beyond ten iterations with explicit context and bounded calls',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'chat-turns-')), app=createApp({directory});
  const provider=await fixture('json',Array.from({length:12},(_,i)=>'ANSWER_'+i),0,false,fixtureUsage);
  await app.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;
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
    throw new Error('Timed out waiting for '+status);
  }
  try {
    const p=await request<Provider>('/providers','POST',{alias:'turns',endpoint:provider.endpoint,model:'fixture',stream:false});
    const file=await request<LocalTextFile>('/knowledge/files','POST',{name:'Notes.md',content:'KNOWLEDGE_FACT',sensitivity:'normal'});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8')) as Workflow;
    let w=await request<WorkflowRecord>('/workflows','POST',{graph});
    await request('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await request<WorkflowRecord>('/workflows/'+w.id);
    const ordinary=await request<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope:{mode:'workflow',usePins:false}});
    assert.equal(ordinary.calls,10);
    let previous:Run|undefined,excludedId='';
    for(let i=0;i<12;i++) {
      const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,...(previous?{continueConversationFrom:previous.id}:{}),
        ...(excludedId?{excludedConversationEvents:i<3?[excludedId]:[],chatKnowledge:[{kind:'file',fileId:file.id,allowPrivate:false}]}:{})};
      const plan=await request<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
      assert.equal(plan.calls,1);
      let run=await request<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,approved:true,planHash:plan.hash,maxCalls:plan.calls});
      run=await wait(run.id,'waiting_for_human');
      const interaction=run.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
      await request('/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',
        {action:'choose',id:'send',values:{text:'QUESTION_'+i,recipients:'["assistant"]'}});
      previous=await wait(run.id,'succeeded');
      assert.equal(previous.calls,1);
      assert.equal(previous.loops?.['conversation-loop']?.reason,'chat_turn');
      if(i===0) {
        const state=previous.attempts.find(a=>a.nodeId==='viewer')!.outputs!.state!.value as {events:{id:string;sender:string}[]};
        excludedId=state.events.find(e=>e.sender==='assistant')!.id;
      } else {
        const body=JSON.stringify(provider.requests[i]!.body);
        assert.ok(body.includes('KNOWLEDGE_FACT'));
        assert.equal(body.includes('ANSWER_0'),i>=3);
      }
    }
    assert.equal(provider.requests.length,12);
  } finally {await app.engine.stop();await app.app.close();await provider.close();rmSync(directory,{recursive:true,force:true});}
});
