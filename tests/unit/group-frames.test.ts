import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRegistry } from '@circuits/components';
import type { Workflow, Run } from '@circuits/contracts';
import { validateGraph } from '../../apps/server/src/modules/workflows/domain/graph.ts';
import { createFrame, fitFrame, moveFrames, setMembers, groupSummary } from '../../apps/web/src/features/group-frames/index.ts';

const graph=()=>JSON.parse(readFileSync('examples/workflows/01-hello-intelligence.json','utf8')) as Workflow;
test('frames are optional presentation data and preserve computational order',()=>{
  const g=graph(), registry=createRegistry(), order=validateGraph(g,registry,true).order;
  const f=createFrame(g,g.nodes.slice(0,2).map(n=>n.id),'frame');
  g.groups=[f];
  assert.deepEqual(validateGraph(g,registry,true).order,order);
  assert.deepEqual(createFrame(g,[],'empty',{x:5,y:8}).position,{x:5,y:8});
  assert.deepEqual(fitFrame(g.nodes.slice(0,2)).position,f.position);
  const moved=moveFrames(g,{frame:{x:f.position.x+20,y:f.position.y-10}});
  assert.deepEqual(moved.nodes[0]!.position,{x:g.nodes[0]!.position.x+20,y:g.nodes[0]!.position.y-10});
  assert.deepEqual(moved.nodes[2]!.position,g.nodes[2]!.position);
  assert.deepEqual(moved.edges,g.edges);
  assert.deepEqual(setMembers([f,{...f,id:'other',members:[]}],'other',[f.members[0]!])[0]!.members,[f.members[1]]);
});
test('invalid frame metadata and ambiguous membership are rejected',()=>{
  const g=graph(), f=createFrame(g,[g.nodes[0]!.id],'frame'), r=createRegistry();
  for(const groups of [[f,f],[{...f,members:['missing']}],[f,{...f,id:'other'}],[{...f,id:g.nodes[0]!.id}],
    [{...f,opacity:1}],[{...f,size:{width:Infinity,height:100}}],[{...f,color:'unknown'}]]) {
    assert.throws(()=>validateGraph({...g,groups},r,false));
  }
});
test('runtime summaries use snapshot membership and only scheduled attempts',()=>{
  const g=graph(), f=createFrame(g,g.nodes.map(n=>n.id),'frame');
  const run:Run={id:'run',workflowId:'w',revision:1,status:'waiting_for_human',calls:0,startedAt:'now',
    groups:[f],attempts:[{nodeId:f.members[0]!,status:'succeeded',inputs:{}},{nodeId:f.members[1]!,status:'waiting_for_human',inputs:{}}]};
  assert.deepEqual(groupSummary({...f,members:[]},run),{status:'waiting_for_human',completed:1,total:2,active:f.members[1]});
  assert.deepEqual(groupSummary(f,run,{[f.members[1]!]:'running'}),{status:'running',completed:1,total:2,active:f.members[1]});
  assert.equal(groupSummary(f,{...run,attempts:[{nodeId:f.members[0]!,status:'failed',inputs:{}}]}).status,'failed');
  assert.equal(groupSummary(f,{...run,attempts:[{nodeId:f.members[0]!,status:'cancelled',inputs:{}}]}).status,'cancelled');
  assert.equal(groupSummary(f,{...run,groups:undefined}).status,'idle');
});

import { copyFragment, parseFragment, pasteFragment } from '../../apps/web/src/features/graph-clipboard/index.ts';
test('group clipboard includes members and remaps identities across workflows',()=>{
  const g=graph(), r=createRegistry();
  const f=createFrame(g,g.nodes.slice(0,2).map(n=>n.id),'frame');
  g.groups=[f];g.edges[0]!.enabled=false;
  const text=copyFragment(g,[],[f.id]);
  const fragment=parseFragment(text,r.catalog(),r.types.catalog());
  let counter=0;
  const pasted=pasteFragment(fragment,g,r.catalog(),false,{x:20,y:30},()=>String(++counter));
  assert.equal(pasted.groups.length,1);
  assert.notEqual(pasted.groups[0]!.id,f.id);
  assert.deepEqual(pasted.groups[0]!.members,pasted.nodes.map(n=>n.id));
  assert.equal(pasted.edges[0]!.enabled,false);
  assert.equal(parseFragment(copyFragment(g,[f.members[0]!]),r.catalog(),r.types.catalog()).groups,undefined);
  assert.throws(()=>parseFragment(text.replace('"members":[','"members":["missing",'),r.catalog(),r.types.catalog()));
});
