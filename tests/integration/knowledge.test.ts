import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Workflow,WorkflowRecord,RunPlan,Run,Provider} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('explicit branches isolate actual provider requests and freeze provenance',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-knowledge-run-'));
  const server=createApp({directory});
  const f=await fixture('json');
  const app=server.app;
  // Fastify checks the listening address, so use a real ephemeral loopback listener.
  await app.listen({host:'127.0.0.1',port:0});
  const address=app.server.address() as {port:number};
  const base='http://127.0.0.1:'+address.port;
  async function call<T>(url:string,method='GET',payload?:unknown,status=200):Promise<T> {
    const response=await fetch(base+'/api'+url,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
    assert.equal(response.status,status,await response.clone().text());return await response.json() as T;
  }
  try {
    const p=await call<import('@circuits/contracts').HumanProfile>('/knowledge/profiles','POST',{name:'Fictional Rowan'},201);
    const a=p.sections[0]!,b=p.sections[1]!;
    const profile={name:p.name,sections:p.sections.map(s=>s.id===a.id?{...s,content:'PRIVATE IDENTITY'}:s.id===b.id?{...s,content:'PRIVATE OCCUPATION'}:s)};
    await call('/knowledge/profiles/'+p.id,'PUT',{revision:p.revision,profile});
    const provider=await call<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false},201);
    const node=(id:string,type:string,config:Record<string,unknown>)=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
    const llm={modelMode:'inline',profileAlias:'fixture',systemMode:'inline',systemPrompt:'Answer'};
    const edge=(id:string,source:string,sourcePort:string,target:string,targetPort:string,enabled=true)=>({id,source,sourcePort,target,targetPort,enabled,order:0});
    const graph:Workflow={formatVersion:1,name:'Knowledge isolation',viewport:{x:0,y:0,zoom:1},bindings:[{alias:'fixture',kind:'provider',label:'Fixture'}],
      nodes:[node('task','core.text',{text:'Compare'}),node('a','core.human-profile',{profileId:p.id,sectionId:a.id,allowPrivate:true}),
        node('b','core.human-profile',{profileId:p.id,sectionId:b.id,allowPrivate:true}),
        node('blind','core.llm',llm),node('personal','core.llm',llm),node('other','core.llm',llm)],
      edges:[edge('1','task','text','blind','input'),edge('2','task','text','personal','input'),edge('3','task','text','other','input'),
        edge('4','a','context','personal','context'),edge('5','b','context','other','context'),edge('6','b','context','blind','context',false)]};
    const w=await call<WorkflowRecord>('/workflows','POST',{graph},201);
    await call('/workflows/'+w.id+'/provider-bindings/fixture','PUT',{providerId:provider.id});
    const plan=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(plan.knowledge?.length,2);
    const started=await call<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:2,approved:true,planHash:plan.hash,maxCalls:3},202);
    let run=started;
    for(let i=0;i<200 && ['queued','running'].includes(run.status);i++) {
      await new Promise(r=>setTimeout(r,10));run=await call<Run>('/runs/'+run.id);
    }
    assert.equal(run.status,'succeeded',run.error);
    assert.equal(f.requests.length,3);
    const payload=(id:string)=>JSON.stringify(run.attempts.find(a=>a.nodeId===id)!.request);
    assert.ok(!payload('blind').includes('PRIVATE'));
    assert.ok(payload('personal').includes('PRIVATE IDENTITY') && !payload('personal').includes('PRIVATE OCCUPATION'));
    assert.ok(payload('other').includes('PRIVATE OCCUPATION') && !payload('other').includes('PRIVATE IDENTITY'));
    assert.deepEqual(f.requests.map(r=>JSON.stringify(r.body)).sort(),['blind','personal','other'].map(id=>JSON.stringify(run.attempts.find(a=>a.nodeId===id)!.request)).sort());
    const exported=JSON.stringify(w.definition);
    assert.ok(!exported.includes('PRIVATE IDENTITY') && !exported.includes('PRIVATE OCCUPATION'));
    const updated={...profile,sections:profile.sections.map(s=>s.id===a.id?{...s,content:'Changed'}:s)};
    await call('/knowledge/profiles/'+p.id,'PUT',{revision:2,profile:updated});
    await call('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:2,approved:true,planHash:plan.hash,maxCalls:3},409);
    assert.ok(JSON.stringify(await call<Run>('/runs/'+run.id)).includes('PRIVATE IDENTITY'));
    await call('/workflows/'+w.id+'/pins/personal','PUT',{runId:run.id},422);
    await call('/knowledge/profiles/'+p.id,'DELETE',{revision:3});
    await call('/workflows/'+w.id+'/plan','POST',{},404);
    const imported=await call<WorkflowRecord>('/workflows','POST',{graph:w.definition},201);
    await call('/workflows/'+imported.id+'/plan','POST',{},404); // resource is missing
    const disconnected=structuredClone(graph);
    disconnected.edges.filter(e=>e.source==='a' || e.source==='b').forEach(e=>{e.enabled=false;});
    const saved=await call<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:2,graph:disconnected});
    const without=await call<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    assert.equal(without.knowledge,undefined);
    const again=await call<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:saved.revision,approved:true,planHash:without.hash,maxCalls:3},202);
    for(let i=0;i<200 && ['queued','running'].includes(again.status);i++) {
      await new Promise(r=>setTimeout(r,10));Object.assign(again,await call<Run>('/runs/'+again.id));
    }
    assert.equal(again.status,'succeeded',again.error);
    assert.ok(f.requests.slice(3).every(r=>!JSON.stringify(r.body).includes('additionalContext')));
    assert.equal(f.requests.length,6);
  } finally {await server.engine.stop();await app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
