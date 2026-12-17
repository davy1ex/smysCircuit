import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Store } from '../../apps/server/src/shared/store.ts';
import { SafeError } from '../../apps/server/src/shared/errors.ts';
import { Providers } from '../../apps/server/src/modules/providers/infrastructure/provider.ts';
import type { RuntimeClock } from '../../apps/server/src/modules/providers/infrastructure/runtime-limits.ts';

class ManualClock implements RuntimeClock {
  time=0;
  count=0;
  timers=new Map<number,{at:number;fn:()=>void}>();
  now=()=>this.time;
  set=(fn:()=>void,ms:number)=>{const id=++this.count;this.timers.set(id,{at:this.time+ms,fn});return id;};
  clear=(id:unknown)=>{this.timers.delete(id as number);};
  advance(ms:number) {
    const end=this.time+ms;
    for(;;) {
      const next=[...this.timers.entries()].filter(([,t])=>t.at<=end).sort((a,b)=>a[1].at-b[1].at || a[0]-b[0])[0];
      if(!next) break;
      this.time=next[1].at;this.timers.delete(next[0]);next[1].fn();
    }
    this.time=end;
  }
}
async function until(check:()=>boolean) {
  for(let i=0;i<400;i++) {if(check()) return;await new Promise(r=>setTimeout(r,5));}
  throw new Error('Condition did not become true');
}
const frame=(value:unknown)=>'data: '+JSON.stringify(value)+'\n\n';
const delta=(content:string)=>frame({choices:[{delta:{content}}]});
const finish=()=>frame({choices:[{delta:{},finish_reason:'stop'}]})+'data: [DONE]\n\n';

async function setup() {
  const directory=mkdtempSync(join(tmpdir(),'provider-limits-'));
  const store=new Store(directory);
  const clock=new ManualClock();
  const providers=new Providers(store,undefined,clock);
  const calls:{res:ServerResponse;body:Record<string,unknown>;closed:boolean}[]=[];
  const server=createServer((req,res)=>{
    const chunks:Buffer[]=[];
    req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      const call={res,body:JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>,closed:false};
      calls.push(call);res.on('close',()=>{call.closed=true;});
      res.writeHead(200,{'content-type':'text/event-stream'});res.flushHeaders();
    });
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const endpoint='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1';
  const save=(alias:string,requestDeadlineSeconds:number,streamInactivitySeconds:number,maxOutputTokens?:number)=>
    providers.save({alias,endpoint,model:'fixture',stream:true,runtimeLimits:{requestDeadlineSeconds,streamInactivitySeconds,...(maxOutputTokens?{maxOutputTokens}:{})}});
  function infer(p:ReturnType<typeof save>,signal=new AbortController().signal) {
    const deltas:string[]=[];
    const sent:import('@circuits/contracts').RequestRuntimeEvidence[]=[];
    const result=providers.infer(p,'','question',signal,s=>deltas.push(s),()=>{},(_payload,runtime)=>sent.push(runtime))
      .then(value=>({value,error:undefined}),error=>({value:undefined,error:error as SafeError}));
    return {result,deltas,sent};
  }
  return {clock,providers,store,save,infer,calls,async close(){
    server.closeAllConnections();
    await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));store.close();rmSync(directory,{recursive:true,force:true});
  }};
}

test('stream can complete beyond 60 seconds with real content and reasoning progress',async()=>{
  const s=await setup();
  try {
    const p=s.save('long',300,120,2048);
    const run=s.infer(p);
    await until(()=>s.calls.length===1);
    const call=s.calls[0]!;
    assert.equal(call.body.max_tokens,2048);
    s.clock.advance(90000);
    call.res.write(frame({choices:[{delta:{reasoning_content:'private reasoning'}}]}));
    await until(()=>s.clock.count===3);
    s.clock.advance(90000);
    call.res.write(delta('Answer'));
    await until(()=>run.deltas.length===1);
    call.res.end(finish());
    const result=await run.result;
    assert.deepEqual(result,{value:'Answer',error:undefined});
    assert.equal(s.clock.timers.size,0);
    if(process.env.CAPTURE_C00353) writeFileSync('docs/images/c003-5-3-stream-evidence.json',JSON.stringify({
      fixture:'Loopback HTTP with a manually advanced clock',elapsedVirtualMs:s.clock.time,
      runtimeLimits:p.runtimeLimits,request:call.body,result:result.value,deltas:run.deltas,
      timersRemaining:s.clock.timers.size
    },null,2)+'\n');
  } finally {await s.close();}
});

