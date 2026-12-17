import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {z} from 'zod';
import {createRegistry} from '@circuits/components';
import {BOOLEAN,STRUCTURED} from '@circuits/contracts';
import type {WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('stop can interrupt between pure iterations and active duration is bounded',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'feedback-stop-'));
  const registry=createRegistry();
  let stop=()=>{};
  registry.register({
    manifest:{typeId:'test.feedback',version:'1.0.0',label:'Feedback',category:'Tests',description:'Test boundary',
      behavior:'pure',capabilities:[],fields:[],defaults:{},configSchema:{type:'object'},
      inputs:[{id:'state',type:STRUCTURED,required:true}],outputs:[{id:'state',type:STRUCTURED},{id:'done',type:BOOLEAN}]},
    config:z.object({}).strict(),
    async execute(ctx) {
      if(ctx.iteration===1) setImmediate(()=>stop());
      return {state:{type:STRUCTURED,value:ctx.inputs.state![0]!.value},done:{type:BOOLEAN,value:false}};
    }
  });
  const server=createApp({directory,registry});
  const node=(type:string,id:string,config:Record<string,unknown>={})=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
  const w:WorkflowRecord={id:'test',revision:1,definition:{
    formatVersion:1,name:'Stop test',viewport:{x:0,y:0,zoom:1},bindings:[],nodes:[
      node('core.structured-value','initial',{value:'{}'}),node('core.loop-state','state'),node('test.feedback','body')
    ],edges:[
      {id:'a',source:'initial',sourcePort:'value',target:'state',targetPort:'initial',enabled:true,order:0},
      {id:'b',source:'state',sourcePort:'state',target:'body',targetPort:'state',enabled:true,order:0}
    ],loops:[{id:'loop',label:'Loop',members:['state','body'],stateNode:'state',
      stateSource:{nodeId:'body',port:'state'},condition:{nodeId:'body',port:'done'},maxIterations:5}]
  }};
  try {
    await server.app.ready();
    const plan=server.engine.plan(w);
    const run=server.engine.start(w,{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    stop=()=>{server.engine.cancel(run.id);};
    for(let i=0;i<300 && server.engine.get(run.id).status!=='cancelled';i++) await new Promise(r=>setTimeout(r,10));
    const stopped=server.engine.get(run.id);
    assert.equal(stopped.status,'cancelled');assert.equal(stopped.loops?.loop?.iteration,1);
    assert.equal(stopped.attempts.filter(a=>a.nodeId==='body').length,1);
  } finally {await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('active duration aborts a cooperative component with a limited outcome',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'feedback-duration-'));
  const registry=createRegistry();
  registry.register({
    manifest:{typeId:'test.wait',version:'1.0.0',label:'Wait',category:'Tests',description:'Wait for abort',
      behavior:'pure',capabilities:[],fields:[],defaults:{},configSchema:{type:'object'},inputs:[],outputs:[]},
    config:z.object({}).strict(),
    async execute(ctx) {
      await new Promise<void>((_resolve,reject)=>{
        if(ctx.signal.aborted) {reject(ctx.signal.reason);return;}
        ctx.signal.addEventListener('abort',()=>reject(ctx.signal.reason),{once:true});
      });
      return {};
    }
  });
  const server=createApp({directory,registry});
  const w:WorkflowRecord={id:'duration',revision:1,definition:{formatVersion:1,name:'Duration',
    viewport:{x:0,y:0,zoom:1},bindings:[],budget:{maxModelCalls:1,activeSeconds:1},
    nodes:[{id:'wait',type:'test.wait',version:'1.0.0',label:'Wait',position:{x:0,y:0},config:{}}],edges:[]}};
  try {
    await server.app.ready();
    const plan=server.engine.plan(w);
    const run=server.engine.start(w,{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'});
    for(let i=0;i<300 && !['limited','failed'].includes(server.engine.get(run.id).status);i++) await new Promise(r=>setTimeout(r,10));
    const ended=server.engine.get(run.id);
    assert.equal(ended.status,'limited');assert.equal(ended.termination,'budget_exhausted');
    assert.match(ended.error ?? '',/duration exhausted/);
  } finally {await server.engine.stop();await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
