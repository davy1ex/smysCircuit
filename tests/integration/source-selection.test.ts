import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {ChatKnowledgeSource,Provider,Run,RunPlan,RunScope,Workflow,WorkflowRecord} from '@circuits/contracts';
import {knowledgeSourceNode,selectChatResearch} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {KnowledgeLibrary} from '../../apps/server/src/modules/knowledge/infrastructure/library.ts';
import {chatDocuments} from '../../apps/web/src/features/node-focus/chat-context.ts';
import {fixture} from '../fixtures/provider.ts';

test('ordinary and chat sources resolve identical context with explicit privacy and immutable snapshots',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'source-selection-'));
  let webCalls=0;
  const app=createApp({directory,researchGateway:{
    async search(){webCalls++;throw new Error('Unexpected search');},
    async read(){webCalls++;throw new Error('Unexpected read');}
  }}),model=await fixture('json',['Answer'],0);
  const library=new KnowledgeLibrary(app.store);
  await app.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(app.app.server.address() as {port:number}).port;
  async function call<T>(path:string,method='GET',body?:unknown,status=200):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,...(body===undefined?{}:{'content-type':'application/json'})},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.equal(r.status,status,await r.clone().text());return await r.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<500;i++) {
      const r=await call<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timed out waiting for '+status);
  }
  try {
    const initial=library.createProfile('Example');
    const section=initial.sections[0]!;
    const profile=library.updateProfile(initial.id,initial.revision,{name:initial.name,
      sections:initial.sections.map(s=>s.id===section.id?{...s,content:'Private profile'}:s)});
    const file=library.saveFile({name:'Notes.md',content:'File text',sensitivity:'normal'});
    const artifact=library.markdown.create({name:'Outline',content:'Version one',sensitivity:'private'});
    const sources:ChatKnowledgeSource[]=[
      {kind:'profile',profileId:profile.id,sectionId:section.id,allowPrivate:true},
      {kind:'file',fileId:file.id,allowPrivate:false},
      {kind:'artifact',artifactId:artifact.id,revision:1,allowPrivate:true}
    ];
    const preview=await chatDocuments(sources,[profile],[file],[artifact]);
    const node=(id:string,type:string,config:Record<string,unknown>)=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
    const graph:Workflow={formatVersion:1,name:'Sources',viewport:{x:0,y:0,zoom:1},bindings:[],
      nodes:[...sources.map((s,i)=>node('source-'+i,knowledgeSourceNode(s).type,knowledgeSourceNode(s).config)),
        node('merge','core.merge-context',{}),node('text','core.context-to-text',{})],
      edges:[...sources.map((_,i)=>({id:'edge-'+i,source:'source-'+i,sourcePort:'context',target:'merge',targetPort:'items',enabled:true,order:i})),
        {id:'out',source:'merge',sourcePort:'context',target:'text',targetPort:'context',enabled:true,order:0}]};
    const ordinary=await call<WorkflowRecord>('/workflows','POST',{graph},201);
    async function start(w:WorkflowRecord,scope:RunScope) {
      const plan=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
      return call<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,
        approved:true,planHash:plan.hash,maxCalls:plan.calls},202);
    }
    const ordinaryRun=await wait((await start(ordinary,{mode:'workflow',usePins:false})).id,'succeeded');
    assert.deepEqual(ordinaryRun.attempts.find(a=>a.nodeId==='merge')?.outputs?.context?.value,preview);
    const invalid=structuredClone(graph);
    invalid.nodes[0]!.config.allowPrivate=false;
    const bad=await call<WorkflowRecord>('/workflows','POST',{graph:invalid},201);
    await call('/workflows/'+bad.id+'/plan','POST',{},403);
    const searchNode=(JSON.parse(readFileSync('examples/workflows/31-web-research.json','utf8')) as Workflow).nodes.find(n=>n.type==='core.web-search')!;
    const privateSearch=structuredClone(graph);
    privateSearch.nodes=[graph.nodes[0]!,node('text','core.context-to-text',{}),{...searchNode,id:'search'}];
    privateSearch.edges=[{id:'context',source:'source-0',sourcePort:'context',target:'text',targetPort:'context',enabled:true,order:0},
      {id:'query',source:'text',sourcePort:'text',target:'search',targetPort:'query',enabled:true,order:0}];
    const searchGraph=await call<WorkflowRecord>('/workflows','POST',{graph:privateSearch},201);
    const searchPlan=await call<RunPlan>('/workflows/'+searchGraph.id+'/plan','POST',{revision:searchGraph.revision});
    const searchRun=await call<Run>('/workflows/'+searchGraph.id+'/runs','POST',{mode:'configured',revision:searchGraph.revision,
      approved:true,webApproved:true,planHash:searchPlan.hash,maxCalls:0},202);
    const failedSearch=await wait(searchRun.id,'failed');
    assert.match(failedSearch.error!,/Private inputs cannot be sent/);
    assert.equal(webCalls,0);

    const provider=await call<Provider>('/providers','POST',{alias:'fixture',endpoint:model.endpoint,model:'fixture',stream:false},201);
    const saved=await call<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(readFileSync('examples/workflows/32-chat-with-search.json','utf8'))},201);
    await call('/workflows/'+saved.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    const chat=await call<WorkflowRecord>('/chats/'+saved.id+'/workspace');
    await call('/chats/'+chat.id+'/markdown/'+artifact.id,'PUT',{revision:1});
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,chatKnowledge:sources};
    const run=await start(chat,scope);
    let result=await wait(run.id,'waiting_for_human');
    const interaction=result.attempts.find(a=>a.interaction)!.interaction!;
    await call('/workflows/'+chat.id+'/runs/'+run.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text:'Question',recipients:'["assistant"]'}});
    result=await wait(run.id,'succeeded');
    const actual=sources.map((_,i)=>(result.attempts.find(a=>a.nodeId==='chat-knowledge-'+i)!.outputs!.context!.value as unknown[])[0]);
    assert.deepEqual(actual,preview);
    assert.equal(result.webCalls?.search ?? 0,0);
    assert.equal(model.requests.length,1);
    assert.deepEqual((await call<WorkflowRecord>('/workflows/'+chat.id)).definition,chat.definition);
    const recorded=await call<Workflow>('/runs/'+run.id+'/graph');
    library.markdown.update(artifact.id,{name:'Outline',content:'Version two',expectedRevision:1});
    assert.deepEqual(await call<Workflow>('/runs/'+run.id+'/graph'),recorded);
    assert.deepEqual((await call<Run>('/runs/'+ordinaryRun.id)).attempts.find(a=>a.nodeId==='merge')?.outputs?.context?.value,preview);
    const remote=await call<Provider>('/providers','POST',{alias:'remote',endpoint:'https://example.com/v1',
      model:'fixture',stream:false,trustEndpoint:true},201);
    await call('/workflows/'+chat.id+'/provider-bindings/demo-model','PUT',{providerId:remote.id});
    const rebound=await call<WorkflowRecord>('/workflows/'+chat.id);
    const plan=await call<RunPlan>('/workflows/'+chat.id+'/plan','POST',{revision:rebound.revision,scope});
    assert.equal(plan.requiresPrivateTransfer,true);
    await call('/workflows/'+chat.id+'/runs','POST',{mode:'configured',revision:rebound.revision,scope,
      approved:true,planHash:plan.hash,maxCalls:plan.calls},403);
    await call('/chats/'+chat.id+'/markdown/'+artifact.id,'DELETE');
    await call('/workflows/'+chat.id+'/plan','POST',{revision:rebound.revision,scope},409);
    assert.equal(model.requests.length,1);
  } finally {await app.engine.stop();await app.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});

test('research selection changes only the connected snapshot branch',()=>{
  const graph=JSON.parse(readFileSync('examples/workflows/32-chat-with-search.json','utf8')) as Workflow;
  const before=structuredClone(graph);
  const selected=selectChatResearch(graph,{provider:'searxng',domain:'example.org',limit:4,maxPages:2});
  assert.equal(selected.nodes.find(n=>n.id==='research-enabled')!.config.value,true);
  assert.equal(selected.nodes.find(n=>n.type==='core.web-search')!.config.domain,'example.org');
  const off=selectChatResearch(selected);
  assert.equal(off.nodes.find(n=>n.id==='research-enabled')!.config.value,false);
  assert.deepEqual(graph,before);
  const disconnected=structuredClone(graph);
  disconnected.edges.find(e=>e.source==='research-search')!.enabled=false;
  assert.throws(()=>selectChatResearch(disconnected),/connected/);
});
