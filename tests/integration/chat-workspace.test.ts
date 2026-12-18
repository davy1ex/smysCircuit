import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Provider,Run,RunPlan,Workflow,WorkflowRecord,RunScope} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('daily chat continuation excludes late output and survives SQLite restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'cw1-'));
  const requests:Record<string,unknown>[]=[];
  let lateAttempted=false;
  const provider=createServer((req,res)=>{
    const chunks:Buffer[]=[];
    req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      requests.push(JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>);
      const n=requests.length;
      const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n';
      if(n===4) {res.writeHead(500);res.end('fixture failure');return;}
      res.writeHead(200,{'content-type':'text/event-stream'});
      res.write(frame({choices:[{delta:{reasoning_content:'TRANSIENT_REASONING_'+n}}]}));
      res.write(frame({choices:[{delta:{content:n===2?'UNCOMMITTED':'ANSWER_'+n}}]}));
      if(n===2) {
        setTimeout(()=>{
          lateAttempted=true;
          if(!res.destroyed) res.end(frame({choices:[{delta:{content:'LATE',reasoning_content:'LATE_REASONING'},finish_reason:'stop'}]})+'data: [DONE]\n\n');
        },350);
      } else res.end(frame({choices:[{delta:{},finish_reason:'stop'}],usage:{prompt_tokens:4,completion_tokens:2,total_tokens:6}})+'data: [DONE]\n\n');
    });
  });
  await new Promise<void>(r=>provider.listen(0,'127.0.0.1',r));
  let instance=createApp({directory}),base='';
  async function listen() {
    await instance.app.listen({host:'127.0.0.1',port:0});
    base='http://127.0.0.1:'+(instance.app.server.address() as AddressInfo).port;
  }
  async function request<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:Run['status'],iteration?:number) {
    for(let i=0;i<600;i++) {
      const r=await request<Run>('/runs/'+id);
      if(r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration))) return r;
      if(r.status==='failed' && status!=='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timeout waiting for '+status);
  }
  try {
    await listen();
    const p=await request<Provider>('/providers','POST',{alias:'cw1',endpoint:'http://127.0.0.1:'+(provider.address() as AddressInfo).port+'/v1',model:'fixture',stream:true});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8')) as Workflow;
    let w=await request<WorkflowRecord>('/workflows','POST',{graph});
    await request('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await request<WorkflowRecord>('/workflows/'+w.id);
    async function begin(scope:RunScope) {
      const plan=await request<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
      return request<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,approved:true,planHash:plan.hash,maxCalls:plan.calls});
    }
    async function send(r:Run,text:string) {
      const i=r.attempts.find(a=>a.status==='waiting_for_human')!.interaction!;
      await request('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+i.id,'POST',
        {action:'choose',id:'send',values:{text,recipients:'["assistant"]'}});
    }
    let r=await begin({mode:'workflow',usePins:false});
    r=await wait(r.id,'waiting_for_human',1);await send(r,'FIRST');
    r=await wait(r.id,'waiting_for_human',2);await send(r,'SECOND');
    for(let i=0;i<300 && !requests[1];i++) await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(requests.length,2);
    for(let i=0;i<300 && !instance.engine.liveReasoning(r.id)?.text.includes('TRANSIENT_REASONING_2');i++) await new Promise(resolve=>setTimeout(resolve,10));
    const transient=instance.engine.liveReasoning(r.id);
    assert.equal(transient?.text,'TRANSIENT_REASONING_2');
    await request('/runs/'+r.id+'/cancel','POST',{});
    const stopped=await wait(r.id,'cancelled');
    await new Promise(resolve=>setTimeout(resolve,400));
    assert.equal(lateAttempted,true);
    assert.deepEqual(instance.engine.liveReasoning(r.id),transient);
    assert.doesNotMatch(JSON.stringify(stopped),/TRANSIENT_REASONING|LATE_REASONING/);
    assert.deepEqual((await request<Run>('/runs/'+r.id)).attempts,stopped.attempts);
    assert.ok(stopped.attempts.some(a=>a.metrics?.status==='cancelled'));
    await instance.app.close();instance=createApp({directory});await listen();
    assert.deepEqual((await request<Run>('/runs/'+r.id)).attempts,stopped.attempts);
    const scope:RunScope={mode:'workflow',usePins:false,continueConversationFrom:r.id};
    r=await begin(scope);r=await wait(r.id,'waiting_for_human',1);await send(r,'CORRECTION');
    r=await wait(r.id,'waiting_for_human',2);
    const payload=JSON.stringify(requests[2]);
    for(const text of ['FIRST','ANSWER_1','SECOND','CORRECTION']) assert.ok(payload.includes(text),text);
    assert.doesNotMatch(payload,/UNCOMMITTED|LATE|TRANSIENT_REASONING/);
    await send(r,'FAILURE');r=await wait(r.id,'failed');
    const retry=await begin({mode:'workflow',usePins:false,continueConversationFrom:r.id,retryConversation:true});
    r=await wait(retry.id,'waiting_for_human',1);await send(r,'FAILURE');
    r=await wait(r.id,'waiting_for_human',2);
    assert.equal((JSON.stringify(requests[4]).match(/FAILURE/g) ?? []).length,1);
    assert.equal(requests.length,5);
    assert.equal(r.attempts.filter(a=>a.contextUsage).length,1);
    await request('/runs/'+r.id+'/cancel','POST',{});
    await wait(r.id,'cancelled');
  } finally {
    await instance.engine.stop();await instance.app.close();provider.closeAllConnections();
    await new Promise<void>(r=>provider.close(()=>r()));rmSync(directory,{recursive:true,force:true});
  }
});
