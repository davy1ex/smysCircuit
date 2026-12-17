import test from 'node:test';
import assert from 'node:assert/strict';
import {interactionSpecSchema,validateChoice,humanActionSchema,STRUCTURED} from '@circuits/contracts';
import {adaptiveInteraction,objectUpdate} from '@circuits/components';
import type {ComponentContext} from '@circuits/component-sdk';

const spec={title:'Review',task:'Review the proposal',fields:[{id:'text',label:'Notes',required:false,maxLength:20}],
  actions:[{id:'approve',label:'Approve',enabled:true,requiredFields:[],presentation:'primary'},
    {id:'revise',label:'Request revision',enabled:true,requiredFields:['text'],presentation:'secondary'},
    {id:'hidden',label:'Unavailable',enabled:false,requiredFields:[],presentation:'secondary'}]};
const ctx=(inputs:ComponentContext['inputs'],config:ComponentContext['config']={}):ComponentContext=>({
  inputs,config,signal:new AbortController().signal,services:{},interactionId:'runtime-id'
});
test('workflow actions and fields are validated against the pending specification',async()=>{
  const parsed=interactionSpecSchema.parse(spec);
  assert.equal(validateChoice(parsed,{action:'choose',id:'approve',values:{}}),true);
  assert.equal(validateChoice(parsed,{action:'choose',id:'revise',values:{text:'  '}}),false);
  assert.equal(validateChoice(parsed,{action:'choose',id:'hidden',values:{}}),false);
  assert.equal(validateChoice(parsed,{action:'choose',id:'missing',values:{}}),false);
  assert.equal(validateChoice(parsed,{action:'choose',id:'approve',values:{other:'x'}}),false);
  assert.equal(validateChoice(parsed,{action:'choose',id:'revise',values:{text:'x'.repeat(21)}}),false);
  assert.equal(humanActionSchema.safeParse({action:'choose',id:'approve',values:{},authorized:true}).success,false);
  assert.equal(interactionSpecSchema.safeParse({...spec,actions:[spec.actions[0],spec.actions[0]]}).success,false);
  assert.equal(interactionSpecSchema.safeParse({...spec,actions:[{id:'a',label:'A',requiredFields:['missing']}]}).success,false);
  const request=await adaptiveInteraction.requestInteraction!(ctx({spec:[{type:STRUCTURED,value:spec}],
    state:[{type:STRUCTURED,value:{answers:2,secret:'solution'}}]}, {stateFields:'answers',progressField:'answers',progressTotal:5,progressLabel:'Answers'}));
  assert.deepEqual(request.specification?.state,{answers:2});
  assert.deepEqual(request.specification?.progress,{current:2,total:5,label:'Answers'});
  const result=await adaptiveInteraction.resume!(ctx({}),request,{action:'choose',id:'revise',values:{text:'Clarify'}});
  assert.deepEqual(result.result?.value,{action:'revise',values:{text:'Clarify'},text:'Clarify',interactionId:'runtime-id'});
  await assert.rejects(()=>adaptiveInteraction.resume!(ctx({}),request,{action:'choose',id:'hidden',values:{}}));
});
test('object updates apply explicit conditions and independent counters',async()=>{
  const rules=[{op:'increment',field:'interactions'},{op:'increment',field:'answers',when:[{source:'event',field:'action',equals:'check'}]},
    {op:'set',field:'language',from:{source:'event',field:'text'},when:[{source:'event',field:'action',equals:'language'}]}];
  const result=await objectUpdate.execute(ctx({state:[{type:STRUCTURED,value:{interactions:0,answers:0,language:'English'}}],
    event:[{type:STRUCTURED,value:{action:'language',text:'Russian'}}]},{rules:JSON.stringify(rules)}));
  assert.deepEqual(result.result?.value,{interactions:1,answers:0,language:'Russian'});
  await assert.rejects(()=>objectUpdate.execute(ctx({state:[{type:STRUCTURED,value:{}}]},{rules:'[{"op":"increment","field":"missing"}]'})));
});
