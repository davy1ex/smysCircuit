import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import type {AddressInfo} from 'node:net';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Run,RunPlan,WorkflowRecord,Provider,HumanProfile} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('server shutdown and restart preserves the real interlock and does not repeat inference',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-restart-'));
  const socket=createServer();
  await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));
  const port=(socket.address() as AddressInfo).port;
  await new Promise<void>((r,j)=>socket.close(e=>e?j(e):r()));
  const base='http://127.0.0.1:'+port;
  const f=await fixture('json',['Overexpanded task','Discussion result']);
  let child:ReturnType<typeof spawn>|undefined;
  async function boot() {
    child=spawn(process.execPath,['--import','tsx','apps/server/src/app/main.ts'],{
      env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory},stdio:['ignore','pipe','pipe']
    });
    const processHandle=child;
    await new Promise<void>((resolve,reject)=>{
      let output='';
      const timer=setTimeout(()=>reject(new Error('Server startup timed out: '+output)),10000);
      processHandle.stdout!.on('data',chunk=>{
        output+=String(chunk);
        if(output.includes('SMYS Circuits listening')) {clearTimeout(timer);resolve();}
      });
      processHandle.stderr!.on('data',chunk=>{output+=String(chunk);});
      processHandle.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code+': '+output));});
    });
  }
  async function shutdown() {
    if(!child || child.exitCode!==null) return;
    const c=child;
    await new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>{c.kill('SIGKILL');reject(new Error('Server shutdown timed out'));},10000);
      c.once('exit',code=>{clearTimeout(timer);if(code===0) resolve();else reject(new Error('Exit '+code));});
      c.kill('SIGTERM');
    });
    child=undefined;
  }
  async function req<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  try {
    await boot();
    const p=await req<Provider>('/providers','POST',{alias:'restart-fixture',endpoint:f.endpoint,model:'fixture',stream:false});
    const graph=await req<WorkflowRecord['definition']>('/examples/human-interlock');
    const w=await req<WorkflowRecord>('/workflows','POST',{graph});
    await req('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    const saved=await req<WorkflowRecord>('/workflows/'+w.id);
    const plan=await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{});
    const started=await req<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:saved.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls});
    async function wait(status:string) {
      for(let n=0;n<200;n++) {
        const run=await req<Run>('/runs/'+started.id);
        if(run.status===status) return run;
        await new Promise(r=>setTimeout(r,15));
      }
      throw new Error('Did not reach '+status);
    }
    const waiting=await wait('waiting_for_human');
    const interaction=waiting.attempts.find(a=>a.nodeId==='gate')!.interaction!;
    assert.equal(f.requests.length,1);
    const changed=structuredClone(saved.definition);
    changed.nodes.find(n=>n.id==='input')!.config.text='A different request for the next run.';
    const edited=await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:changed});
    const profile=await req<HumanProfile>('/knowledge/profiles','POST',{name:'Fictional restart profile'});
    const editedProfile=await req<HumanProfile>('/knowledge/profiles/'+profile.id,'PUT',{revision:profile.revision,
      profile:{name:profile.name,sections:profile.sections.map((s,i)=>i===0?{...s,content:'Fictional restart evidence'}:s)}});
    await shutdown();await boot();
    const restoredProfiles=await req<HumanProfile[]>('/knowledge/profiles');
    assert.deepEqual(restoredProfiles.find(p=>p.id===profile.id),editedProfile);
    if(process.env.CAPTURE_C0041) writeFileSync('docs/images/knowledge/restart-evidence.json',JSON.stringify({
      note:'Isolated server process restart with a fictional profile and loopback provider fixture.',
      profileId:profile.id,revisionBefore:editedProfile.revision,
      revisionAfter:restoredProfiles.find(p=>p.id===profile.id)?.revision,
      contentPreserved:restoredProfiles.find(p=>p.id===profile.id)?.sections[0]?.content==='Fictional restart evidence',
      providerCallsBeforeResume:f.requests.length
    },null,2));
    const restored=await wait('waiting_for_human');
    assert.equal(restored.attempts.find(a=>a.nodeId==='gate')!.interaction!.id,interaction.id);
    assert.equal(f.requests.length,1);
    await req('/workflows/'+w.id+'/runs/'+started.id+'/interactions/'+interaction.id,'POST',{action:'edit',value:'Discuss alternatives only.'});
    const done=await wait('succeeded');
    assert.equal(f.requests.length,2);
    assert.equal(done.revision,saved.revision);
    assert.equal(done.attempts.find(a=>a.nodeId==='decoder')!.inputs.input![0]!.value,"Let's discuss an idea for an application.");
    assert.equal(done.attempts.find(a=>a.nodeId==='executor')!.inputs.input![0]!.value,'Discuss alternatives only.');
    assert.equal((f.requests[1]!.body.messages as {content:string}[]).at(-1)!.content,'Discuss alternatives only.');
    const portable=await req<WorkflowRecord>('/workflows','POST',{graph:edited.definition});
    assert.notEqual(portable.id,w.id);
    assert.deepEqual(await req('/workflows/'+portable.id+'/runs'),[]);
    assert.deepEqual(await req('/workflows/'+portable.id+'/provider-bindings'),{});
    assert.ok(!JSON.stringify(portable.definition).includes('Discuss alternatives only.'));
    const brain=await req<WorkflowRecord['definition']>('/examples/brain-gym');
    const brainCopy=await req<WorkflowRecord>('/workflows','POST',{graph:brain});
    assert.deepEqual(brainCopy.definition,brain);
    assert.deepEqual(await req('/workflows/'+brainCopy.id+'/runs'),[]);
    assert.equal(f.requests.length,2);
    const graphAfter=structuredClone(edited.definition);
    const edge=graphAfter.edges.find(e=>e.id==='e3')!;
    edge.source='decoder';edge.sourcePort='response';
    await req('/workflows/'+w.id,'PUT',{revision:edited.revision,graph:graphAfter});
    async function status(path:string,body:unknown,method='POST') {
      return (await fetch(base+'/api'+path,{method,headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(body)})).status;
    }
    assert.equal(await status('/workflows/'+w.id+'/plan',{scope:{mode:'replay',nodeId:'executor',runId:done.id}}),422);
    assert.equal(await status('/workflows/'+w.id+'/pins/executor',{runId:done.id},'PUT'),422);
    assert.equal(await status('/workflows/'+w.id+'/pins/gate',{runId:done.id},'PUT'),422);
  } finally {await shutdown();await f.close();rmSync(directory,{recursive:true,force:true});}
});
