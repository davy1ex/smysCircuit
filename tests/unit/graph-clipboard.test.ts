import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRegistry } from '@circuits/components';
import type { Workflow } from '@circuits/contracts';
import { copyFragment, parseFragment, pasteFragment } from '../../apps/web/src/features/graph-clipboard/index.ts';

const registry=createRegistry();
const graph=JSON.parse(readFileSync('examples/workflows/01-controlled-amnesia.json','utf8')) as Workflow;
test('fragments preserve internal disabled wires, configuration and dimensions with fresh identities',()=>{
  const source=structuredClone(graph);
  source.nodes.find(n=>n.id==='aware')!.size={width:400,height:300};
  source.edges.find(e=>e.id==='toggle-me')!.enabled=false;
  const text=copyFragment(source,['context','aware','opinion']);
  const fragment=parseFragment(text,registry.catalog(),registry.types.catalog());
  assert.equal(fragment.edges.length,2);
  let count=0;
  const before=structuredClone(source);
  const result=pasteFragment(fragment,source,registry.catalog(),false,{x:40,y:60},()=>String(++count));
  assert.equal(result.nodes.length,3);assert.equal(result.edges.length,2);
  assert.ok(result.nodes.every(n=>!source.nodes.some(x=>x.id===n.id)));
  assert.ok(result.edges.every(e=>!source.edges.some(x=>x.id===e.id)));
  assert.equal(result.edges.find(e=>!e.enabled)?.source,result.nodes.find(n=>n.type==='core.context-from-text')?.id);
  assert.deepEqual(result.nodes.find(n=>n.type==='core.llm')?.size,{width:400,height:300});
  assert.deepEqual(result.nodes[0]!.position,{x:fragment.nodes[0]!.position.x+40,y:fragment.nodes[0]!.position.y+60});
  assert.deepEqual(source,before);
});
test('cross-workflow provider references are unbound and invalid fragments are rejected',()=>{
  const text=copyFragment(graph,['provider','blind','aware']);
  const fragment=parseFragment(text,registry.catalog(),registry.types.catalog());
  let count=0;
  const result=pasteFragment(fragment,graph,registry.catalog(),false,{x:0,y:0},()=>String(++count));
  assert.equal(result.unbound,true);assert.equal(result.bindings.length,1);
  assert.equal(result.nodes.find(n=>n.type==='core.provider')!.config.profileAlias,result.bindings[0]!.alias);
  assert.throws(()=>parseFragment(text.replace('"profileAlias":','"apiKey":'),registry.catalog(),registry.types.catalog()));
  assert.throws(()=>parseFragment('not a fragment',registry.catalog(),registry.types.catalog()));
});
