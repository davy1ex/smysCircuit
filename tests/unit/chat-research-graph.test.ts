import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chatResearchBranch,isConventionalChat} from '@circuits/contracts';
import type {Workflow} from '@circuits/contracts';

const read=(file:string)=>JSON.parse(readFileSync('examples/workflows/'+file+'.json','utf8')) as Workflow;

test('research capability follows connected components and accepts renamed branch IDs',()=>{
  const graph=read('32-chat-with-search');
  assert.equal(isConventionalChat(graph),true);
  assert.equal(chatResearchBranch(graph)?.search.type,'core.web-search');
  const ids=new Set(graph.nodes.slice(10).map(n=>n.id));
  const rename=(id:string)=>ids.has(id)?'renamed-'+id:id;
  for(const n of graph.nodes) n.id=rename(n.id);
  for(const e of graph.edges) {e.source=rename(e.source);e.target=rename(e.target);}
  for(const l of graph.loops ?? []) l.members=l.members.map(rename);
  assert.equal(chatResearchBranch(graph)?.search.id,'renamed-research-search');
  graph.edges.find(e=>e.id==='rs-inspect')!.enabled=false;
  assert.equal(chatResearchBranch(graph),undefined);
  assert.equal(isConventionalChat(graph),false);
});

test('removing the research branch restores the original chat path',()=>{
  const graph=read('32-chat-with-search');
  const ids=new Set(graph.nodes.slice(10).map(n=>n.id));
  graph.nodes=graph.nodes.filter(n=>!ids.has(n.id));
  graph.edges=graph.edges.filter(e=>!ids.has(e.source) && !ids.has(e.target));
  for(const l of graph.loops ?? []) l.members=l.members.filter(id=>!ids.has(id));
  assert.equal(chatResearchBranch(graph),undefined);
  assert.equal(isConventionalChat(graph),true);
  assert.equal(isConventionalChat(read('21-chat-reconstructed')),true);
});
