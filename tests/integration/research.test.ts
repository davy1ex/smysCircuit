import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,RunScope,WorkflowRecord,Workflow,Provider} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import {researchFixture} from '../fixtures/research.ts';

test('research chat uses committed sources, preserves history and continues after restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'research-test-'));
  const model=await fixture('json',['Evidence https://www.reddit.com/r/learning/comments/example','Follow-up'],0);
  let app=createApp({directory,researchGateway:researchFixture}),base='';
  async function listen() {await app.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;}
  async function api<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<500;i++) {
      const r=await api<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timeout '+status);
  }
  try {
    await listen();
    const p=await api<Provider>('/providers','POST',{alias:'fixture',endpoint:model.endpoint,model:'fixture',stream:false});
    const file=await api<{id:string}>('/knowledge/files','POST',{name:'Notes.md',content:'LOCAL_KNOWLEDGE_FACT',sensitivity:'normal'});
    const graph=JSON.parse(readFileSync('examples/workflows/32-chat-with-search.json','utf8'));
    let w=await api<WorkflowRecord>('/workflows','POST',{graph});
    await api('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await api<WorkflowRecord>('/workflows/'+w.id);
    const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,chatKnowledge:[{kind:'file',fileId:file.id,allowPrivate:false}],chatSearch:{domain:'reddit.com',after:'2024-01-01',before:'2026-12-31',limit:5,maxPages:3}};
    const plan=await api<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
    assert.equal(plan.webOperations?.length,2);
    const auth={mode:'configured',revision:w.revision,scope,approved:true,planHash:plan.hash,maxCalls:plan.calls};
    const denied=await fetch(base+'/api/workflows/'+w.id+'/runs',{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(auth)});
    assert.equal(denied.status,403);
    let r=await api<Run>('/workflows/'+w.id+'/runs','POST',{...auth,webApproved:true});
    r=await wait(r.id,'waiting_for_human');
    const interaction=r.attempts.find(a=>a.interaction)!.interaction!;
    await api('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',
      {action:'choose',id:'send',values:{text:'Find thinking discussions on Reddit',recipients:'["assistant"]'}});
    r=await wait(r.id,'succeeded');
    const turnGraph=await api<Workflow>('/runs/'+r.id+'/graph');
    const savedGraph=(await api<WorkflowRecord>('/workflows/'+w.id)).definition;
    assert.deepEqual(savedGraph,w.definition);
    assert.equal(turnGraph.nodes.find(n=>n.id==='research-enabled')?.config.value,true);
    assert.equal(turnGraph.nodes.find(n=>n.type==='core.web-search')?.config.domain,'reddit.com');
    assert.equal(turnGraph.nodes.filter(n=>n.type==='core.human-profile' || n.type==='core.local-text-file').length,1);
    assert.ok(!savedGraph.nodes.some(n=>n.id.startsWith('chat-knowledge-')));
    const research=r.attempts.find(a=>a.nodeId==='research-inspect')!.outputs!.research!.value as {sources:{status:string}[]};
    assert.deepEqual(research.sources.map(s=>s.status),['read','failed']);
    const body=JSON.stringify(model.requests[0]!.body);
    assert.ok(body.includes('Page text:') && body.includes('Search snippet only') && body.includes('LOCAL_KNOWLEDGE_FACT') && !body.includes('example.org'));
    assert.equal(r.webCalls?.search,1);assert.equal(r.webCalls?.read,2);
    await app.engine.stop();await app.app.close();
    app=createApp({directory,researchGateway:researchFixture});await listen();
    const restored=await api<Run>('/runs/'+r.id);
    assert.deepEqual(restored.attempts.find(a=>a.nodeId==='research-inspect')?.outputs?.research?.value,research);
    const nextScope:RunScope={mode:'workflow',usePins:false,chatTurn:true,continueConversationFrom:r.id};
    const nextPlan=await api<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope:nextScope});
    assert.equal(nextPlan.webOperations,undefined);
    let follow=await api<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,
      scope:nextScope,approved:true,planHash:nextPlan.hash,maxCalls:nextPlan.calls});
    follow=await wait(follow.id,'waiting_for_human');
    const nextInteraction=follow.attempts.find(a=>a.interaction)!.interaction!;
    await api('/workflows/'+w.id+'/runs/'+follow.id+'/interactions/'+nextInteraction.id,'POST',
      {action:'choose',id:'send',values:{text:'Continue without search',recipients:'["assistant"]'}});
    follow=await wait(follow.id,'succeeded');
    const followGraph=await api<Workflow>('/runs/'+follow.id+'/graph');
    assert.equal(followGraph.nodes.find(n=>n.id==='research-enabled')?.config.value,false);
    assert.ok(!followGraph.nodes.some(n=>n.id.startsWith('chat-knowledge-')));
    assert.deepEqual(await api<Workflow>('/runs/'+r.id+'/graph'),turnGraph);
    assert.equal(follow.webCalls?.search ?? 0,0);
    assert.equal(follow.attempts.find(a=>a.nodeId==='research-search')?.status,'inactive');
    assert.ok(!JSON.stringify(model.requests[1]!.body).includes('Page text:'));

    let ordinary=await api<WorkflowRecord>('/workflows','POST',{graph:JSON.parse(readFileSync('examples/workflows/31-web-research.json','utf8'))});
    await api('/workflows/'+ordinary.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    ordinary=await api<WorkflowRecord>('/workflows/'+ordinary.id);
    const ordinaryPlan=await api<RunPlan>('/workflows/'+ordinary.id+'/plan','POST',{revision:ordinary.revision});
    const ordinaryRun=await api<Run>('/workflows/'+ordinary.id+'/runs','POST',{mode:'configured',revision:ordinary.revision,
      approved:true,webApproved:true,planHash:ordinaryPlan.hash,maxCalls:ordinaryPlan.calls});
    const finished=await wait(ordinaryRun.id,'succeeded');
    assert.equal(finished.attempts.find(a=>a.nodeId==='viewer')?.status,'succeeded');
    assert.ok(JSON.stringify(model.requests[2]!.body).includes('Practice discussions describe feedback'));
    const copy=JSON.parse(readFileSync('examples/workflows/32-chat-with-search.json','utf8'));
    const removed=new Set(copy.nodes.slice(10).map((n:{id:string})=>n.id));
    copy.name='Chat without research';
    copy.nodes=copy.nodes.filter((n:{id:string})=>!removed.has(n.id));
    copy.edges=copy.edges.filter((e:{source:string;target:string})=>!removed.has(e.source) && !removed.has(e.target));
    copy.loops[0].members=copy.loops[0].members.filter((id:string)=>!removed.has(id));
    copy.groups=copy.groups.filter((g:{id:string})=>g.id!=='research-group');
    copy.description.regions=copy.description.regions.filter((r:{target:{id:string}})=>r.target.id!=='research-group');
    let plain=await api<WorkflowRecord>('/workflows','POST',{graph:copy});
    await api('/workflows/'+plain.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    plain=await api<WorkflowRecord>('/workflows/'+plain.id);
    const plainScope:RunScope={mode:'workflow',usePins:false,chatTurn:true};
    const plainPlan=await api<RunPlan>('/workflows/'+plain.id+'/plan','POST',{revision:plain.revision,scope:plainScope});
    assert.equal(plainPlan.webOperations,undefined);
    let plainRun=await api<Run>('/workflows/'+plain.id+'/runs','POST',{mode:'configured',revision:plain.revision,
      scope:plainScope,approved:true,planHash:plainPlan.hash,maxCalls:plainPlan.calls});
    plainRun=await wait(plainRun.id,'waiting_for_human');
    const plainInteraction=plainRun.attempts.find(a=>a.interaction)!.interaction!;
    await api('/workflows/'+plain.id+'/runs/'+plainRun.id+'/interactions/'+plainInteraction.id,'POST',
      {action:'choose',id:'send',values:{text:'A normal chat',recipients:'["assistant"]'}});
    plainRun=await wait(plainRun.id,'succeeded');
    assert.equal(plainRun.webCalls?.search ?? 0,0);
    const rejected=await fetch(base+'/api/workflows/'+plain.id+'/plan',{method:'POST',
      headers:{origin:base,'content-type':'application/json'},body:JSON.stringify({revision:plain.revision,scope})});
    assert.equal(rejected.status,422);

  } finally {await app.engine.stop();await app.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});

