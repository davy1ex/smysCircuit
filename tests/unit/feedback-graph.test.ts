import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '@circuits/components';
import type {Workflow} from '@circuits/contracts';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';

const registry=createRegistry();
const node=(type:string,id:string,config:Record<string,unknown>={})=>({id,type,version:'1.0.0',label:id,position:{x:0,y:0},config});
const edge=(source:string,sourcePort:string,target:string,targetPort:string)=>({id:source+sourcePort+target+targetPort,source,sourcePort,target,targetPort,enabled:true,order:0});
function graph():Workflow {
  return {formatVersion:1,name:'Loop',viewport:{x:0,y:0,zoom:1},bindings:[],nodes:[
    node('core.structured-value','initial',{value:'{}'}),node('core.loop-state','state'),
    node('core.boolean','unused',{value:true}),node('core.field-extractor','field',{field:'done',type:'boolean'})
  ],edges:[edge('initial','value','state','initial'),edge('state','state','field','data')],
  loops:[{id:'loop',label:'Loop',members:['state','field'],stateNode:'state',stateSource:{nodeId:'state',port:'state'},
    condition:{nodeId:'field',port:'boolean'},maxIterations:5}]};
}
test('loop scopes are bounded, disjoint, typed and leave ordinary cycles invalid',()=>{
  const g=graph();
  assert.deepEqual(validateGraph(g,registry,true).order.filter(n=>['state','field'].includes(n.id)).map(n=>n.id),['state','field']);
  for(const mutate of [
    (v:Workflow)=>{v.loops![0]!.maxIterations=0;},
    (v:Workflow)=>{v.loops![0]!.condition={nodeId:'unused',port:'boolean'};},
    (v:Workflow)=>{v.loops![0]!.stateSource={nodeId:'field',port:'boolean'};},
    (v:Workflow)=>{v.loops!.push({...v.loops![0]!,id:'nested'});},
    (v:Workflow)=>{v.edges.push(edge('field','boolean','state','initial'));},
    (v:Workflow)=>{v.loops=[];},
    (v:Workflow)=>{v.loops![0]!.members.push('unused');}
  ]) {
    const bad=structuredClone(g);mutate(bad);
    assert.throws(()=>validateGraph(bad,registry,true));
  }
});
