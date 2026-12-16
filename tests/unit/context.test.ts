import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRegistry } from '@circuits/components';
import { registerCommunityExample } from '../../packages/components/src/community-example.ts';
import { buildChatPayload, makeContextDocument, migrateContextConfig, contextSchema } from '@circuits/contracts';
import type { ArtifactValue, Context } from '@circuits/contracts';
import type { InferenceRequest } from '@circuits/component-sdk';

const signal=new AbortController().signal;
const value=(type:string,v:unknown):ArtifactValue=>({type,value:v});
const doc=await makeContextDocument({sourceId:'a',label:'A',text:'hello "world"\n雪',sensitivity:'private'});
test('registered types validate and trusted extensions register and consume a custom type',async()=>{
  const r=registerCommunityExample(createRegistry());
  assert.equal(r.types.validate('context',[]),true);
  assert.equal(r.types.validate('context','bad'),false);
  assert.equal(r.types.compatible('text','context'),false);
  const type='community.document-count@1.0.0';
  assert.equal(r.types.compatible(type,type),true);
  assert.equal(r.types.compatible(type,'community.document-count@2.0.0'),false);
  assert.equal(r.types.validate(type,{documents:-1}),false);
  const count=await r.get('community.context-count','1.0.0')!.execute({config:{},inputs:{context:[value('context',[doc,doc])]},signal,services:{}});
  const label=await r.get('community.count-label','1.0.0')!.execute({config:{},inputs:{count:[count.count!]},signal,services:{}});
  assert.equal(label.text?.value,'2 documents');
  const source=await r.get('community.context-source','1.0.0')!.execute({config:{documents:[{sourceId:'a',label:'A',text:doc.text,sensitivity:'private'}]},inputs:{},signal,services:{}});
  assert.deepEqual(source.context?.value,[doc]);
});
test('migration, hash, deterministic merge, duplicates and explicit conversion',async()=>{
  assert.equal(doc.contentHash,createHash('sha256').update(doc.text).digest('hex'));
  assert.deepEqual(migrateContextConfig({text:'legacy'},'n'),{documents:[{sourceId:'legacy:n',label:'Context',text:'legacy',sensitivity:'normal'}]});
  const r=createRegistry();
  const run=(type:string,inputs:Record<string,ArtifactValue[]>,config={})=>r.get(type,'1.0.0')!.execute({config,inputs,signal,services:{}});
  const merged=await run('core.merge-context',{items:[value('context',[doc]),value('context',[]),value('context',[doc])]});
  assert.deepEqual(merged.context?.value,[doc,doc]);
  const text=await run('core.context-to-text',{context:[merged.context!]});
  assert.deepEqual(JSON.parse(String(text.text?.value)),[doc,doc]);
  const wrapped=await run('core.context-from-text',{text:[{...value('text','private text'),metadata:{sensitivity:'private',derivedFrom:['original']}}]},{label:'Wrapped',sensitivity:'normal'});
  assert.equal(contextSchema.parse(wrapped.context?.value)[0]!.sensitivity,'private');
  await assert.rejects(run('core.merge-context',{items:[value('text','bad')]}));
  assert.deepEqual((await run('core.merge-context',{})).context?.value,[]);
});
test('request serialization keeps roles, boundaries, order and explicit memory separate',async()=>{
  const payload=buildChatPayload({model:'fixture',stream:false,system:'system',input:'question',context:[doc],
    memory:[{role:'assistant',content:'prior'}]});
  assert.deepEqual(payload.messages.map(m=>m.role),['system','assistant','user']);
  const final=payload.messages.at(-1)!.content;
  assert.ok(final.startsWith('Context protocol v1\n'));
  assert.deepEqual(JSON.parse(final.slice('Context protocol v1\n'.length)),{request:'question',additionalContext:[doc]});
  assert.deepEqual(buildChatPayload({model:'fixture',stream:false,system:'',input:'only'}).messages,[{role:'user',content:'only'}]);
  assert.throws(()=>buildChatPayload({model:'fixture',stream:false,system:'',input:'x',context:['bad'] as unknown as Context}));
});
test('inference uses connected overrides and explicitly supplied context only',async()=>{
  const d=createRegistry().get('core.llm','1.0.0')!;
  const config={modelMode:'inline',profileAlias:'fallback',systemMode:'inline',systemPrompt:'fallback system'};
  let captured:InferenceRequest|undefined;
  const services={infer:async(req:InferenceRequest)=>{captured=req;return 'answer';}};
  await d.execute({config,inputs:{input:[value('text','task')]},signal,services});
  assert.deepEqual(captured,{profileAlias:'fallback',system:'fallback system',input:'task'});
  await d.execute({config,inputs:{input:[value('text','task')],system:[value('text','')],model:[value('model-ref','chosen')],
    context:[value('context',[doc])],memory:[value('messages',[{role:'user',content:'prior'}])]},signal,services});
  assert.deepEqual(captured,{profileAlias:'chosen',system:'',input:'task',context:[doc],memory:[{role:'user',content:'prior'}]});
});