test('ordinary graph preserves search evidence on cancellation and reports provider failure',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'research-stop-'));
  let started=false;
  const app=createApp({directory,researchGateway:{
    search:researchFixture.search,
    async read(_url,signal) {
      started=true;
      return await new Promise<string>((_resolve,reject)=>{
        if(signal.aborted) {reject(signal.reason);return;}
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      });
    }
  }});
  async function api<T>(method:'GET'|'POST',path:string,body?:unknown,status=200):Promise<T> {
    const r=await app.app.inject({method,url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  }
  try {
    const graph=JSON.parse(readFileSync('examples/workflows/31-web-research.json','utf8'));
    graph.nodes=graph.nodes.filter((n:{id:string})=>['input','search','inspect'].includes(n.id));
    graph.edges=graph.edges.filter((e:{id:string})=>['q','s'].includes(e.id));
    const w=await api<WorkflowRecord>('POST','/workflows',{graph},201);
    const plan=await api<RunPlan>('POST','/workflows/'+w.id+'/plan',{revision:w.revision});
    const r=await api<Run>('POST','/workflows/'+w.id+'/runs',
      {mode:'configured',revision:w.revision,approved:true,webApproved:true,planHash:plan.hash,maxCalls:0},202);
    for(let i=0;i<200 && !started;i++) await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal(started,true);
    await api('POST','/runs/'+r.id+'/cancel',{});
    let stopped=await api<Run>('GET','/runs/'+r.id);
    for(let i=0;i<200 && stopped.status==='running';i++) {
      await new Promise(resolve=>setTimeout(resolve,5));stopped=await api<Run>('GET','/runs/'+r.id);
    }
    assert.equal(stopped.status,'cancelled');
    assert.equal(stopped.attempts.find(a=>a.nodeId==='search')?.status,'succeeded');
    assert.equal(stopped.attempts.find(a=>a.nodeId==='inspect')?.status,'cancelled');
    graph.nodes.find((n:{id:string})=>n.id==='input').config.text='provider failure';
    const bad=await api<WorkflowRecord>('POST','/workflows',{graph},201);
    const bp=await api<RunPlan>('POST','/workflows/'+bad.id+'/plan',{revision:bad.revision});
    const br=await api<Run>('POST','/workflows/'+bad.id+'/runs',
      {mode:'configured',revision:bad.revision,approved:true,webApproved:true,planHash:bp.hash,maxCalls:0},202);
    let failed=await api<Run>('GET','/runs/'+br.id);
    for(let i=0;i<200 && ['queued','running'].includes(failed.status);i++) {
      await new Promise(resolve=>setTimeout(resolve,5));failed=await api<Run>('GET','/runs/'+br.id);
    }
    assert.equal(failed.status,'failed');
  } finally {await app.engine.stop();await app.app.close();rmSync(directory,{recursive:true,force:true});}
});