test('large incremental reasoning streams remain bounded without counting framing as visible output',async()=>{
  const s=await setup();
  try {
    const run=s.infer(s.save('large',600,180));
    await until(()=>s.calls.length===1);
    const call=s.calls[0]!;
    const reasoning=frame({choices:[{delta:{reasoning_content:'r'.repeat(2048)}}]});
    call.res.write(reasoning.repeat(800));
    call.res.write(delta('Answer'));call.res.end(finish());
    assert.equal((await run.result).value,'Answer');
    assert.deepEqual(run.deltas,['Answer']);
    assert.deepEqual(run.sent[0],{requestDeadlineMs:600000,streamInactivityMs:180000,
      maxResponseBytes:16*1024*1024,maxFrameBytes:1024*1024,maxOutputBytes:256*1024});
    assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('oversized streams and frames stop with explicit transport diagnostics',async()=>{
  const s=await setup();
  try {
    const first=s.infer(s.save('frame',600,180));
    await until(()=>s.calls.length===1);
    s.calls[0]!.res.write(':'.repeat(1024*1024+2));
    const a=await first.result;
    assert.equal(a.error?.code,'STREAM_LIMIT');assert.equal(a.error?.diagnostic?.limitBytes,1024*1024);
    const second=s.infer(s.save('total',600,180));
    await until(()=>s.calls.length===2);
    s.calls[1]!.res.write((': '+'x'.repeat(1020)+'\n\n').repeat(17000));
    const b=await second.result;
    assert.equal(b.error?.code,'STREAM_LIMIT');assert.equal(b.error?.diagnostic?.limitBytes,16*1024*1024);
    assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('saved profile changes apply to later calls and stale snapshots are rejected',async()=>{
  const s=await setup();
  try {
    const old=s.save('updated',60,60);
    const updated=s.providers.save({alias:old.alias,endpoint:old.endpoint,model:old.model,stream:true,
      runtimeLimits:{requestDeadlineSeconds:600,streamInactivitySeconds:180}},old.id);
    const stale=s.infer(old);
    assert.equal((await stale.result).error?.code,'STALE');
    const next=s.infer(updated);
    await until(()=>s.calls.length===1);
    assert.equal(next.sent[0]?.requestDeadlineMs,600000);
    s.clock.advance(90000);
    s.calls[0]!.res.end(delta('Done')+finish());
    assert.equal((await next.result).value,'Done');
  } finally {await s.close();}
});

test('progress resets inactivity but cannot extend the hard deadline',async()=>{
  const s=await setup();
  try {
    const run=s.infer(s.save('hard',3,2));
    await until(()=>s.calls.length===1);
    const call=s.calls[0]!;
    assert.equal(call.body.max_tokens,undefined);
    s.clock.advance(1000);call.res.write(delta('A'));await until(()=>run.deltas.length===1);
    s.clock.advance(1000);call.res.write(delta('B'));await until(()=>run.deltas.length===2);
    s.clock.advance(1000);
    const {error}=await run.result;
    assert.equal(error?.code,'REQUEST_DEADLINE');assert.equal(error?.diagnostic?.timeoutMs,3000);
    assert.equal(error?.diagnostic?.elapsedMs,3000);assert.deepEqual(run.deltas,['A','B']);
    await until(()=>call.closed);assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('keepalives, empty deltas and usage do not postpone first response or inactivity',async()=>{
  const s=await setup();
  try {
    const first=s.infer(s.save('idle',300,2));
    await until(()=>s.calls.length===1);
    s.clock.advance(1000);
    s.calls[0]!.res.write(': keepalive\n\n'+frame({choices:[{delta:{role:'assistant'}}]})+frame({choices:[],usage:{total_tokens:1}}));
    s.clock.advance(1000);
    const a=await first.result;
    assert.equal(a.error?.code,'STREAM_INACTIVITY');assert.equal(a.error?.diagnostic?.phase,'first-response');
    await until(()=>s.calls[0]!.closed);
    const second=s.infer(s.save('idle2',300,2));
    await until(()=>s.calls.length===2);
    s.calls[1]!.res.write(delta('Partial'));await until(()=>second.deltas.length===1);
    s.clock.advance(1500);s.calls[1]!.res.write(': ping\n\n');
    s.clock.advance(500);
    const b=await second.result;
    assert.equal(b.error?.code,'STREAM_INACTIVITY');assert.equal(b.error?.diagnostic?.phase,'streaming');
    assert.deepEqual(second.deltas,['Partial']);await until(()=>s.calls[1]!.closed);
    assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('operator cancellation aborts the socket and clears both timers',async()=>{
  const s=await setup();
  try {
    const controller=new AbortController();
    const run=s.infer(s.save('stop',300,120),controller.signal);
    await until(()=>s.calls.length===1);
    s.calls[0]!.res.write(delta('Partial'));await until(()=>run.deltas.length===1);
    controller.abort();
    assert.equal((await run.result).error?.code,'CANCELLED');
    await until(()=>s.calls[0]!.closed);assert.equal(s.clock.timers.size,0);
    const alreadyStopped=s.infer(s.save('stopped',300,120),controller.signal);
    assert.equal((await alreadyStopped.result).error?.code,'CANCELLED');
    assert.equal(s.calls.length,1);assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('active workflow budget is distinguished from operator cancellation',async()=>{
  const s=await setup();
  try {
    const controller=new AbortController();
    const run=s.infer(s.save('budget',600,180),controller.signal);
    await until(()=>s.calls.length===1);
    s.calls[0]!.res.write(delta('Partial'));await until(()=>run.deltas.length===1);
    controller.abort(new SafeError('LIMIT','Active execution duration exhausted'));
    const {error}=await run.result;
    assert.equal(error?.code,'ACTIVE_BUDGET');
    assert.equal(error?.diagnostic?.requestRuntime?.requestDeadlineMs,600000);
    await until(()=>s.calls[0]!.closed);
    assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('each call uses its own profile limits and a fresh deadline',async()=>{
  const s=await setup();
  try {
    const short=s.save('short',2,1), long=s.save('long',300,120);
    const first=s.infer(short);
    await until(()=>s.calls.length===1);
    s.clock.advance(1000);
    assert.equal((await first.result).error?.code,'STREAM_INACTIVITY');
    const second=s.infer(long);
    await until(()=>s.calls.length===2);
    s.clock.advance(90000);
    s.calls[1]!.res.write(delta('Independent'));await until(()=>second.deltas.length===1);
    s.calls[1]!.res.end(finish());
    assert.equal((await second.result).value,'Independent');
    assert.equal(s.clock.timers.size,0);
  } finally {await s.close();}
});

test('legacy provider migration, independent settings, validation and restart persistence',()=>{
  const directory=mkdtempSync(join(tmpdir(),'provider-migration-'));
  const db=new DatabaseSync(join(directory,'circuits.sqlite'));
  db.exec("CREATE TABLE providers (id TEXT PRIMARY KEY, alias TEXT UNIQUE NOT NULL, endpoint TEXT NOT NULL, model TEXT NOT NULL, stream INTEGER NOT NULL, revision INTEGER NOT NULL, secret TEXT); INSERT INTO providers VALUES ('old','old','http://127.0.0.1:1234/v1','model',1,7,NULL);");
  db.close();
  // Existing vault keys are required for an existing database.
  writeFileSync(join(directory,'vault.key'),Buffer.alloc(32,1),{mode:0o600});
  let store=new Store(directory);
  try {
    let providers=new Providers(store);
    assert.deepEqual(providers.row('old').revision,7);
    assert.deepEqual(providers.list()[0]!.runtimeLimits,{requestDeadlineSeconds:60,streamInactivitySeconds:60});
    const old=providers.list()[0]!;
    const updated=providers.save({alias:old.alias,endpoint:old.endpoint,model:old.model,stream:true,
      runtimeLimits:{requestDeadlineSeconds:300,streamInactivitySeconds:120,maxOutputTokens:4096}},old.id);
    const other=providers.save({alias:'other',endpoint:old.endpoint,model:'other',stream:false});
    assert.equal(other.runtimeLimits.requestDeadlineSeconds,60);
    for(const limits of [{requestDeadlineSeconds:0},{streamInactivitySeconds:3601},{maxOutputTokens:0},{maxOutputTokens:131073},{requestDeadlineSeconds:1.5}]) {
      assert.throws(()=>providers.save({alias:'bad',endpoint:old.endpoint,model:'m',stream:true,runtimeLimits:limits}));
    }
    store.close();store=new Store(directory);providers=new Providers(store);
    assert.deepEqual(providers.list().find(p=>p.id===updated.id)?.runtimeLimits,updated.runtimeLimits);
    const legacyUpdate=providers.save({alias:old.alias,endpoint:old.endpoint,model:old.model,stream:true},old.id);
    assert.deepEqual(legacyUpdate.runtimeLimits,updated.runtimeLimits);
  } finally {store.close();rmSync(directory,{recursive:true,force:true});}
});

test('managed environment profile validates and exposes its configured limits',()=>{
  const directory=mkdtempSync(join(tmpdir(),'provider-env-limits-'));
  const names=['CIRCUITS_PROVIDER_ENDPOINT','CIRCUITS_PROVIDER_MODEL','CIRCUITS_PROVIDER_KEY',
    'CIRCUITS_PROVIDER_REQUEST_DEADLINE_SECONDS','CIRCUITS_PROVIDER_STREAM_INACTIVITY_SECONDS','CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const store=new Store(directory);
  try {
    for(const name of names) delete process.env[name];
    process.env.CIRCUITS_PROVIDER_ENDPOINT='http://127.0.0.1:1234/v1';
    process.env.CIRCUITS_PROVIDER_MODEL='fixture';
    process.env.CIRCUITS_PROVIDER_REQUEST_DEADLINE_SECONDS='300';
    process.env.CIRCUITS_PROVIDER_STREAM_INACTIVITY_SECONDS='120';
    process.env.CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS='1024';
    const managed=new Providers(store).list()[0]!;
    assert.equal(managed.managed,true);
    assert.deepEqual(managed.runtimeLimits,{requestDeadlineSeconds:300,streamInactivitySeconds:120,maxOutputTokens:1024});
    process.env.CIRCUITS_PROVIDER_MAX_OUTPUT_TOKENS='0';
    assert.throws(()=>new Providers(store),/Invalid environment provider runtime limits/);
  } finally {
    for(const name of names) {const value=previous[name];if(value===undefined) delete process.env[name];else process.env[name]=value;}
    store.close();rmSync(directory,{recursive:true,force:true});
  }
});
