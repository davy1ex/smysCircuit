import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {createApp} from '../../apps/server/src/app/server.ts';
import {Providers} from '../../apps/server/src/modules/providers/infrastructure/provider.ts';
import type {Provider,RunPlan,WorkflowRecord} from '@circuits/contracts';

test('model discovery, trust, defaults and bindings survive restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-models-'));
  let status=200;
  const seen:string[]=[];
  const fixture=createServer((req,res)=>{
    seen.push(req.headers.authorization ?? '');
    res.writeHead(status,{'content-type':'application/json'});
    res.end(JSON.stringify({data:[{id:'one'},{id:'two'},{id:'one'}]}));
  });
  await new Promise<void>(r=>fixture.listen(0,'127.0.0.1',r));
  const endpoint='http://127.0.0.1:'+(fixture.address() as AddressInfo).port+'/v1';
  let instance=createApp({directory});
  async function listen() {await instance.app.listen({host:'127.0.0.1',port:0});}
  async function request<T>(path:string,method='GET',body?:unknown) {
    const base='http://127.0.0.1:'+(instance.app.server.address() as AddressInfo).port;
    const response=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:response.status,data:await response.json() as T};
  }
  try {
    await listen();
    assert.equal((await request('/provider-model-discovery','POST',{endpoint:'https://example.com/v1'})).status,403);
    const discovery=await request<{models:string[]}>('/provider-model-discovery','POST',{endpoint,key:'fixture-key'});
    assert.deepEqual(discovery.data.models,['one','two']);
    assert.equal(seen[0],'Bearer fixture-key');
    const first=(await request<Provider>('/providers','POST',{alias:'Local model',endpoint,model:'one',stream:true,key:'fixture-key',dialect:'lm-studio'})).data;
    const second=(await request<Provider>('/providers','POST',{alias:'Custom model',endpoint,model:'two',stream:true})).data;
    assert.equal((await request('/providers/'+first.id+'/default','PUT',{revision:first.revision+1})).status,409);
    assert.equal((await request('/providers/'+first.id+'/default','PUT',{revision:first.revision})).status,200);
    for(const code of [400,401,404,429]) {
      status=code;
      const result=await request<{supported?:boolean;message?:string}>('/providers/'+first.id+'/models','POST',{revision:first.revision});
      if(code===404) {assert.equal(result.status,200);assert.equal(result.data.supported,false);}
      else {assert.equal(result.status,502);assert.match(result.data.message!,new RegExp('HTTP '+code));}
    }
    const workflow=(await request<WorkflowRecord[]>('/workflows')).data[0]!;
    const providers=new Providers(instance.store);
    assert.throws(()=>providers.bound(workflow.id,'unknown-model'),/Select a configured provider/);
    assert.equal(providers.bound(workflow.id,'demo-model',true).id,first.id);
    const plan=()=>request<RunPlan>('/workflows/'+workflow.id+'/plan','POST',{});
    assert.equal((await plan()).data.destinations[0]!.id,first.id);
    await request('/workflows/'+workflow.id+'/provider-bindings/demo-model','PUT',{providerId:second.id});
    assert.equal((await plan()).data.destinations[0]!.id,second.id);
    await instance.app.close();
    instance=createApp({directory});await listen();
    const profiles=(await request<Provider[]>('/providers')).data;
    assert.equal(profiles.find(p=>p.isDefault)?.id,first.id);
    assert.equal(profiles.find(p=>p.id===first.id)?.hasKey,true);
    assert.ok(!JSON.stringify(profiles).includes('fixture-key'));
    assert.equal((await plan()).data.destinations[0]!.id,second.id);
    status=200;
    await request('/providers/'+first.id+'/models','POST',{revision:first.revision});
    assert.equal(seen.at(-1),'Bearer fixture-key');
  } finally {
    await instance.app.close();fixture.closeAllConnections();
    await new Promise<void>(r=>fixture.close(()=>r()));rmSync(directory,{recursive:true,force:true});
  }
});
