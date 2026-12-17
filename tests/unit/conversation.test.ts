import test from 'node:test';
import assert from 'node:assert/strict';
import {conversationProject,conversationAppend} from '@circuits/components';
import {STRUCTURED,conversationStateSchema} from '@circuits/contracts';
import type {ComponentContext} from '@circuits/component-sdk';

const initial={version:1,participants:[{id:'human',name:'Human',kind:'human'},{id:'a',name:'Alpha',kind:'model'},{id:'b',name:'Beta',kind:'model'}],events:[],ended:false};
const context=(config:Record<string,unknown>,inputs:ComponentContext['inputs']):ComponentContext=>({config,inputs,signal:new AbortController().signal,services:{}});
test('explicit delivery, attribution, deduplication and invalid recipients',async()=>{
  const artifact={type:STRUCTURED,value:initial};
  const msg={type:'text',value:'SENTINEL_A',id:'message-1'};
  const append=(state:unknown,recipients:string)=>conversationAppend.execute(context({sender:'human',recipients,mode:'message'},{state:[{...artifact,value:state}],message:[msg]}));
  const first=(await append(initial,'a')).state!.value;
  const again=(await append(first,'a')).state!.value;
  assert.equal(conversationStateSchema.parse(again).events.length,1);
  await assert.rejects(append(initial,'unknown'));
  const project=(id:string)=>conversationProject.execute(context({participant:id,includeHistory:true},{state:[{type:STRUCTURED,value:first}]}));
  const a=await project('a'),b=await project('b');
  assert.match(String(a.input?.value),/SENTINEL_A/);
  assert.ok(b.skip);assert.equal(b.input,undefined);
  assert.equal(initial.events.length,0);
});
