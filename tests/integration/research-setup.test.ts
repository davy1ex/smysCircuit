import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {WorkflowRecord,RunPlan} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('unconfigured Brave prevents a run before any external request',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'research-setup-'));
  const server=createApp({directory});
  async function call(method:'GET'|'POST'|'PUT',path:string,body?:unknown) {
    return await server.app.inject({method,url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
  }
  try {
    assert.equal((await call('GET','/research/provider')).json().configured,false);
    const created=await call('POST','/workflows',{graph:JSON.parse(readFileSync('examples/workflows/31-web-research.json','utf8'))});
    const w=created.json() as WorkflowRecord;
    // Search-only scope needs no model binding.
    const scope={mode:'upstream',nodeId:'inspect'};
    const planResponse=await call('POST','/workflows/'+w.id+'/plan',{revision:w.revision,scope});
    assert.equal(planResponse.statusCode,200,planResponse.body);
    const plan=planResponse.json() as RunPlan;
    const run=await call('POST','/workflows/'+w.id+'/runs',
      {mode:'configured',revision:w.revision,scope,approved:true,webApproved:true,planHash:plan.hash,maxCalls:0});
    assert.equal(run.statusCode,422);
    assert.equal(run.json().code,'WEB_SETUP');
    assert.deepEqual((await call('GET','/workflows/'+w.id+'/runs')).json(),[]);
    const saved=await call('PUT','/research/provider',{key:'fixture-secret',trustEndpoint:true});
    assert.equal(saved.json().configured,true);
    assert.ok(!saved.body.includes('fixture-secret'));
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
