import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRegistry, textComponent } from '@circuits/components';
import { ComponentRegistry } from '@circuits/component-sdk';
import { validateGraph } from '../../apps/server/src/modules/workflows/domain/graph.ts';
import { normalizeEndpoint } from '../../apps/server/src/modules/providers/infrastructure/provider.ts';
import type { Workflow } from '@circuits/contracts';

const example = () => JSON.parse(readFileSync('examples/workflows/01-hello-intelligence.json','utf8')) as Workflow;
test('registry rejects duplicate identities and validates configurations',()=>{
  const r = new ComponentRegistry().register(textComponent);
  assert.throws(()=>r.register(textComponent),/Duplicate/);
  const g=example();g.nodes[0]!.config={text:42};
  assert.throws(()=>validateGraph(g,createRegistry(),false),/configuration/);
});
test('planner validates versions, ports, cardinality, cycles, bounds and missing inputs',()=>{
  const r=createRegistry();
  assert.equal(validateGraph(example(),r,true).order.length,3);
  const unknown=example();unknown.nodes[0]!.version='2.0.0';
  assert.throws(()=>validateGraph(unknown,r,true),/Unknown/);
  const wrong=example();wrong.edges[0]!.sourcePort='missing';
  assert.throws(()=>validateGraph(wrong,r,true),/Incompatible/);
  const missing=example();missing.edges[0]!.enabled=false;
  assert.doesNotThrow(()=>validateGraph(missing,r,false));
  assert.throws(()=>validateGraph(missing,r,true),/Missing input/);
  const duplicate=example();duplicate.edges.push({...duplicate.edges[0]!,id:'another'});
  assert.throws(()=>validateGraph(duplicate,r,true),/Duplicate connection/);
  const cycle=example();cycle.edges.push({id:'loop',source:'llm',sourcePort:'response',target:'llm',targetPort:'input',enabled:true,order:0});
  assert.throws(()=>validateGraph(cycle,r,true),/already connected|cycle/);
  cycle.edges[0]!.enabled=false;
  assert.throws(()=>validateGraph(cycle,r,true),/cycle/);
  const over=example();over.nodes=Array.from({length:101},()=>over.nodes[0]!);
  assert.throws(()=>validateGraph(over,r,true),/limits/);
});
test('endpoint policy rejects private, credentialed and insecure destinations',()=>{
  for(const url of ['http://example.com/v1','https://169.254.169.254','https://10.2.3.4','https://user:pass@example.com','https://[::1]/v1','file:///tmp/x','https://example.com?q=key']) {
    assert.throws(()=>normalizeEndpoint(url),url);
  }
  assert.equal(normalizeEndpoint('http://127.0.0.1:1234/v1/'),'http://127.0.0.1:1234/v1');
  assert.equal(normalizeEndpoint('https://api.example.com/v1/'),'https://api.example.com/v1');
});
test('components execute with explicit input and cancellation capability',async()=>{
  const r=createRegistry();
  const text=r.get('core.text','1.0.0')!;
  const result=await text.execute({config:{text:'hello'},inputs:{},signal:new AbortController().signal,services:{}});
  assert.deepEqual(result,{text:{type:'text',value:'hello'}});
  await assert.rejects(r.get('core.markdown','1.0.0')!.execute({config:{},inputs:{},signal:new AbortController().signal,services:{}}),/Expected text/);
});
