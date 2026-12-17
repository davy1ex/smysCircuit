import {test} from 'node:test';
import assert from 'node:assert/strict';
import {monitorTelemetry,elapsedLabel} from '../../apps/web/src/features/monitor/index.tsx';
import {createRegistry} from '@circuits/components';
import type {Run} from '@circuits/contracts';

test('monitor counts actual requests and committed inference outputs and requires reported usage',()=>{
  const catalog=createRegistry().catalog();
  const run={id:'r',workflowId:'w',revision:1,status:'running',calls:2,startedAt:'2026-01-01T00:00:00Z',attempts:[
    {inputs:{},nodeId:'a',component:{type:'core.llm',version:'1.0.0'},status:'succeeded',request:{},outputs:{response:{type:'text',value:'a',id:'artifact'}},usage:{total_tokens:7}},
    {inputs:{},nodeId:'b',component:{type:'core.llm',version:'1.0.0'},status:'running',request:{}},
    {inputs:{},nodeId:'c',component:{type:'core.llm',version:'1.0.0'},status:'queued'}
  ]} satisfies Run;
  const m=monitorTelemetry(run,catalog);
  assert.equal(m.callsStarted,2);assert.equal(m.callsCompleted,1);assert.equal(m.tokens,undefined);
  assert.equal(m.active?.nodeId,'b');assert.equal(m.scheduled,3);
  assert.equal(elapsedLabel(run.startedAt,undefined,Date.parse(run.startedAt)+65000),'1:05');
});
