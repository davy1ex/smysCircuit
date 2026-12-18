import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {HumanProfile,Provider,Run,RunPlan,Workflow,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('conversation requests preserve explicit history, knowledge and delivery across restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'conversation-acceptance-'));
  const f=await fixture('stream',Array.from({length:50},(_,i)=>'FIXTURE_RESPONSE_'+i),150);
  let server=createApp({directory}),base='';
  async function listen() {
    await server.app.listen({host:'127.0.0.1',port:0});
    base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  }
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:string,iteration?:number) {
    for(let i=0;i<800;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      if(r.status==='failed') throw new Error(JSON.stringify(r.attempts.find(a=>a.error)));
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timed out waiting for '+status);
  }
  async function create(file:string,providerId:string,modify?:(g:Workflow)=>void) {
    const graph=JSON.parse(readFileSync('examples/workflows/'+file+'.json','utf8')) as Workflow;
    modify?.(graph);
    let w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId});
    w=await req('/workflows/'+w.id);
    return w;
  }
  async function begin(w:WorkflowRecord) {
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    return req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'local'});
  }
  function pending(r:Run) {return r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;}
  async function send(w:WorkflowRecord,r:Run,text:string,recipients:string[]) {
    await req('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+pending(r).id,'POST',
      {action:'choose',id:'send',values:{text,recipients:JSON.stringify(recipients)}});
  }
  async function end(w:WorkflowRecord,r:Run) {
    await req('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+pending(r).id,'POST',{action:'choose',id:'end',values:{}});
    return wait(r.id,'succeeded');
  }
  try {
    await listen();
    const p=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:true});
    const chat=await create('21-chat-reconstructed',p.id);
    let r=await begin(chat);
    r=await wait(r.id,'waiting_for_human',1);
    await send(chat,r,'CHAT_FIRST_SENTINEL',['assistant']);
    r=await wait(r.id,'waiting_for_human',2);
    const interaction=pending(r).id;
    await server.app.close();server=createApp({directory});await listen();
    r=await wait(r.id,'waiting_for_human',2);
    assert.equal(pending(r).id,interaction);assert.equal(f.requests.length,1);
    await send(chat,r,'CHAT_SECOND_SENTINEL',['assistant']);
    r=await wait(r.id,'waiting_for_human',3);
    assert.deepEqual(r.attempts.filter(a=>a.contextUsage).at(-1)?.contextUsage?.historyComparison,{visible:3,sent:3});
    const second=JSON.stringify(f.requests[1]!.body);
    assert.match(second,/CHAT_FIRST_SENTINEL/);assert.match(second,/FIXTURE_RESPONSE_0/);assert.match(second,/CHAT_SECOND_SENTINEL/);
    await end(chat,r);
    const changed=structuredClone(chat.definition);
    changed.edges.find(e=>e.source==='project-assistant' && e.sourcePort==='memory' && e.target==='model-assistant')!.enabled=false;
    const disconnected=await req<WorkflowRecord>('/workflows/'+chat.id,'PUT',{revision:chat.revision,graph:changed});
    r=await begin(disconnected);r=await wait(r.id,'waiting_for_human',1);
    await send(disconnected,r,'DISCONNECTED_FIRST',['assistant']);r=await wait(r.id,'waiting_for_human',2);
    await send(disconnected,r,'DISCONNECTED_SECOND',['assistant']);r=await wait(r.id,'waiting_for_human',3);
    assert.deepEqual(r.attempts.filter(a=>a.contextUsage).at(-1)?.contextUsage?.historyComparison,{visible:3,sent:1});
    const without=JSON.stringify(f.requests.at(-1)!.body);
    assert.match(without,/DISCONNECTED_SECOND/);assert.doesNotMatch(without,/DISCONNECTED_FIRST|FIXTURE_RESPONSE_2/);
    await end(disconnected,r);

    const profile=await req<HumanProfile>('/knowledge/profiles','POST',{name:'Fictional conversation profile'});
    const section=profile.sections[0]!;
    await req('/knowledge/profiles/'+profile.id,'PUT',{revision:profile.revision,profile:{name:profile.name,
      sections:profile.sections.map(s=>s.id===section.id?{...s,content:'PRIVATE_KNOWLEDGE_SENTINEL'}:s)}});
    const multi=await create('22-multichat',p.id,g=>{
      g.nodes.push({id:'personal',type:'core.human-profile',version:'1.0.0',label:'Private source',position:{x:0,y:0},
        config:{profileId:profile.id,sectionId:section.id,allowPrivate:true}});
      g.edges.push({id:'personal-edge',source:'personal',sourcePort:'context',target:'model-engineer',targetPort:'context',enabled:true,order:0});
    });
    const before=f.requests.length;
    r=await begin(multi);r=await wait(r.id,'waiting_for_human',1);
    await send(multi,r,'ALL_PARTICIPANTS_SENTINEL',['engineer','critic','inventor']);
    r=await wait(r.id,'waiting_for_human',2);
    const requests=f.requests.slice(before).map(q=>JSON.stringify(q.body));
    assert.equal(requests.length,3);
    const measured=r.attempts.filter(a=>a.contextUsage);
    assert.ok(measured.length>=3);
    assert.doesNotMatch(JSON.stringify(measured.map(a=>a.contextUsage)),/PRIVATE_KNOWLEDGE_SENTINEL|ALL_PARTICIPANTS_SENTINEL/);
    const engineer=measured.find(a=>a.nodeId==='model-engineer')!;
    const critic=measured.find(a=>a.nodeId==='model-critic')!;
    assert.ok(engineer.contextUsage!.categories.knowledge>0);
    assert.equal(critic.contextUsage!.categories.knowledge,0);
    assert.deepEqual(engineer.contextUsage!.historyComparison,{visible:1,sent:1});
    assert.deepEqual(critic.contextUsage!.historyComparison,{visible:1,sent:1});
    assert.match(requests[0]!,/PRIVATE_KNOWLEDGE_SENTINEL/);
    assert.doesNotMatch(requests[1]!,/PRIVATE_KNOWLEDGE_SENTINEL|FIXTURE_RESPONSE_6/);
    assert.doesNotMatch(requests[2]!,/PRIVATE_KNOWLEDGE_SENTINEL|FIXTURE_RESPONSE_6|FIXTURE_RESPONSE_7/);
    const next=f.requests.length;
    await send(multi,r,'ONLY_CRITIC_SENTINEL',['critic']);r=await wait(r.id,'waiting_for_human',3);
    assert.equal(f.requests.length,next+1);
    assert.match(JSON.stringify(f.requests[next]!.body),/ONLY_CRITIC_SENTINEL/);
    assert.doesNotMatch(JSON.stringify(f.requests[next]!.body),/PRIVATE_KNOWLEDGE_SENTINEL/);
    if(process.env.CAPTURE_C0051_KNOWLEDGE) writeFileSync('docs/images/c0051/fixture-knowledge-requests.json',JSON.stringify({
      source:'Actual loopback fixture requests using a fictional private sentinel.',
      initial:requests.map(s=>JSON.parse(s) as unknown),selected:f.requests[next]!.body
    },null,2)+'\n');
    await end(multi,r);

    const conference=await create('23-intellectual-conference',p.id);
    const start=f.requests.length;
    r=await begin(conference);r=await wait(r.id,'waiting_for_human');
    await req('/workflows/'+conference.id+'/runs/'+r.id+'/interactions/'+pending(r).id,'POST',{action:'submit',value:'SHARED_TOPIC_SENTINEL'});
    r=await wait(r.id,'succeeded');
    const shared=f.requests.slice(start).map(q=>JSON.stringify(q.body));
    assert.equal(shared.length,9);assert.match(shared[0]!,/SHARED_TOPIC_SENTINEL/);
    const responseIndex=start;
    assert.match(shared[1]!,new RegExp('FIXTURE_RESPONSE_'+responseIndex));
    assert.match(shared[2]!,new RegExp('FIXTURE_RESPONSE_'+(responseIndex+1)));
    assert.match(shared[3]!,new RegExp('FIXTURE_RESPONSE_'+(responseIndex+2)));
    assert.equal(r.loops?.['conversation-loop']?.reason,'condition');

    const autonomous=await create('24-useless-messenger',p.id);
    r=await begin(autonomous);r=await wait(r.id,'waiting_for_human');
    await req('/workflows/'+autonomous.id+'/runs/'+r.id+'/interactions/'+pending(r).id,'POST',{action:'submit',value:'AUTO_TOPIC'});
    r=await wait(r.id,'succeeded');assert.equal(r.calls,9);assert.equal(r.loops?.['conversation-loop']?.reason,'condition');

    r=await begin(chat);r=await wait(r.id,'waiting_for_human',1);
    const callCount=f.requests.length;
    await send(chat,r,'CANCEL_SENTINEL',['assistant']);
    for(let i=0;i<200 && f.requests.length===callCount;i++) await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(f.requests.length,callCount+1);
    await req('/runs/'+r.id+'/cancel','POST',{});
    r=await wait(r.id,'cancelled');
    assert.ok(!r.attempts.some(a=>a.nodeId==='append-assistant' && a.status==='succeeded'));
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
