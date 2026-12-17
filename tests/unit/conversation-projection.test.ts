import test from 'node:test';
import assert from 'node:assert/strict';
import type {Run,Workflow} from '@circuits/contracts';
import {conversationProjection} from '../../apps/web/src/entities/conversation/projection.ts';

const participants=[{id:'human',name:'Human',kind:'human'},{id:'a',name:'Alpha',kind:'model'},{id:'b',name:'Beta',kind:'model'}];
const event=(sequence:number,turn:number,sender:string,recipients:string[])=>({
  id:'e'+sequence,sequence,turn,sender,recipients,content:'Message '+sequence,
  source:{artifactId:'v'+sequence,nodeId:sender,invocationId:'i'+sequence}
});
const events=[event(1,1,'human',['a','b']),event(2,1,'a',['human']),event(3,1,'b',['human']),
  event(4,2,'human',['b'])];
const state={version:1,participants,events,ended:false};
const graph={nodes:[{id:'pa',type:'core.conversation-project',config:{participant:'a'}},
  {id:'pb',type:'core.conversation-project',config:{participant:'b'}}],
  edges:[{source:'pa',sourcePort:'input',target:'a',enabled:true},
    {source:'pb',sourcePort:'input',target:'b',enabled:true},
    {source:'a',target:'viewer',enabled:true},{source:'b',target:'viewer',enabled:true}]} as unknown as Workflow;
function run(status:string) {
  return {status:'running',attempts:[
    {nodeId:'viewer',status:'succeeded',inputs:{},outputs:{state:{type:'json',value:state}}},
    {id:'new-b',nodeId:'b',iteration:2,status,inputs:{},partial:'Live text'}
  ]} as unknown as Run;
}
test('rounds retain historical responses and align only addressed participants',()=>{
  const result=conversationProjection(graph,run('running'),'viewer');
  assert.deepEqual(result.rounds.map(r=>r.turn),[1,2]);
  assert.deepEqual(result.rounds[0]!.cells.map(c=>c.event?.id),['e2','e3']);
  assert.deepEqual(result.rounds[1]!.cells.map(c=>c.status),['Not addressed','Generating']);
  assert.equal(result.rounds[1]!.cells[1]!.event,undefined);
  assert.equal(result.rounds[1]!.cells[1]!.attempt?.id,'new-b');
});
test('failed and cancelled attempts remain attached to their own turn',()=>{
  for(const [status,label] of [['failed','Failed'],['cancelled','Stopped']]) {
    const result=conversationProjection(graph,run(status!),'viewer');
    assert.equal(result.rounds[1]!.cells[1]!.status,label);
    assert.equal(result.rounds[0]!.cells[1]!.status,'Completed');
  }
});
test('a failed run does not mark unexecuted participants as failed',()=>{
  const r=run('failed');
  r.status='failed';
  r.attempts=r.attempts.filter(a=>a.nodeId!=='b');
  assert.equal(conversationProjection(graph,r,'viewer').rounds[1]!.cells[1]!.status,'Not run');
});
