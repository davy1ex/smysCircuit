import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as facade from '@circuits/contracts';
import * as conversation from '@circuits/contracts/conversation-graph';
import type {Workflow,ChatKnowledgeSource,ChatSearch} from '@circuits/contracts';

const graph=(name:string)=>JSON.parse(readFileSync('examples/workflows/'+name+'.json','utf8')) as Workflow;
const plain=()=>graph('21-chat-reconstructed');
const search=()=>graph('32-chat-with-search');
const model=()=>graph('33-model-driven-research');
const options:ChatSearch={provider:'searxng',domain:'example.org',limit:5,maxPages:3};
const sources:ChatKnowledgeSource[]=[
  {kind:'profile',profileId:'profile',sectionId:'section',allowPrivate:true},
  {kind:'artifact',artifactId:'document',revision:2,allowPrivate:true},
  {kind:'file',fileId:'file',allowPrivate:false}
];

test('the legacy contracts facade exposes the same Conversation functions',()=>{
  const names=['isConventionalChat','chatResearchBranch','isModelResearchChat','withChatKnowledge',
    'baseChatSnapshot','withChatSearch','withoutChatSearch','withModelResearch','withoutModelResearch',
    'upgradeChatResearch','canUpgradeChatResearch'] as const;
  for(const name of names) assert.equal(facade[name],conversation[name],name);
  assert.deepEqual(Object.keys(conversation).sort(),[...names].sort());
});

test('recognition preserves the reviewed topology and accepts renamed research branch IDs',()=>{
  assert.equal(conversation.isConventionalChat(plain()),true);
  assert.equal(conversation.isConventionalChat(search()),true);
  assert.equal(conversation.isModelResearchChat(model()),true);
  const g=search(),baseIds=new Set(plain().nodes.map(n=>n.id));
  const rename=(id:string)=>baseIds.has(id)?id:'custom-'+id;
  for(const n of g.nodes) n.id=rename(n.id);
  for(const e of g.edges) {e.source=rename(e.source);e.target=rename(e.target);}
  for(const l of g.loops ?? []) l.members=l.members.map(rename);
  const before=structuredClone(g);
  assert.equal(conversation.chatResearchBranch(g)?.search.id,'custom-research-search');
  assert.equal(conversation.isConventionalChat(g),true);
  assert.deepEqual(g,before);
  for(const change of [
    (v:Workflow)=>{v.edges.find(e=>e.source==='custom-research-search')!.enabled=false;},
    (v:Workflow)=>{v.edges.find(e=>e.source==='custom-research-search')!.order=1;},
    (v:Workflow)=>{v.edges.find(e=>e.source==='custom-research-search')!.targetPort='changed';},
    (v:Workflow)=>{v.nodes.push({...v.nodes[0]!,id:'extra'});},
    (v:Workflow)=>{v.loops![0]!.members=v.loops![0]!.members.filter(id=>id!=='custom-research-search');}
  ]) {
    const changed=structuredClone(g);change(changed);
    assert.equal(conversation.chatResearchBranch(changed),undefined);
    assert.equal(conversation.isConventionalChat(changed),false);
  }
  const changed=plain();changed.edges[0]!.enabled=false;
  assert.equal(conversation.isConventionalChat(changed),false);
  const changedModel=model();changedModel.edges.find(e=>e.target==='research-final')!.enabled=false;
  assert.equal(conversation.isModelResearchChat(changedModel),false);
});

test('historical search and Knowledge snapshots reconstruct only matching recorded additions',()=>{
  for(const original of [plain(),model()]) {
    const before=structuredClone(original);
    const knowledge=conversation.withChatKnowledge(original,sources);
    assert.deepEqual(conversation.baseChatSnapshot(knowledge,sources),original);
    assert.deepEqual(original,before);
    const altered=structuredClone(knowledge);
    altered.nodes.find(n=>n.id==='chat-knowledge-0')!.config.allowPrivate=false;
    assert.equal(conversation.baseChatSnapshot(altered,sources),undefined);
    const alteredEdge=structuredClone(knowledge);
    alteredEdge.edges.find(e=>e.source==='chat-knowledge-0')!.order=9;
    assert.equal(conversation.baseChatSnapshot(alteredEdge,sources),undefined);
  }
  const original=plain(),before=structuredClone(original);
  const historical=conversation.withChatSearch(conversation.withChatKnowledge(original,sources),options);
  const recorded=structuredClone(historical);
  assert.deepEqual(conversation.baseChatSnapshot(historical,sources,options),original);
  assert.deepEqual(historical,recorded);
  assert.deepEqual(original,before);
  const changed=structuredClone(historical);
  changed.edges.find(e=>e.id==='chat-search-context')!.enabled=false;
  assert.equal(conversation.baseChatSnapshot(changed,sources,options),undefined);
  assert.equal(conversation.baseChatSnapshot(historical,sources,{...options,limit:0}),undefined);
  assert.throws(()=>conversation.withChatKnowledge(knowledgeCollision(),sources),/identity collision/);
  function knowledgeCollision() {const g=plain();g.nodes.push({...g.nodes[0]!,id:'chat-knowledge-0'});return g;}
});

test('research transformations leave inputs unchanged and retain explicit off and upgrade behavior',()=>{
  const original=plain(),before=structuredClone(original);
  const upgraded=conversation.upgradeChatResearch(original),recorded=structuredClone(upgraded);
  assert.equal(conversation.canUpgradeChatResearch(original),true);
  assert.equal(conversation.canUpgradeChatResearch(upgraded),false);
  assert.equal(conversation.isModelResearchChat(upgraded),true);
  const off=conversation.withoutModelResearch(upgraded);
  assert.ok(off.nodes.some(n=>n.id==='research-history'));
  assert.ok(!off.nodes.some(n=>n.id==='research-next'));
  assert.ok(off.edges.some(e=>e.id==='research-off-response'));
  assert.deepEqual(upgraded,recorded);
  assert.deepEqual(original,before);
  assert.throws(()=>conversation.withoutModelResearch(original),/model research chat/);
  const legacy=search(),legacyBefore=structuredClone(legacy);
  assert.equal(conversation.isModelResearchChat(conversation.upgradeChatResearch(legacy)),true);
  assert.deepEqual(legacy,legacyBefore);
});
