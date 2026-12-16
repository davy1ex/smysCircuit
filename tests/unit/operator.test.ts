import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '@circuits/components';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';
import type {Workflow} from '@circuits/contracts';
import {readFileSync,readdirSync} from 'node:fs';

const graph=():Workflow=>({formatVersion:1,name:'Operator test',viewport:{x:0,y:0,zoom:1},bindings:[],edges:[],
  nodes:[{id:'text',type:'core.text',version:'1.0.0',label:'Question',position:{x:0,y:0},config:{text:'Hello'},
    operator:[{controlId:'text',label:'Question',order:10}]}]});
test('operator exposures roundtrip and reject unknown or duplicate controls',()=>{
  const registry=createRegistry(), original=graph();
  assert.deepEqual(validateGraph(JSON.parse(JSON.stringify(original)),registry,true).graph,original);
  const bad=graph();bad.nodes[0]!.operator!.push({controlId:'text',label:'Duplicate',order:20});
  assert.throws(()=>validateGraph(bad,registry,false),/operator exposure/);
  bad.nodes[0]!.operator=[{controlId:'provider',label:'Secret',order:0}];
  assert.throws(()=>validateGraph(bad,registry,false),/operator exposure/);
  const legacy=graph();delete legacy.nodes[0]!.operator;
  assert.deepEqual(validateGraph(legacy,registry,true).graph,legacy);
  for(const manifest of registry.catalog()) for(const control of manifest.operator ?? []) {
    if(control.kind==='input') assert.ok(manifest.fields.some(f=>f.key===control.field &&
      f.kind===(control.editor==='documents'?'documents':control.editor==='messages'?'json':'text')));
  }
});
test('all portable examples declare valid operator controls and keep the diagnostic technical',()=>{
  const registry=createRegistry();
  for(const name of readdirSync('examples/workflows').filter(n=>n.endsWith('.json'))) {
    const graph=JSON.parse(readFileSync('examples/workflows/'+name,'utf8')) as Workflow;
    assert.deepEqual(validateGraph(graph,registry,true).graph,graph,name);
    const controls=graph.nodes.flatMap(n=>n.operator ?? []);
    assert.equal(controls.length===0,name.startsWith('08-'),name);
    if(name.startsWith('05-')) assert.equal(controls.filter(c=>c.collapsed).length,4);
  }
});
