import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {createApp} from '../../apps/server/src/app/server.ts';
import {summarizeInference,measuredCost,workflowWallMs} from '@circuits/contracts';
import type {Run,RunPlan,Provider,WorkflowRecord,InferenceMetrics} from '@circuits/contracts';

const price={inputPerMillion:2,outputPerMillion:8,currency:'USD',source:'Fixture'};
test('aggregate attempts once, preserve unknowns and separate currencies and wall time',()=>{
  const base:InferenceMetrics={providerId:'fixture',providerName:'Fixture',requestedModel:'test',status:'succeeded',
    startedAt:'2026-01-01T00:00:00Z',timingSource:'client',elapsedMs:1000,firstTokenMs:200,
    usage:{input:4,output:3,total:7,cached:2,reasoning:1},usageSource:'provider',usageComplete:true,price,cost:0.000032};
  const euro={...base,price:{...price,currency:'EUR'},cost:0.000032};
  const sum=summarizeInference([{metrics:base},{metrics:euro},{metrics:base},{}]);
  assert.equal(sum.total,21);
  assert.equal(sum.input,12);
  assert.equal(sum.output,9);
  assert.equal(sum.cached,6);
  assert.equal(sum.reasoning,3);
  assert.equal(workflowWallMs({startedAt:'2026-01-01T00:00:00Z',endedAt:'2026-01-01T00:00:01Z'}),1000);
  assert.equal(workflowWallMs({startedAt:'invalid',endedAt:'invalid'}),undefined);
  assert.equal(sum.elapsedMs,3000); // Sum of overlapping requests, not wall time.
  assert.deepEqual(sum.costs,{USD:0.000064,EUR:0.000032});
  const partial={...base,status:'cancelled' as const,usage:{output:1},cost:undefined};
  const incomplete=summarizeInference([{metrics:base},{metrics:partial},{request:{}}]);
  assert.equal(incomplete.calls,3);
  assert.equal(incomplete.total,undefined);
  assert.equal(incomplete.output,undefined);
  assert.equal(incomplete.costs,undefined);
  assert.equal(measuredCost(base.usage,undefined),undefined);
  assert.equal(measuredCost(base.usage,{...price,inputPerMillion:0,outputPerMillion:0}),0);
});

test('Stop freezes streamed evidence, rejects late chunks and survives restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'metrics-stop-'));
  let received=0;
  let late:ReturnType<typeof setTimeout>|undefined;
  const server=createServer((req,res)=>{
    req.resume();
    req.on('end',()=>{
      received++;
      res.writeHead(200,{'content-type':'text/event-stream'});
      const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n';
      res.write(frame({model:'fixture',choices:[{delta:{content:'partial'}}],
        usage:{prompt_tokens:4,completion_tokens:1,total_tokens:5,prompt_tokens_details:{cached_tokens:2}}}));
      res.write(frame({choices:[],usage:{prompt_tokens:4,completion_tokens:1,total_tokens:5,prompt_tokens_details:{cached_tokens:2}}}));
      // A server can attempt to send after the client has stopped.
      late=setTimeout(()=>{
        if(!res.destroyed) res.end(frame({choices:[{delta:{content:'late'},finish_reason:'stop'}],
          usage:{prompt_tokens:4,completion_tokens:9,total_tokens:13}})+'data: [DONE]\n\n');
      },500);
    });
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  let instance=createApp({directory});
  async function listen(){await instance.app.listen({host:'127.0.0.1',port:0});}
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const base='http://127.0.0.1:'+(instance.app.server.address() as AddressInfo).port;
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,path+' '+r.status); return await r.json() as T;
  }
  async function wait(id:string,predicate:(r:Run)=>boolean) {
    for(let i=0;i<200;i++){
      const r=await req<Run>('/runs/'+id);
      if(predicate(r)) return r;
      await new Promise(resolve=>setTimeout(resolve,5));
    }
    throw new Error('Timed out waiting for fixture');
  }
  try {
    await listen();
    const endpoint='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1';
    const p=await req<Provider>('/providers','POST',{alias:'fixture',endpoint,model:'fixture',stream:true,price});
    const w=(await req<WorkflowRecord[]>('/workflows'))[0]!;
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const run=await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    await wait(run.id,r=>r.attempts.some(a=>a.metrics?.usage?.total===5 && a.metrics.firstTokenMs!==undefined));
    await req('/runs/'+run.id+'/cancel','POST',{});
    const stopped=await wait(run.id,r=>r.status==='cancelled');
    await new Promise(r=>setTimeout(r,550));
    const a=stopped.attempts.find(a=>a.metrics)!;
    assert.equal(a.metrics?.status,'cancelled');
    assert.equal(a.metrics?.usage?.total,5);
    assert.ok(a.metrics!.elapsedMs!>=a.metrics!.firstTokenMs!);
    assert.equal(a.metrics?.cost,0.000016);
    assert.equal(summarizeInference(stopped.attempts).total,undefined);
    assert.equal(summarizeInference(stopped.attempts).costs,undefined);
    assert.equal(a.outputs,undefined);
    assert.equal(received,1);
    const events=instance.store.db.prepare('SELECT body FROM events WHERE run_id=? ORDER BY seq').all(run.id) as {body:string}[];
    const parsed=events.map(e=>JSON.parse(e.body) as {type:string;data:Record<string,unknown>});
    assert.equal(parsed.filter(e=>e.type==='inference.measured').length,1);
    assert.equal(parsed.filter(e=>e.type==='run.terminal').length,1);
    assert.deepEqual((await req<Run>('/runs/'+run.id)).attempts,stopped.attempts);
    if(process.env.CAPTURE_C007_TRACE) writeFileSync('docs/examples/c007-1-fixture-trace.json',JSON.stringify({
      fixture:'Loopback streaming cancellation',expected:{calls:1,input:4,output:1,total:5,cached:2,costUSD:0.000016,terminalEvents:1},
      observed:{metrics:{...a.metrics,providerId:'fixture-provider',startedAt:'redacted'},summary:summarizeInference(stopped.attempts),terminalEvents:parsed.filter(e=>e.type==='run.terminal').length,
        measurementEvents:parsed.filter(e=>e.type==='inference.measured').length}
    },null,2)+'\n');
    await instance.app.close();
    instance=createApp({directory});await listen();
    assert.deepEqual((await req<Run>('/runs/'+run.id)).attempts,stopped.attempts);
  } finally {
    if(late) clearTimeout(late);
    await instance.app.close();server.closeAllConnections();
    await new Promise<void>(r=>server.close(()=>r()));rmSync(directory,{recursive:true,force:true});
  }
});
