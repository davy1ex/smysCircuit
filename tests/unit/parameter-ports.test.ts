import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry,samplingComponent,inferenceSettingsComponent} from '@circuits/components';
import {NUMBER,BOOLEAN,manifestForNode,resolveGeneration} from '@circuits/contracts';
import type {Workflow} from '@circuits/contracts';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';
import {copyFragment,parseFragment,pasteFragment} from '../../apps/web/src/features/graph-clipboard/index.ts';

const registry=createRegistry();
function graph():Workflow {
  return {formatVersion:1,name:'Parameters',viewport:{x:0,y:0,zoom:1},bindings:[],nodes:[
    {id:'n',type:'core.number',version:'1.0.0',label:'Number',position:{x:0,y:0},config:{value:0}},
    {id:'s',type:'core.sampling',version:'1.0.0',label:'Sampling',position:{x:300,y:0},config:{settings:{temperature:0.5}},exposedInputs:['param.temperature']}
  ],edges:[{id:'e',source:'n',sourcePort:'number',target:'s',targetPort:'param.temperature',enabled:true,order:0}]};
}
test('exposed ports are declared, typed, portable and removed when hidden',()=>{
  const g=graph();
  assert.equal(manifestForNode(samplingComponent.manifest,g.nodes[1]!).inputs[0]?.type,NUMBER);
  assert.doesNotThrow(()=>validateGraph(g,registry,true));
  assert.throws(()=>validateGraph({...g,nodes:[g.nodes[0],{...g.nodes[1],exposedInputs:[]}]},registry,true),/Incompatible/);
  assert.throws(()=>validateGraph({...g,nodes:[g.nodes[0],{...g.nodes[1],exposedInputs:['param.nope']}]},registry,true),/exposed/);
  assert.throws(()=>validateGraph({...g,edges:[{...g.edges[0],sourcePort:'boolean'}]},registry,true),/Incompatible/);
  const fragment=parseFragment(copyFragment(g,['n','s']),registry.catalog(),registry.types.catalog());
  let i=0;
  const pasted=pasteFragment(fragment,g,registry.catalog(),true,{x:20,y:20},()=>String(++i));
  assert.deepEqual(pasted.nodes[1]?.exposedInputs,['param.temperature']);
  assert.equal(pasted.edges[0]?.targetPort,'param.temperature');
});
test('receiving settings validate connected values and retain local fallback',async()=>{
  const ctx={config:{settings:{temperature:0.5}},signal:new AbortController().signal,services:{}};
  const connected=await samplingComponent.execute({...ctx,inputs:{'param.temperature':[{type:NUMBER,value:0}]}});
  assert.deepEqual(connected.sampling?.value,{temperature:0});
  assert.deepEqual((await samplingComponent.execute({...ctx,inputs:{}})).sampling?.value,{temperature:0.5});
  await assert.rejects(samplingComponent.execute({...ctx,inputs:{'param.top_k':[{type:NUMBER,value:1.5}]}}),/top_k/);
  const options=await inferenceSettingsComponent.execute({...ctx,config:{settings:{}},
    inputs:{'param.include_stop_str_in_output':[{type:BOOLEAN,value:false}]}});
  assert.deepEqual(options.options?.value,{include_stop_str_in_output:false});
  assert.equal(resolveGeneration({dialect:'vllm',connected:{options:options.options?.value}}).apiFields.include_stop_str_in_output,false);
});
