import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import {z} from 'zod';
import {createRegistry} from '@circuits/components';
import type {Run,RunPlan,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('upgrading a C002 database adds interactions and an editable decoder without replacing workflows',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-upgrade-'));
  let server=createApp({directory});
  try {
    await server.app.ready();
    const original=server.store.db.prepare('SELECT * FROM workflows').all();
    server.store.db.exec("DROP TABLE interactions; DELETE FROM migrations WHERE version IN (4,5); DELETE FROM prompts WHERE id='seed-task-decoder'; UPDATE prompts SET content='Clarify the requested task, desired outcome, constraints and open questions.' WHERE id='builtin-task-decoder';");
    await server.app.close();
    server=createApp({directory});await server.app.ready();
    assert.deepEqual(server.store.db.prepare('SELECT * FROM workflows').all(),original);
    assert.ok(server.store.db.prepare('SELECT version FROM migrations WHERE version=4').get());
    assert.ok(server.store.db.prepare("SELECT id FROM prompts WHERE id='seed-task-decoder' AND builtin=0").get());
    server.store.db.prepare("UPDATE prompts SET content='My edited preset' WHERE id='seed-task-decoder'").run();
    await server.app.close();
    server=createApp({directory});await server.app.ready();
    const row=server.store.db.prepare("SELECT content FROM prompts WHERE id='seed-task-decoder'").get() as {content:string};
    assert.equal(row.content,'My edited preset');
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('durable generic suspension resumes the frozen snapshot once without repeating upstream',async()=>{
  let upstream=0,downstream=0;
  const registry=createRegistry();
  const common={version:'1.0.0',category:'Tests',description:'Test component',defaults:{},fields:[],capabilities:[],configSchema:{type:'object',additionalProperties:false}};
  registry.register({manifest:{...common,typeId:'test.source',label:'Source',behavior:'pure',inputs:[],outputs:[{id:'text',type:'text'}]},
    config:z.object({}).strict(),async execute(){upstream++;return {text:{type:'text',value:'original proposal'}};}});
  registry.register({manifest:{...common,typeId:'test.gate',label:'Gate',behavior:'human',inputs:[{id:'input',type:'text',required:true}],outputs:[{id:'text',type:'text'}]},
    config:z.object({}).strict(),async execute(){throw new Error('Use interaction');},
    async requestInteraction(ctx){return {kind:'human',mode:'review',value:ctx.inputs.input![0]!};},
    async resume(_ctx,request,action){return {text:{type:'text',value:action.action==='edit'?action.value:request.value.value}};}});
  registry.register({manifest:{...common,typeId:'test.sink',label:'Downstream',behavior:'pure',inputs:[{id:'input',type:'text',required:true}],outputs:[]},
    config:z.object({}).strict(),async execute(ctx){downstream++;assert.equal(ctx.inputs.input![0]!.value,'edited proposal');return {};}});
  const directory=mkdtempSync(join(tmpdir(),'circuits-interlock-'));
  let server=createApp({directory,registry}),base='';
  async function listen(){await server.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;}
  async function req<T>(path:string,method='GET',body?:unknown) {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    return {status:res.status,data:await res.json() as T};
  }
  async function wait(id:string,status:string) {
    for(let i=0;i<200;i++){const r=(await req<Run>('/runs/'+id)).data;if(r.status===status)return r;await new Promise(r=>setTimeout(r,10));}
    throw new Error('State not reached: '+status);
  }
  try {
    await listen();
    const w=(await req<WorkflowRecord[]>('/workflows')).data[0]!;
    const node=(id:string,type:string)=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config:{}});
    const graph={...w.definition,nodes:[node('source','test.source'),node('gate','test.gate'),node('sink','test.sink')],
      edges:[{id:'a',source:'source',sourcePort:'text',target:'gate',targetPort:'input',enabled:true,order:0},{id:'b',source:'gate',sourcePort:'text',target:'sink',targetPort:'input',enabled:true,order:0}],bindings:[]};
    const saved=(await req<WorkflowRecord>('/workflows/'+w.id,'PUT',{revision:w.revision,graph})).data;
    const plan=(await req<RunPlan>('/workflows/'+w.id+'/plan','POST',{})).data;
    const run=(await req<Run>('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:0,mode:'configured',revision:saved.revision})).data;
    const pending=await wait(run.id,'waiting_for_human');
    const interaction=pending.attempts[1]!.interaction!;
    assert.equal(upstream,1);assert.equal(downstream,0);assert.equal(pending.attempts[1]!.outputs,undefined);
    assert.equal(pending.attempts[2]!.status,'queued');
    assert.equal((await req('/workflows/'+w.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:0,mode:'configured',revision:saved.revision})).status,409);
    const editedGraph=structuredClone(graph);editedGraph.nodes[0]!.label='Changed after pause';
    await req('/workflows/'+w.id,'PUT',{revision:saved.revision,graph:editedGraph});
    await server.app.close();server=createApp({directory,registry});await listen();
    assert.equal((await req<Run>('/runs/'+run.id)).data.status,'waiting_for_human');
    const path='/workflows/'+w.id+'/runs/'+run.id+'/interactions/'+interaction.id;
    assert.equal((await req(path.replace(w.id,'wrong'),'POST',{action:'edit',value:'edited proposal'})).status,409);
    assert.equal((await req(path,'POST',{action:'submit',value:'bad'})).status,422);
    const results=await Promise.all([req(path,'POST',{action:'edit',value:'edited proposal'}),req(path,'POST',{action:'edit',value:'duplicate'})]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
    const done=await wait(run.id,'succeeded');
    assert.equal(done.revision,saved.revision);assert.equal(upstream,1);assert.equal(downstream,1);
    assert.equal(done.attempts[1]!.interaction?.request.value.value,'original proposal');
    assert.equal(done.attempts[2]!.inputs.input![0]!.value,'edited proposal');
    assert.equal((await req(path,'POST',{action:'approve'})).status,409);
    const partial=await req('/workflows/'+w.id+'/plan','POST',{scope:{mode:'node',nodeId:'sink',runId:run.id}});
    assert.equal(partial.status,422);
  } finally {await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
