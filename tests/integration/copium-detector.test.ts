import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {HumanProfile,Provider,Run,RunPlan,Workflow,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('artificial conscience isolates connected principles across fresh runs and reuses a reviewed profile',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'copium-')), server=createApp({directory});
  const interview={question:'What goals matter?',feedback:'',language:'English',done:false,changes:[
    {section:'Principles',content:'PRINCIPLE_SENTINEL Prefer demonstrated improvements.',kind:'principle',evidence:'Prefer demonstrated improvements.'},
    {section:'Goals',content:'GOAL_SENTINEL Save for travel.',kind:'goal',evidence:'Save for travel.'},
    {section:'Constraints',content:'CONSTRAINT_SENTINEL Monthly budget is fixed.',kind:'fact',evidence:'Monthly budget is fixed.'}
  ]};
  const f=await fixture('json',[JSON.stringify(interview),'Bias report','Logic report','Value report PRINCIPLE_SENTINEL','Assessment PRINCIPLE_SENTINEL','Bias report','Logic report','Value report','Assessment']);
  await server.app.listen({host:'127.0.0.1',port:0});
  const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
  async function req<T>(path:string,method='GET',body?:unknown,status=200):Promise<T> {
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.equal(r.status,status,await r.clone().text());return await r.json() as T;
  }
  async function start(w:WorkflowRecord) {
    const p=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    return req<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,approved:true,planHash:p.hash,maxCalls:p.calls},202);
  }
  async function wait(id:string,status='succeeded') {
    for(let i=0;i<500;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(['failed','limited','cancelled','succeeded'].includes(r.status)) throw Error(JSON.stringify({status:r.status,error:r.error}));
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Run timeout');
  }
  try {
    const provider=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false},201);
    const profile=await req<HumanProfile>('/knowledge/profiles','POST',{name:'Fictional interview owner'},201);
    const interviewGraph=await req<Workflow>('/knowledge/interview-template','POST',{
      profileId:profile.id,allowPrivate:false,mode:'acquaintance',objectives:'Principles, goals and constraints',language:'English'});
    const interviewW=await req<WorkflowRecord>('/workflows','POST',{graph:interviewGraph},201);
    await req('/workflows/'+interviewW.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    const started=await start(await req<WorkflowRecord>('/workflows/'+interviewW.id));
    let r=await wait(started.id,'waiting_for_human');
    let interaction=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await req('/workflows/'+interviewW.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',{
      action:'choose',id:'continue',values:{text:'Prefer demonstrated improvements. Save for travel. Monthly budget is fixed.'}});
    r=await wait(started.id,'waiting_for_human');
    interaction=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await req('/workflows/'+interviewW.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',{action:'choose',id:'finish',values:{}});
    r=await wait(started.id,'waiting_for_human');
    interaction=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
    await req('/workflows/'+interviewW.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',{
      action:'review-profile',changes:interaction.request.profileReview!.changes.map(c=>({sectionId:c.sectionId,content:c.content}))});
    await wait(started.id);
    const saved=(await req<HumanProfile[]>('/knowledge/profiles')).find(p=>p.id===profile.id)!;
    assert.equal(saved.revision,2);
    const template=await req<Workflow>('/examples/copium-detector');
    const graph=structuredClone(template);
    for(const n of graph.nodes.filter(n=>n.type==='core.human-profile')) {
      const section=saved.sections.find(s=>s.name.toLowerCase()===n.id)!;
      n.config={profileId:saved.id,sectionId:section.id,allowPrivate:true};
    }
    const w=await req<WorkflowRecord>('/workflows','POST',{graph},201);
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    const current=await req<WorkflowRecord>('/workflows/'+w.id);
    const before=f.requests.length;
    const connected=await wait((await start(current)).id);
    const requests1=f.requests.slice(before).map(q=>q.body);
    assert.equal(requests1.length,4);
    assert.match(JSON.stringify(requests1[3]),/PRINCIPLE_SENTINEL/);
    const roleNames:Record<string,string>={'Logic Auditor':'аудитор логики','Bias Detector':'детектор самообмана','Value Auditor':'аудитор принципов'};
    const byRole=(requests:Record<string,unknown>[],role:string)=>requests.find(q=>JSON.stringify(q).includes('Ты — '+roleNames[role]))!;
    const logic=byRole(requests1,'Logic Auditor'),bias=byRole(requests1,'Bias Detector'),values=byRole(requests1,'Value Auditor');
    assert.ok(logic && bias && values);
    for(const q of [logic,bias]) {
      assert.match(JSON.stringify(q),/Старый ноутбук/);
      assert.doesNotMatch(JSON.stringify(q),/PRINCIPLE_SENTINEL|GOAL_SENTINEL|CONSTRAINT_SENTINEL/);
    }
    assert.match(JSON.stringify(values),/PRINCIPLE_SENTINEL/);
    assert.match(JSON.stringify(values),/GOAL_SENTINEL/);
    assert.match(JSON.stringify(values),/CONSTRAINT_SENTINEL/);
    assert.equal(connected.attempts.filter(a=>a.request).length,4);
    const changed=structuredClone(current.definition);
    const wire=changed.edges.find(e=>e.source==='principles' && e.target==='knowledge')!;
    wire.enabled=false;
    const disconnected=await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:current.revision,graph:changed});
    const second=f.requests.length;
    const result=await wait((await start(disconnected)).id);
    const requests2=f.requests.slice(second).map(q=>q.body);
    assert.equal(requests2.length,4);
    assert.ok(requests2.every(q=>!JSON.stringify(q).includes('PRINCIPLE_SENTINEL')));
    assert.match(JSON.stringify(byRole(requests2,'Value Auditor')),/GOAL_SENTINEL/);
    for(const role of ['Logic Auditor','Bias Detector']) assert.deepEqual(byRole(requests1,role),byRole(requests2,role));
    assert.deepEqual(current.definition.nodes,disconnected.definition.nodes);
    for(const id of ['decision','facts','justification','provider','logic-prompt','bias-prompt','values-prompt','synthesis-prompt'])
      assert.deepEqual(current.definition.nodes.find(n=>n.id===id),disconnected.definition.nodes.find(n=>n.id===id));
    assert.ok(connected.attempts.find(a=>a.nodeId==='synthesis')?.outputs);
    assert.ok(result.attempts.find(a=>a.nodeId==='synthesis')?.outputs);
    assert.ok(!result.attempts.some(a=>a.nodeId==='principles'));
    const exported=JSON.stringify(disconnected.definition);
    assert.doesNotMatch(exported,/PRINCIPLE_SENTINEL|GOAL_SENTINEL|CONSTRAINT_SENTINEL/);
    await req('/workflows','POST',{graph:JSON.parse(exported)},201);
    const remote=await req<Provider>('/providers','POST',{alias:'remote',endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true},201);
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:remote.id});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.requiresPrivateTransfer,true);
    await req('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:(await req<WorkflowRecord>('/workflows/'+w.id)).revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},403);
    if(process.env.CAPTURE_C0044_TRACE) {
      mkdirSync('docs/images/copium-detector',{recursive:true});
      writeFileSync('docs/images/copium-detector/fixture-trace.json',JSON.stringify({
        source:'Fictional Know Thyself profile and actual loopback fixture requests. No live model or reasoning quality assessment.',
        connected:{runId:connected.id,status:connected.status,requests:requests1},
        disconnected:{runId:result.id,status:result.status,disabledWire:wire.id,requests:requests2},
        profile:{revision:saved.revision,sections:saved.sections.filter(s=>['principles','goals','constraints'].includes(s.name.toLowerCase()))}
      },null,2)+'\n');
    }
    // Empty sections remain explicit data and never imply alignment.
    const empty=await req<HumanProfile>('/knowledge/profiles','POST',{name:'Empty profile'},201);
    const emptyGraph=structuredClone(graph);
    for(const n of emptyGraph.nodes.filter(n=>n.type==='core.human-profile')) {
      const s=empty.sections.find(s=>s.name.toLowerCase()===n.id)!;
      n.config={profileId:empty.id,sectionId:s.id,allowPrivate:true};
    }
    const emptyW=await req<WorkflowRecord>('/workflows','POST',{graph:emptyGraph},201);
    await req('/workflows/'+emptyW.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    await wait((await start(await req<WorkflowRecord>('/workflows/'+emptyW.id))).id);
    const missing=structuredClone(emptyGraph);
    missing.nodes.find(n=>n.id==='principles')!.config.sectionId='deleted';
    const missingW=await req<WorkflowRecord>('/workflows','POST',{graph:missing},201);
    await req('/workflows/'+missingW.id+'/provider-bindings/demo-model','PUT',{providerId:provider.id});
    await req('/workflows/'+missingW.id+'/plan','POST',{},422);
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
