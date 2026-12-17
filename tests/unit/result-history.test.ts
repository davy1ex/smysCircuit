import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Run} from '@circuits/contracts';
import {resultHistory,resultKey,resultText} from '../../apps/web/src/shared/result-history/index.ts';

test('history keeps run and component identities and protects private outputs',()=>{
  const runs:Run[]=['new','old'].map(id=>({id,workflowId:'w',revision:1,status:'succeeded',calls:0,startedAt:'2026-01-01',attempts:[
    {nodeId:'a',status:'succeeded',inputs:{},outputs:{text:{type:'text',value:id}}},
    {nodeId:'b',status:'succeeded',inputs:{},outputs:{text:{type:'text',value:'secret',metadata:{sensitivity:'private',derivedFrom:[]}}}}
  ]}));
  const refs=resultHistory(runs,'a');
  assert.equal(refs.length,2);
  assert.notEqual(resultKey(refs[0]!),resultKey(refs[1]!));
  assert.equal(resultText(refs[1]!.attempt),'old');
  assert.equal(resultText(resultHistory(runs,'b')[0]!.attempt),undefined);
});
