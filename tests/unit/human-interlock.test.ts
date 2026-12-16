import test from 'node:test';
import assert from 'node:assert/strict';
import {humanInterlock} from '@circuits/components';
import type {ComponentContext} from '@circuits/component-sdk';
import {humanActionSchema} from '@circuits/contracts';

test('interlock supports explicit approval, editing and independent answers',async()=>{
  const ctx:ComponentContext={config:{mode:'review'},inputs:{proposal:[{type:'text',value:'Original',metadata:{sensitivity:'private',derivedFrom:[]}}]},signal:new AbortController().signal,services:{}};
  const request=await humanInterlock.requestInteraction!(ctx);
  assert.equal(request.value.value,'Original');assert.equal(request.value.metadata?.sensitivity,'private');
  assert.equal((await humanInterlock.resume!(ctx,request,{action:'approve'})).approved!.value,'Original');
  assert.equal((await humanInterlock.resume!(ctx,request,{action:'edit',value:'  Edited\n'})).approved!.value,'  Edited\n');
  const response=await humanInterlock.requestInteraction!({...ctx,config:{mode:'response'}});
  assert.equal((await humanInterlock.resume!(ctx,response,{action:'submit',value:'Human answer'})).approved!.value,'Human answer');
  await assert.rejects(humanInterlock.resume!(ctx,response,{action:'approve'}));
  await assert.rejects(humanInterlock.resume!(ctx,{...request,mode:'approval'},{action:'edit',value:'x'}));
  assert.equal(humanActionSchema.safeParse({action:'submit',value:''}).success,false);
  await assert.rejects(humanInterlock.execute(ctx));
});
