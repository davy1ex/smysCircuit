import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {SettingsRecord,Provider,WorkflowRecord,RunPlan,Run} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';

test('preferences survive restart, reject stale writes and never export credentials',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-settings-'));
  let server=createApp({directory});
  const call=async<T>(method:'GET'|'PUT'|'POST',url:string,body?:unknown,status=200)=>{
    const r=await server.app.inject({method,url:'/api'+url,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  try {
    await call('POST','/providers',{alias:'private',endpoint:'http://127.0.0.1:1234/v1',model:'secret-model',stream:true,key:'SECRET_SENTINEL'},201);
    const original=await call<SettingsRecord>('GET','/settings');
    const changed=await call<SettingsRecord>('PUT','/settings',{revision:original.revision,changes:{'general.animations':false,'execution.maxCalls':3},reset:[]});
    await call('PUT','/settings',{revision:original.revision,changes:{'canvas.follow':true},reset:[]},409);
    await call('PUT','/settings',{revision:changed.revision,changes:{'provider.key':'SECRET_SENTINEL'},reset:[]},422);
    await call('PUT','/settings',{revision:changed.revision,changes:{'execution.maxCalls':0},reset:[]},422);
    const exported=await call<{overrides:Record<string,unknown>}>('GET','/settings/export');
    assert.deepEqual(exported.overrides,changed.overrides);
    assert.doesNotMatch(JSON.stringify(exported),/SECRET_SENTINEL|secret-model|127\.0\.0\.1/);
    await server.app.close();server=createApp({directory});
    assert.deepEqual(await call('GET','/settings'),changed);
    const reset=await call<SettingsRecord>('PUT','/settings',{revision:changed.revision,changes:{},reset:['general.animations','execution.maxCalls']});
    assert.deepEqual(reset.overrides,{});
    await call('PUT','/settings',{revision:reset.revision,changes:{},reset:['provider.key']},422);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('existing workflows retain overrides and runs capture effective settings',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-settings-run-'));
  const server=createApp({directory}),f=await fixture('json');
  const call=async<T>(method:'GET'|'PUT'|'POST',url:string,body?:unknown,status=200)=>{
    const r=await server.app.inject({method,url:'/api'+url,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  try {
    const [initial]=await call<WorkflowRecord[]>('GET','/workflows');assert.ok(initial);
    const p=await call<Provider>('POST','/providers',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false,
      generationDefaults:{sampling:{temperature:0.4}}},201);
    await call('PUT','/workflows/'+initial.id+'/provider-bindings/demo-model',{providerId:p.id});
    const w=await call<WorkflowRecord>('GET','/workflows/'+initial.id);
    const oldPlan=await call<RunPlan>('POST','/workflows/'+w.id+'/plan',{});
    const settings=await call<SettingsRecord>('PUT','/settings',{revision:0,changes:{'inference.temperature':0.2,'inference.topP':0.8,'execution.activeSeconds':12},reset:[]});
    const plan=await call<RunPlan>('POST','/workflows/'+w.id+'/plan',{});
    assert.notEqual(plan.hash,oldPlan.hash);
    await call('POST','/workflows/'+w.id+'/runs',{mode:'configured',revision:w.revision,approved:true,planHash:oldPlan.hash,maxCalls:oldPlan.calls},409);
    const started=await call<Run>('POST','/workflows/'+w.id+'/runs',{mode:'configured',revision:w.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},202);
    await call('PUT','/settings',{revision:settings.revision,changes:{'inference.topP':0.1},reset:[]});
    let run:Run=started;
    for(let i=0;i<200 && ['queued','running'].includes(run.status);i++) {
      await new Promise(r=>setTimeout(r,10));run=await call<Run>('GET','/runs/'+started.id);
    }
    assert.equal(run.status,'succeeded',run.error);
    assert.equal(f.requests.length,1);assert.equal(f.requests[0]!.body.temperature,0.4);assert.equal(f.requests[0]!.body.top_p,0.8);
    const generation=run.attempts.find(a=>a.generation)?.generation;
    assert.equal(generation?.sources.temperature,'provider profile');assert.equal(generation?.sources.top_p,'application default');
    const graph=structuredClone(w.definition);graph.budget={maxModelCalls:2,activeSeconds:99};
    const saved=await call<WorkflowRecord>('PUT','/workflows/'+w.id,{revision:w.revision,graph});
    assert.deepEqual(saved.definition.budget,graph.budget);
    await call('PUT','/settings',{revision:settings.revision+1,changes:{'execution.activeSeconds':1},reset:[]});
    assert.deepEqual((await call<WorkflowRecord>('GET','/workflows/'+w.id)).definition.budget,graph.budget);
    assert.equal(f.requests.length,1);
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
