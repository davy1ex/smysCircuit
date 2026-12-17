import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {HumanProfile,Provider,Run,RunPlan,Workflow,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

const turn=(overrides:Record<string,unknown>={})=>({question:'What goals matter most?',feedback:'',language:'English',done:false,
  changes:[{section:'Occupation',content:'Develops embedded hardware.',kind:'fact',evidence:'I develop embedded hardware.'},
    {section:'Principles',content:'Values local tools.',kind:'principle',evidence:'I prefer local tools.'}],...overrides});
async function harness(responses:unknown[]) {
  const directory=mkdtempSync(join(tmpdir(),'know-thyself-'));let server=createApp({directory});
  const f=await fixture('json',responses.map(r=>JSON.stringify(r)));
  await server.app.listen({host:'127.0.0.1',port:0});
  let base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  async function req<T>(path:string,method='GET',body?:unknown,status=200):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.equal(r.status,status,await r.clone().text());return await r.json() as T;
  }
  async function setup() {
    const p=await req<HumanProfile>('/knowledge/profiles','POST',{name:'Fictional Rowan'},201);
    const provider=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false},201);
    const graph=await req<Workflow>('/knowledge/interview-template','POST',{
      profileId:p.id,allowPrivate:true,mode:'acquaintance',objectives:'Work and principles',language:'English'});
    const w=await req<WorkflowRecord>('/workflows','POST',{graph},201);
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    return {p,w:await req<WorkflowRecord>('/workflows/'+w.id),provider};
  }
  async function start(w:WorkflowRecord) {
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.requiresPrivateTransfer,undefined);
    return req<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},202);
  }
  async function wait(id:string,node?:string,iteration?:number,status='waiting_for_human') {
    for(let i=0;i<500;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!node || r.attempts.some(a=>a.nodeId===node && a.status==='waiting_for_human' && (!iteration || a.iteration===iteration)))) return r;
      if(['failed','limited','cancelled','succeeded'].includes(r.status)) throw Error(JSON.stringify({status:r.status,error:r.error}));
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Timed out');
  }
  async function act(w:WorkflowRecord,r:Run,action:unknown,status=200) {
    const i=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    return req('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+i.id,'POST',action,status);
  }
  async function profile(id:string) {return (await req<HumanProfile[]>('/knowledge/profiles')).find(p=>p.id===id)!;}
  async function close() {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
  async function restart() {
    await server.app.close();server=createApp({directory});
    await server.app.listen({host:'127.0.0.1',port:0});
    base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  }
  return {req,setup,start,wait,act,profile,close,restart,f};
}
test('adaptive interview accumulates, corrects and explicitly approves selected edits',async()=>{
  const h=await harness([turn(),turn({question:'What would you like to clarify?',language:'Russian',
    changes:[{section:'Occupation',content:'Develops embedded hardware and firmware.',kind:'fact',evidence:'I also write firmware.'}]})]);
  try {
    const {p,w}=await h.setup(),started=await h.start(w);
    let r=await h.wait(started.id,'human',1);
    assert.equal((await h.profile(p.id)).revision,1);
    await h.act(w,r,{action:'choose',id:'continue',values:{text:'I develop embedded hardware. I prefer local tools.'}});
    r=await h.wait(started.id,'human',2);
    assert.match(JSON.stringify(r.attempts.filter(a=>a.nodeId==='human').at(-1)?.interaction?.request),/What goals matter most/);
    await h.act(w,r,{action:'choose',id:'continue',values:{text:'I also write firmware. Please use Russian.'}});
    r=await h.wait(started.id,'human',3);
    await h.act(w,r,{action:'choose',id:'finish',values:{}});
    r=await h.wait(started.id,'review');
    const review=r.attempts.find(a=>a.nodeId==='review')!.interaction!.request.profileReview!;
    assert.equal(review.changes.length,2);
    assert.equal((await h.profile(p.id)).revision,1);
    await h.act(w,r,{action:'approve'},422);
    await h.act(w,r,{action:'review-profile',changes:[{sectionId:'forged',content:'x'}]},422);
    const occupation=review.changes.find(c=>c.name==='Occupation')!;
    await h.act(w,r,{action:'review-profile',changes:[{sectionId:occupation.sectionId,content:'Embedded hardware and firmware engineer.'}]});
    const done=await h.wait(started.id,undefined,undefined,'succeeded');
    const saved=await h.profile(p.id);
    assert.equal(saved.revision,2);
    assert.equal(saved.sections.find(s=>s.name==='Occupation')!.content,'Embedded hardware and firmware engineer.');
    assert.equal(saved.sections.find(s=>s.name==='Principles')!.content,'');
    assert.equal(h.f.requests.length,2);
    assert.match(JSON.stringify(h.f.requests[1]!.body),/embedded hardware/);
    assert.match(JSON.stringify(h.f.requests[1]!.body),/Please use Russian/);
    const messages=h.f.requests[1]!.body.messages as {content:string}[];
    const state=JSON.parse(messages.at(-1)!.content) as Record<string,unknown>;
    assert.equal(Object.hasOwn(state,'preview'),false);
    assert.equal(Object.hasOwn(state,'feedback'),false);
    assert.ok(Array.isArray(state.changes));
    assert.equal(done.attempts.find(a=>a.nodeId==='apply')?.status,'succeeded');
    const section=saved.sections.find(s=>s.name==='Occupation')!;
    const graph:Workflow={formatVersion:1,name:'Reuse',bindings:[],viewport:{x:0,y:0,zoom:1},nodes:[
      {id:'source',type:'core.human-profile',version:'1.0.0',label:'Source',position:{x:0,y:0},config:{profileId:p.id,sectionId:section.id,allowPrivate:true}},
      {id:'inspect',type:'core.context-to-text',version:'1.0.0',label:'Inspect',position:{x:340,y:0},config:{}}],
      edges:[{id:'wire',source:'source',sourcePort:'context',target:'inspect',targetPort:'context',enabled:true,order:0}]};
    const reuse=await h.req<WorkflowRecord>('/workflows','POST',{graph},201);
    const reused=await h.start(reuse);
    const result=await h.wait(reused.id,undefined,undefined,'succeeded');
    assert.match(JSON.stringify(result.attempts.find(a=>a.nodeId==='inspect')?.outputs),/Embedded hardware and firmware engineer/);
    if(process.env.CAPTURE_C0042_TRACE) writeFileSync('docs/images/know-thyself/fixture-trace.json',JSON.stringify({
      source:'Isolated SQLite and deterministic loopback provider fixture. No live model was used.',
      providerRequests:h.f.requests.map(r=>r.body),
      transitions:done.attempts.filter(a=>a.interaction?.action || a.nodeId==='apply').map(a=>({
        node:a.nodeId,iteration:a.iteration,status:a.status,action:a.interaction?.action,
        ...(a.nodeId==='apply'?{result:a.outputs?.result?.value}:{})
      })),
      profileBeforeRevision:p.revision,profileAfter:saved,
      reuse:{status:result.status,output:result.attempts.find(a=>a.nodeId==='inspect')?.outputs}
    },null,2)+'\n');
  } finally {await h.close();}
});
test('existing profile conflicts and rejection preserve the original resource',async()=>{
  const h=await harness([turn({done:true})]);
  try {
    const {p,w}=await h.setup();
    const updated=await h.req<HumanProfile>('/knowledge/profiles/'+p.id,'PUT',{revision:1,profile:{name:p.name,sections:p.sections.map(s=>s.name==='Occupation'?{...s,content:'Existing work'}:s)}});
    const started=await h.start(w);
    let r=await h.wait(started.id,'human');
    await h.act(w,r,{action:'choose',id:'continue',values:{text:'Update my work'}});
    r=await h.wait(started.id,'review');
    await h.req('/knowledge/profiles/'+p.id,'PUT',{revision:updated.revision,profile:{name:'Renamed concurrently',sections:updated.sections}});
    const proposal=r.attempts.find(a=>a.nodeId==='review')!.interaction!.request.profileReview!;
    await h.act(w,r,{action:'review-profile',changes:proposal.changes.map(c=>({sectionId:c.sectionId,content:c.content}))},409);
    assert.equal((await h.profile(p.id)).sections.find(s=>s.name==='Occupation')!.content,'Existing work');
    await h.act(w,r,{action:'refresh-profile',changes:proposal.changes.map(c=>({sectionId:c.sectionId,content:c.content}))});
    r=await h.wait(started.id,'review');
    const refreshed=r.attempts.find(a=>a.nodeId==='review')!.interaction!.request.profileReview!;
    assert.equal(refreshed.expectedRevision,3);
    assert.equal(refreshed.changes.find(c=>c.name==='Occupation')!.existing,'Existing work');
    await h.act(w,r,{action:'review-profile',changes:refreshed.changes.map(c=>({sectionId:c.sectionId,content:c.content}))});
    await h.wait(started.id,undefined,undefined,'succeeded');
    assert.equal((await h.profile(p.id)).name,'Renamed concurrently');
    const again=await h.start(w);
    r=await h.wait(again.id,'human');
    await h.act(w,r,{action:'choose',id:'finish',values:{}});
    r=await h.wait(again.id,'review');
    await h.act(w,r,{action:'reject'});
    await h.wait(again.id,undefined,undefined,'cancelled');
    assert.equal((await h.profile(p.id)).revision,4);
  } finally {await h.close();}
});
test('pending interview and review survive restart without repeating inference',async()=>{
  const h=await harness([turn({done:true})]);
  try {
    const {p,w}=await h.setup(),started=await h.start(w);
    let r=await h.wait(started.id,'human');
    await h.act(w,r,{action:'choose',id:'continue',values:{text:'I develop embedded hardware.'}});
    r=await h.wait(started.id,'review');
    const before=r.attempts.find(a=>a.nodeId==='review')!.interaction!;
    await h.restart();
    r=await h.wait(started.id,'review');
    assert.equal(r.attempts.find(a=>a.nodeId==='review')!.interaction!.id,before.id);
    assert.equal(h.f.requests.length,1);
    await h.act(w,r,{action:'review-profile',changes:before.request.profileReview!.changes.map(c=>({sectionId:c.sectionId,content:c.content}))});
    await h.wait(started.id,undefined,undefined,'succeeded');
    assert.equal((await h.profile(p.id)).revision,2);assert.equal(h.f.requests.length,1);
    await h.act(w,r,{action:'review-profile',changes:[]},409);
  } finally {await h.close();}
});
test('private interview requires separate remote authorization and forged writes fail',async()=>{
  const h=await harness([]);
  try {
    const {p,w}=await h.setup();
    const remote=await h.req<Provider>('/providers','POST',{alias:'remote',endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true},201);
    await h.req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:remote.id});
    const saved=await h.req<WorkflowRecord>('/workflows/'+w.id);
    const plan=await h.req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.requiresPrivateTransfer,true);
    await h.req('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:saved.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},403);
    assert.equal(h.f.requests.length,0);
    const graph:Workflow={formatVersion:1,name:'Forged write',bindings:[],viewport:{x:0,y:0,zoom:1},nodes:[
      {id:'fake',type:'core.structured-value',version:'1.0.0',label:'Fake',position:{x:0,y:0},
        config:{value:JSON.stringify({profileId:p.id,expectedRevision:1,changes:[]})}},
      {id:'apply',type:'core.apply-profile-changes',version:'1.0.0',label:'Apply',position:{x:350,y:0},config:{}}],
      edges:[{id:'wire',source:'fake',sourcePort:'value',target:'apply',targetPort:'approved',enabled:true,order:0}]};
    const forged=await h.req<WorkflowRecord>('/workflows','POST',{graph},201);
    const run=await h.start(forged);
    const failed=await h.wait(run.id,undefined,undefined,'failed');
    assert.match(failed.error ?? '',/review is required/);
    assert.equal((await h.profile(p.id)).revision,1);
  } finally {await h.close();}
});
test('finite interview limit sends the accumulated draft to review',async()=>{
  const h=await harness(Array.from({length:8},(_,i)=>turn({question:'Question '+i,changes:i===0?turn().changes:[]})));
  try {
    const {p,w}=await h.setup(),started=await h.start(w);
    for(let i=1;i<=8;i++) {
      const r=await h.wait(started.id,'human',i);
      await h.act(w,r,{action:'choose',id:i===1?'continue':'skip',values:i===1?{text:'Fictional details'}:{}});
    }
    const review=await h.wait(started.id,'review');
    assert.equal(review.loops?.['interview-loop']?.reason,'iteration_limit');
    assert.equal(review.attempts.find(a=>a.nodeId==='review')!.interaction!.request.profileReview!.changes.length,2);
    assert.equal((await h.profile(p.id)).revision,1);assert.equal(h.f.requests.length,8);
    await h.act(w,review,{action:'reject'});
  } finally {await h.close();}
});
test('a reduced call budget presents the last committed draft for review',async()=>{
  const h=await harness([turn()]);
  try {
    const {p,w}=await h.setup(),graph=structuredClone(w.definition);
    graph.budget={maxModelCalls:1,activeSeconds:600};
    const saved=await h.req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph});
    const started=await h.start(saved);
    const first=await h.wait(started.id,'human');
    await h.act(saved,first,{action:'choose',id:'continue',values:{text:'I develop embedded hardware.'}});
    const review=await h.wait(started.id,'review');
    assert.equal(review.loops?.['interview-loop']?.reason,'model_budget');
    assert.equal(review.attempts.find(a=>a.nodeId==='review')!.interaction!.request.profileReview!.changes.length,2);
    assert.equal((await h.profile(p.id)).revision,1);
    await h.act(saved,review,{action:'reject'});
  } finally {await h.close();}
});
