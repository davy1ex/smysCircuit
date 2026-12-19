import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import type {WorkflowRecord,Run,RunPlan,Provider,ChatMaterial} from '@circuits/contracts';
import type {MarkdownArtifact} from '../../apps/server/src/modules/markdown-artifacts/library.ts';

test('Markdown versions, pinned chat context, branches and graph reads survive restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-markdown-'));
  const f=await fixture('json',['Outline drafted','Suggested revision','Still pinned','Updated context','Detached reply'],0);
  let app=createApp({directory}),base='';
  async function listen(){await app.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;}
  async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,...(body===undefined?{}:{'content-type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function wait(id:string,status:Run['status']){
    for(let i=0;i<1000;i++){const r=await request<Run>('/runs/'+id);if(r.status===status)return r;if(r.status==='failed')throw Error(r.error);await new Promise(r=>setTimeout(r,10));}
    throw Error('Timeout '+status);
  }
  try {
    await listen();
    const p=await request<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const w=await request<WorkflowRecord>('/workflows','POST',{graph});
    await request('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    async function send(id:string,text:string,extra:Record<string,unknown>={},source?:string){
      const workspace=await request<WorkflowRecord>('/chats/'+id+'/workspace');
      const scope={mode:'workflow',usePins:false,chatTurn:true,...(source?{continueConversationFrom:source}:{}),...extra};
      const plan=await request<RunPlan>('/workflows/'+id+'/plan','POST',{revision:workspace.revision,scope});
      let r=await request<Run>('/workflows/'+id+'/runs','POST',{mode:'configured',revision:workspace.revision,scope,approved:true,planHash:plan.hash,maxCalls:1});
      r=await wait(r.id,'waiting_for_human');
      const i=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
      await request('/workflows/'+id+'/runs/'+r.id+'/interactions/'+i.id,'POST',{action:'choose',id:'send',values:{text,recipients:'["assistant"]'}});
      return await wait(r.id,'succeeded');
    }
    const first=await send(w.id,'Draft an outline');
    const material=await request<ChatMaterial>('/chats/'+w.id+'/material?runId='+first.id);
    const doc=await request<MarkdownArtifact>('/markdown-artifacts','POST',{name:'Outline',content:'# Outline\n\nOpening one',origin:{chatId:w.id,runId:first.id,eventId:material.state.events.at(-1)!.id}});
    const other=await request<WorkflowRecord>('/chats','POST',{workflowId:w.id,name:'Independent'});
    await request('/chats/'+other.id+'/markdown/'+doc.id,'PUT',{revision:1});
    const knowledge=[{kind:'artifact',artifactId:doc.id,revision:1,allowPrivate:true}];
    const second=await send(other.id,'Improve opening',{chatKnowledge:knowledge});
    assert.match(JSON.stringify(f.requests[1]!.body),/Opening one/);
    const next=await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id,'PUT',{name:'Outline',content:'# Outline\n\nOpening two',expectedRevision:1});
    const conflict=await fetch(base+'/api/markdown-artifacts/'+doc.id,{method:'PUT',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({name:'Outline',content:'stale',expectedRevision:1})});
    assert.equal(conflict.status,409);
    await send(other.id,'Continue pinned',{chatKnowledge:knowledge},second.id);
    assert.match(JSON.stringify(f.requests[2]!.body),/Opening one/);
    assert.doesNotMatch(JSON.stringify(f.requests[2]!.body),/Opening two/);
    await request('/chats/'+other.id+'/markdown/'+doc.id,'PUT',{revision:2});
    const updated=await send(other.id,'Use updated',{chatKnowledge:[{...knowledge[0],revision:2}]},second.id);
    assert.match(JSON.stringify(f.requests[3]!.body),/Opening two/);
    const workspace=await request<WorkflowRecord>('/chats/'+other.id+'/workspace');
    const pendingScope={mode:'workflow',usePins:false,chatTurn:true,chatKnowledge:[{...knowledge[0],revision:2}]};
    const pendingPlan=await request<RunPlan>('/workflows/'+other.id+'/plan','POST',{revision:workspace.revision,scope:pendingScope});
    await request('/chats/'+other.id+'/markdown/'+doc.id,'DELETE');
    const staleRun=await fetch(base+'/api/workflows/'+other.id+'/runs',{method:'POST',
      headers:{origin:base,'content-type':'application/json'},
      body:JSON.stringify({mode:'configured',revision:workspace.revision,scope:pendingScope,approved:true,planHash:pendingPlan.hash,maxCalls:1})});
    assert.equal(staleRun.status,409);
    assert.equal(f.requests.length,4);
    const stale=await fetch(base+'/api/workflows/'+other.id+'/plan',{method:'POST',
      headers:{origin:base,'content-type':'application/json'},
      body:JSON.stringify({revision:(await request<WorkflowRecord>('/chats/'+other.id+'/workspace')).revision,
        scope:{mode:'workflow',usePins:false,chatTurn:true,chatKnowledge:[{...knowledge[0],revision:2}]}})});
    assert.equal(stale.status,409);

    await send(other.id,'Detached',{},updated.id);
    assert.doesNotMatch(JSON.stringify(f.requests[4]!.body),/Opening two/);
    const m=await request<ChatMaterial>('/chats/'+other.id+'/material?runId='+second.id);
    await request('/chats/'+other.id+'/markdown/'+doc.id,'PUT',{revision:1});
    const branch=await request<WorkflowRecord>('/chats/'+other.id+'/create','POST',{sourceRunId:second.id,mode:'branch',eventIds:[m.state.events.at(-1)!.id]});
    assert.deepEqual(await request('/chats/'+branch.id+'/markdown'),[{artifactId:doc.id,revision:1}]);
    const restored=await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id+'/restore','POST',{revision:1,expectedRevision:next.revision});
    assert.equal(restored.revision,3);assert.equal(restored.content,doc.content);
    const example=JSON.parse(readFileSync('examples/workflows/01-hello-intelligence.json','utf8'));
    delete example.description;example.nodes=[{id:'read',type:'core.markdown-artifact',version:'1.0.0',label:'Read',position:{x:0,y:0},config:{artifactId:doc.id,revision:1}},
      {id:'viewer',type:'core.markdown',version:'1.0.0',label:'Viewer',position:{x:300,y:0},config:{}}];
    example.edges=[{id:'edge',source:'read',sourcePort:'text',target:'viewer',targetPort:'text',enabled:true,order:0}];example.bindings=[];
    const g=await request<WorkflowRecord>('/workflows','POST',{graph:example});
    const plan=await request<RunPlan>('/workflows/'+g.id+'/plan','POST',{revision:g.revision,scope:{mode:'workflow',usePins:false}});
    assert.equal(plan.calls,0);
    const run=await request<Run>('/workflows/'+g.id+'/runs','POST',{mode:'configured',revision:g.revision,scope:{mode:'workflow',usePins:false},approved:true,planHash:plan.hash,maxCalls:0});
    const result=await wait(run.id,'succeeded');
    assert.equal(result.attempts.find(a=>a.nodeId==='read')?.outputs?.text?.value,doc.content);
    const proposalGraph=structuredClone(example);
    proposalGraph.name='Proposal';
    proposalGraph.nodes.push({id:'proposal',type:'core.markdown-proposal',version:'1.0.0',label:'Prepare',position:{x:300,y:200},config:{artifactId:doc.id,revision:1}});
    proposalGraph.edges.push({id:'proposal-edge',source:'read',sourcePort:'text',target:'proposal',targetPort:'text',enabled:true,order:0});
    const pg=await request<WorkflowRecord>('/workflows','POST',{graph:proposalGraph});
    const pp=await request<RunPlan>('/workflows/'+pg.id+'/plan','POST',{revision:pg.revision,scope:{mode:'workflow',usePins:false}});
    const pr=await request<Run>('/workflows/'+pg.id+'/runs','POST',{mode:'configured',revision:pg.revision,scope:{mode:'workflow',usePins:false},approved:true,planHash:pp.hash,maxCalls:0});
    const prepared=await wait(pr.id,'succeeded');
    assert.deepEqual(prepared.attempts.find(a=>a.nodeId==='proposal')?.outputs?.proposal?.value,{artifactId:doc.id,revision:1,content:doc.content});
    assert.equal((await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id)).revision,3);
    await app.engine.stop();await app.app.close();app=createApp({directory});await listen();
    assert.equal((await request<MarkdownArtifact[]>('/markdown-artifacts/'+doc.id+'/versions')).length,3);
    assert.equal((await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id+'/version?revision=1')).content,doc.content);
    assert.equal((await request<{revision:number}[]>('/chats/'+branch.id+'/markdown'))[0]?.revision,1);
  } finally {await app.engine.stop();await app.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
