import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import {summarizeInference} from '@circuits/contracts';
import type {Run,RunPlan,Provider,Workflow,WorkflowRecord} from '@circuits/contracts';

test('call metrics persist with frozen tariffs across streaming, JSON, failures and restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'metrics-'));
  const f=await fixture('stream',undefined,35,true);
  let instance=createApp({directory});
  async function listen(){await instance.app.listen({host:'127.0.0.1',port:0});}
  async function req<T>(path:string,method='GET',body?:unknown) {
    const base='http://127.0.0.1:'+(instance.app.server.address() as AddressInfo).port;
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok, path+' '+r.status);
    return await r.json() as T;
  }
  async function run(w:WorkflowRecord) {
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const started=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    for(let i=0;i<300;i++) {
      const r=await req<Run>('/runs/'+started.id);
      if(!['queued','running'].includes(r.status)) return r;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Run timeout');
  }
  try {
    await listen();
    const price={inputPerMillion:2,outputPerMillion:8,currency:'USD',source:'Fixture tariff'};
    const input={alias:'fixture',endpoint:f.endpoint,model:'fixture-model',stream:true,dialect:'openai',price};
    const p=await req<Provider>('/providers','POST',input);
    const graph=await req<Workflow>('/examples/temperature-bench');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const first=await run(w);
    assert.equal(first.status,'succeeded');
    const metrics=first.attempts.flatMap(a=>a.metrics?[a.metrics]:[]);
    assert.equal(metrics.length,3);
    for(const m of metrics) {
      assert.equal(m.reportedModel,'fixture-revision');
      assert.deepEqual(m.usage,{input:4,output:3,total:7,cached:2,reasoning:1});
      assert.equal(m.cost,0.000032);
      assert.ok(m.firstTokenMs!==undefined && m.elapsedMs!>=m.firstTokenMs);
    }
    assert.equal(summarizeInference(first.attempts).total,21);
    assert.equal(f.requests.length,3);
    assert.deepEqual(f.requests[0]!.body.stream_options,{include_usage:true});
    await req('/providers/'+p.id,'PUT',{...input,stream:false,price:{...price,inputPerMillion:0,outputPerMillion:0}});
    f.setMode('json');
    const json=await run(w);
    assert.equal(json.attempts.find(a=>a.metrics)?.metrics?.cost,0);
    assert.equal(json.attempts.find(a=>a.metrics)?.metrics?.firstTokenMs,undefined);
    f.setMode('error');
    const failed=await run(w);
    assert.equal(failed.attempts.find(a=>a.metrics)?.metrics?.status,'failed');
    assert.equal(failed.attempts.find(a=>a.metrics)?.metrics?.usage,undefined);
    await instance.app.close();
    instance=createApp({directory});await listen();
    const restored=await req<Run>('/runs/'+first.id);
    assert.deepEqual(restored.attempts,first.attempts);
    assert.equal(restored.attempts.find(a=>a.metrics)?.metrics?.cost,0.000032);
    assert.equal(f.requests.length,7);
  } finally {await instance.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
