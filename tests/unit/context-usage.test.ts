import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatPayload,measureContextUsage,contextCapacity,makeContextDocument,estimateTextTokens,previewContextUsage} from '@circuits/contracts';
import type {Workflow} from '@circuits/contracts';

test('local estimates handle English, Russian, code and mixed text without claiming exact tokens',()=>{
  const examples=[['Hello world',4],['Привет мир',3],['const x = 1;',6],['Hello мир = 42',5]] as const;
  for(const [text,expected] of examples) assert.equal(estimateTextTokens(text),expected,text);
  assert.equal(estimateTextTokens(''),0);
});
test('content accounting partitions actual UTF-8 bytes and estimated tokens including escaped context',async()=>{
  const doc=await makeContextDocument({sourceId:'a',label:'Notes',text:'Quote " and 🌧\n',sensitivity:'normal'});
  const knowledge={...doc,provenance:{kind:'profile' as const,resourceId:'profile',sectionId:'section',revision:1},sensitivity:'private' as const};
  const memory=[{role:'assistant' as const,content:'Earlier café'}];
  const payload=buildChatPayload({model:'model-a',stream:false,system:'System',input:'Ask "🌧"',context:[doc,knowledge],memory,maxOutputTokens:20});
  const u=measureContextUsage(payload,{context:[doc,knowledge],memory,windowTokens:40})!;
  const expected=payload.messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0);
  assert.equal(u.contentBytes,expected);
  assert.equal(Object.values(u.categories).reduce((a,b)=>a+b,0),expected);
  assert.equal(u.estimatedTokens,Object.values(u.categoryTokens!).reduce((a,b)=>a+b,0));
  assert.equal(u.fragments.filter(f=>f.category==='knowledge').length,1);
  assert.ok(u.fragments.find(f=>f.category==='knowledge')?.private);
  assert.doesNotMatch(JSON.stringify(u),/Quote|Earlier|Ask|profile|System/);
  assert.equal(contextCapacity(u).warning,true);
  assert.equal(contextCapacity(u,10).remaining,10);
  assert.deepEqual(contextCapacity({...u,windowTokens:undefined}),{});
});
test('empty, large and unknown context and contradictory provider counts',()=>{
  const make=(input:string)=>measureContextUsage(buildChatPayload({model:'unknown',stream:false,system:'',input}))!;
  assert.equal(make('').contentBytes,0);
  assert.equal(make('').estimatedTokens,0);
  assert.equal(make('я'.repeat(100000)).contentBytes,200000);
  assert.equal(make('x').windowTokens,undefined);
  assert.equal(make('x').generationReserve,undefined);
  assert.equal(measureContextUsage({}),undefined);
  const u={...make('A long fictional question with many words'),windowTokens:5};
  assert.ok(u.estimatedTokens>5);
  assert.equal(contextCapacity(u).warning,true);
  // Deliberately contradictory reported usage remains separate from the estimate.
  assert.equal(contextCapacity(u,1).warning,false);
  assert.ok(u.estimatedTokens>5);
});
test('draft preview follows enabled direct sources and marks unresolved inputs',()=>{
  const graph={formatVersion:1,name:'Draft',viewport:{x:0,y:0,zoom:1},bindings:[],nodes:[
    {id:'text',type:'core.text',version:'1.0.0',label:'Text',position:{x:0,y:0},config:{text:'Hello world'}},
    {id:'llm',type:'core.llm',version:'1.0.0',label:'LLM',position:{x:1,y:0},config:{systemPrompt:''}},
    {id:'dynamic',type:'core.human-interlock',version:'1.0.0',label:'Dynamic',position:{x:0,y:1},config:{}}
  ],edges:[{id:'a',source:'text',sourcePort:'text',target:'llm',targetPort:'input',enabled:true,order:0}]} as Workflow;
  const node=graph.nodes[1]!;
  assert.deepEqual(previewContextUsage(graph,node),{estimatedTokens:4,incomplete:false});
  graph.edges.push({id:'b',source:'dynamic',sourcePort:'context',target:'llm',targetPort:'context',enabled:true,order:0});
  assert.equal(previewContextUsage(graph,node)?.incomplete,true);
  graph.edges[1]!.enabled=false;
  assert.equal(previewContextUsage(graph,node)?.incomplete,false);
});
