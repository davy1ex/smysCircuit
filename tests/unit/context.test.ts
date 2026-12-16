import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry } from '@circuits/components';
import type { ArtifactValue } from '@circuits/contracts';
import type { InferenceRequest } from '@circuits/component-sdk';

const signal=new AbortController().signal;
const value=(type:ArtifactValue['type'],v:unknown):ArtifactValue=>({type,value:v});
test('typed sources and adapters preserve explicit values and order',async()=>{
  const r=createRegistry();
  for(const [type,config,port,expected] of [
    ['core.prompt',{text:'system'},'text',value('text','system')],
    ['core.provider',{profileAlias:'local'},'model',value('model-ref','local')],
    ['core.context',{text:'opinion'},'context',value('context','opinion')],
    ['core.memory',{messages:[{role:'assistant',content:'a'},{role:'user',content:'b'}]},'messages',value('messages',[{role:'assistant',content:'a'},{role:'user',content:'b'}])]
  ] as const) {
    const d=r.get(type,'1.0.0')!;
    assert.equal(d.config.safeParse(config).success,true);
    const out=await d.execute({config,inputs:{},signal,services:{}});
    assert.deepEqual(out[port],expected);
  }
  assert.equal(r.get('core.memory','1.0.0')!.config.safeParse({messages:[{role:'system',content:'x'}]}).success,false);
  const join=r.get('core.join-text','1.0.0')!;
  assert.deepEqual(await join.execute({config:{},inputs:{items:[value('text','a'),value('text','b')]},signal,services:{}}),{text:value('text','a\n\nb')});
  await assert.rejects(join.execute({config:{},inputs:{items:[value('json',1)]},signal,services:{}}));
  const adapter=r.get('core.context-from-text','1.0.0')!;
  assert.deepEqual(await adapter.execute({config:{},inputs:{text:[value('text','x')]},signal,services:{}}),{context:value('context','x')});
});
test('inference uses connected overrides and only explicitly supplied context and memory',async()=>{
  const d=createRegistry().get('core.llm','1.0.0')!;
  assert.deepEqual(d.manifest.inputs.map(p=>p.id),['input','system','context','memory','model']);
  const config={modelMode:'inline',profileAlias:'fallback',systemMode:'inline',systemPrompt:'fallback system'};
  let captured:InferenceRequest|undefined;
  const services={infer:async(req:InferenceRequest)=>{captured=req;return 'answer';}};
  await d.execute({config,inputs:{input:[value('text','task')]},signal,services});
  assert.deepEqual(captured,{profileAlias:'fallback',system:'fallback system',input:'task'});
  await d.execute({config,inputs:{input:[value('text','task')],system:[value('text','')],model:[value('model-ref','chosen')],
    context:[value('context','one'),value('context','two')],memory:[value('messages',[{role:'user',content:'prior'}])]},signal,services});
  assert.deepEqual(captured,{profileAlias:'chosen',system:'',input:'task',context:['one','two'],memory:[{role:'user',content:'prior'}]});
});
