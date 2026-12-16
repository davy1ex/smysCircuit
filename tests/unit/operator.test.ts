import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegistry} from '@circuits/components';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';
import type {Workflow} from '@circuits/contracts';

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
