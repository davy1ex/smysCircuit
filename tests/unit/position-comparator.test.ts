import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOLEAN,STRUCTURED} from '@circuits/contracts';
import {createRegistry} from '@circuits/components';
import type {ArtifactValue} from '@circuits/contracts';

const registry=createRegistry();
const component=registry.get('community.position-comparator','1.0.0')!;
const run=(a:unknown,b:unknown,type=STRUCTURED)=>component.execute({
  config:{},inputs:{a:[{type,value:a} as ArtifactValue],b:[{type:STRUCTURED,value:b}]},
  signal:new AbortController().signal,services:{}
});
test('position comparison covers every pair without inference',async()=>{
  for(const a of ['support','oppose','conditional','undetermined']) for(const b of ['support','oppose','conditional','undetermined']) {
    const result=await run({position:a},{position:b});
    const reversal=(a==='support' && b==='oppose') || (a==='oppose' && b==='support');
    assert.deepEqual(result.positions?.value,{a,b});
    assert.deepEqual(result.reversal,{type:BOOLEAN,value:reversal});
    assert.equal(result.classification?.value,reversal?'categorical reversal':
      a===b?(a==='support' || a==='oppose'?'categorical agreement':'same noncategorical position'):'noncategorical difference');
    assert.match(String(result.result?.value),/Comparison:/);
  }
});
test('malformed positions and types fail explicitly',async()=>{
  for(const bad of [null,'support',{}, {position:'yes'}, {position:'support',extra:true}])
    await assert.rejects(run(bad,{position:'support'}),/Invalid position on a/);
  await assert.rejects(run({position:'support'},{position:'oppose'},'text'),/Invalid position/);
  await assert.rejects(run({position:'support'},{}),/Invalid position on b/);
});
