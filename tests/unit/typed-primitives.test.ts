import test from 'node:test';
import assert from 'node:assert/strict';
import {createDataTypeRegistry,NUMBER,BOOLEAN,numberConfig} from '@circuits/contracts';
import {numberComponent,booleanComponent} from '@circuits/components';

test('typed primitives validate finite values and preserve zero and false',async()=>{
  const types=createDataTypeRegistry();
  for(const n of [NaN,Infinity,-Infinity,'0',false]) assert.equal(types.validate(NUMBER,n),false);
  assert.equal(types.validate(NUMBER,0),true);
  assert.equal(types.validate(BOOLEAN,false),true);
  assert.equal(types.validate(BOOLEAN,0),false);
  assert.equal(types.compatible(NUMBER,BOOLEAN),false);
  assert.equal(numberConfig.safeParse({value:2,min:0,max:1}).success,false);
  assert.equal(numberConfig.safeParse({value:0,min:0,max:1,step:0}).success,false);
  assert.equal(numberConfig.safeParse({value:0,slider:true}).success,false);
  const ctx={inputs:{},signal:new AbortController().signal,services:{}};
  assert.deepEqual(await numberComponent.execute({...ctx,config:{value:0}}),{number:{type:NUMBER,value:0}});
  assert.deepEqual(await booleanComponent.execute({...ctx,config:{value:false}}),{boolean:{type:BOOLEAN,value:false}});
});
