import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatPayload,measureContextUsage,contextCapacity,makeContextDocument} from '@circuits/contracts';

test('content accounting partitions actual UTF-8 bytes including escaped context framing',async()=>{
  const doc=await makeContextDocument({sourceId:'a',label:'Notes',text:'Quote " and 🌧\n',sensitivity:'normal'});
  const knowledge={...doc,provenance:{kind:'profile' as const,resourceId:'profile',sectionId:'section',revision:1},sensitivity:'private' as const};
  const memory=[{role:'assistant' as const,content:'Earlier café'}];
  const payload=buildChatPayload({model:'model-a',stream:false,system:'System',input:'Ask "🌧"',context:[doc,knowledge],memory,maxOutputTokens:20});
  const u=measureContextUsage(payload,{context:[doc,knowledge],memory,windowTokens:40})!;
  const expected=payload.messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0);
  assert.equal(u.contentBytes,expected);
  assert.equal(Object.values(u.categories).reduce((a,b)=>a+b,0),expected);
  assert.equal(u.estimatedTokens,Math.ceil(expected/4));
  assert.equal(u.fragments.filter(f=>f.category==='knowledge').length,1);
  assert.ok(u.fragments.find(f=>f.category==='knowledge')?.private);
  assert.doesNotMatch(JSON.stringify(u),/Quote|Earlier|Ask|profile|System/);
  assert.equal(contextCapacity(u).warning,true);
  assert.equal(contextCapacity(u).remaining,40-Math.ceil(expected/4)-20);
  assert.deepEqual(contextCapacity({...u,windowTokens:undefined}),{});
});
test('empty and large content, unknown limits and missing payload',()=>{
  const make=(input:string)=>measureContextUsage(buildChatPayload({model:'unknown',stream:false,system:'',input}))!;
  assert.equal(make('').contentBytes,0);
  assert.equal(make('').estimatedTokens,0);
  assert.equal(make('я'.repeat(100000)).contentBytes,200000);
  assert.equal(make('x').windowTokens,undefined);
  assert.equal(make('x').generationReserve,undefined);
  assert.equal(measureContextUsage({}),undefined);
});
