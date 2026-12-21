import test from 'node:test';
import assert from 'node:assert/strict';
import type {Workflow} from '@circuits/contracts';
import {issueRunPolicy,verifyRunPolicy,effectiveLoopLimit,admits,plannedCalls} from '../../apps/server/src/modules/execution/application/run-policy.ts';

test('server-issued policies bound loops and admit only distinct keys',()=>{
  const graph={loops:[{id:'a',maxIterations:5},{id:'b',maxIterations:3}]} as Workflow;
  const exclusive=issueRunPolicy(graph,{kind:'exclusive'});
  const one=issueRunPolicy(graph,{kind:'keyed',key:'one'},{a:{iterations:1,reason:'chat_turn'}});
  const two=issueRunPolicy(graph,{kind:'keyed',key:'two'});
  assert.equal(admits(one,[two]),true);
  assert.equal(admits(one,[one]),false);
  assert.equal(admits(exclusive,[one]),false);
  assert.equal(admits(two,[exclusive]),false);
  assert.equal(plannedCalls(one,{id:'a',maxIterations:5}),1);
  assert.equal(plannedCalls(one,{id:'b',maxIterations:3}),3);
  assert.equal(plannedCalls(exclusive),1);
  assert.equal(effectiveLoopLimit(one,'a',5).reason,'chat_turn');
  assert.throws(()=>issueRunPolicy(graph,{kind:'keyed',key:''}));
  for(const iterations of [0,6,1.5]) assert.throws(()=>issueRunPolicy(graph,{kind:'exclusive'},{a:{iterations,reason:'iteration_limit'}}));
  assert.throws(()=>issueRunPolicy(graph,{kind:'exclusive'},{missing:{iterations:1,reason:'iteration_limit'}}));
  assert.throws(()=>verifyRunPolicy({...one}));
  assert.throws(()=>admits({...one},[]));
});
