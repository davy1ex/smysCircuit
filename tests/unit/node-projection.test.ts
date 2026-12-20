import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRegistry} from '../../packages/components/src/index.ts';
import {projectNode,effectiveExposures,applyExposureEdit} from '../../apps/web/src/shared/node-projection.ts';
import type {Workflow} from '@circuits/contracts';

const graph=()=>JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8')) as Workflow;
const catalog=createRegistry().catalog();
test('projection preserves ordered, disabled and missing connections and loop scope',()=>{
  const g=graph(), n=g.nodes.find(n=>n.type==='core.loop-state')!;
  const m=catalog.find(m=>m.typeId===n.type)!;
  const edge=g.edges.find(e=>e.target===n.id && e.targetPort==='initial')!;
  g.edges.push({...edge,id:'disabled',enabled:false,order:1});
  const p=projectNode(g,n,m,{nodeId:n.id,component:{type:'other',version:n.version},status:'succeeded',inputs:{}});
  assert.equal(p.evidence,undefined);
  assert.equal(p.inputs[0]?.edges.length,2);
  assert.equal(p.inputs[0]?.edges[1]?.enabled,false);
  assert.equal(p.loops[0]?.stateNode,n.id);
  assert.deepEqual(p.outputs.map(p=>p.id),['state','index','indexText']);
  g.edges=g.edges.filter(e=>e.target!==n.id);
  assert.equal(projectNode(g,n,m).inputs[0]?.edges.length,0);
});
test('multiple input order and fallback exposure remain explicit',()=>{
  const g=graph();
  for(const node of g.nodes) delete node.operator;
  const n=g.nodes.find(n=>n.type==='core.llm')!, m=catalog.find(m=>m.typeId===n.type)!;
  const edge=g.edges.find(e=>e.target===n.id)!;
  g.edges.push({...edge,id:'later',order:10},{...edge,id:'earlier',order:0});
  assert.equal(projectNode(g,n,m).inputs.find(p=>p.id===edge.targetPort)?.edges.length,3);
  assert.ok(effectiveExposures(g,n,m).length);
  const changed=applyExposureEdit(g,catalog,{...n,operator:[]});
  assert.deepEqual(changed.nodes.find(x=>x.id===n.id)?.operator,[]);
  for(const other of g.nodes.filter(x=>x.id!==n.id)) {
    const manifest=catalog.find(m=>m.typeId===other.type)!;
    assert.deepEqual(effectiveExposures(changed,changed.nodes.find(x=>x.id===other.id)!,manifest),effectiveExposures(g,other,manifest));
  }
  const explicit={...g,nodes:g.nodes.map(x=>x.id===n.id?{...x,operator:[]}:x)};
  assert.deepEqual(effectiveExposures(explicit,explicit.nodes.find(x=>x.id===n.id)!,m),[]);
  assert.equal(applyExposureEdit(explicit,catalog,{...n,operator:[]}).nodes.filter(x=>x.id!==n.id && x.operator!==undefined).length,0);
});
