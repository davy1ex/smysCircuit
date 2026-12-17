import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {Run,RunPlan,WorkflowRecord,Provider,Workflow} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import {createRegistry} from '@circuits/components';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';

test('portable conversations execute with explicit isolated provider requests',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'conversation-')), f=await fixture('json');
  const server=createApp({directory:dir});let base='';
  async function req<T>(path:string,method='GET',body?:unknown) {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await (res.ok?Promise.resolve(''):res.text()));
    return await res.json() as T;
  }
  async function wait(id:string,status:string,iteration?:number) {
    for(let i=0;i<500;i++) {
      const r=await req<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      if(r.status==='failed') throw new Error(JSON.stringify(r.attempts.find(a=>a.error)));
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timeout '+status);
  }
  try {
    await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    const p=await req<Provider>('/providers','POST',{alias:'fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    for(const file of ['21-chat-reconstructed','22-multichat','23-intellectual-conference','24-useless-messenger']) {
      const graph=JSON.parse(readFileSync('examples/workflows/'+file+'.json','utf8')) as Workflow;
      validateGraph(graph,createRegistry(),true);
      const w=await req<WorkflowRecord>('/workflows','POST',{graph});
      await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
      const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
      const started=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
      let r=await wait(started.id,'waiting_for_human');
      const action=async(id:string,body:unknown)=>req('/workflows/'+w.id+'/runs/'+started.id+'/interactions/'+id,'POST',body);
      const pending=()=>r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!.id;
      if(file.startsWith('21') || file.startsWith('22')) {
        const ids=file.startsWith('21')?['assistant']:['engineer','critic','inventor'];
        let before=f.requests.length;
        await action(pending(),{action:'choose',id:'send',values:{text:'SENTINEL_ALL',recipients:JSON.stringify(ids)}});
        r=await wait(started.id,'waiting_for_human',2);
        assert.equal(f.requests.length-before,ids.length);
        before=f.requests.length;
        await action(pending(),{action:'choose',id:'send',values:{text:'SENTINEL_PRIVATE_A',recipients:JSON.stringify([ids[0]])}});
        r=await wait(started.id,'waiting_for_human',3);
        assert.equal(f.requests.length-before,1);
        await action(pending(),{action:'choose',id:'end',values:{}});
        r=await wait(started.id,'succeeded');
        assert.equal(r.calls,ids.length+1);
        if(ids.length>1) assert.ok(!JSON.stringify(f.requests.slice(before-1,before).map(x=>x.body)).includes('SENTINEL_PRIVATE_A'));
      } else {
        await action(pending(),{action:'submit',value:'SENTINEL_TOPIC'});
        r=await wait(started.id,'succeeded');
        assert.equal(r.calls,9);assert.equal(r.loops?.['conversation-loop']?.reason,'condition');
      }
    }
  } finally {await server.engine.stop();await server.app.close();await f.close();rmSync(dir,{recursive:true,force:true});}
});
