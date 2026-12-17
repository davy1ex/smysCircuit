import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveGeneration,buildChatPayload,samplingConfigSchema,providerCapabilities} from '@circuits/contracts';

test('generation precedence preserves zero and maps only documented dialect fields',()=>{
  const r=resolveGeneration({dialect:'lm-studio',legacyMax:1024,
    profile:{sampling:{temperature:1,seed:0},options:{maxOutputTokens:512}},
    local:{sampling:{temperature:0.5}},connected:{sampling:{temperature:0,top_k:4,repetition_penalty:1.2}}});
  assert.deepEqual(r.apiFields,{temperature:0,seed:0,top_k:4,repeat_penalty:1.2,max_tokens:512});
  assert.equal(r.sources.temperature,'connected');assert.equal(r.sources.seed,'provider profile');
  assert.equal(resolveGeneration({dialect:'openai',local:{options:{maxOutputTokens:42,reasoning_effort:'low'}}}).apiFields.max_completion_tokens,42);
  assert.throws(()=>resolveGeneration({dialect:'generic',connected:{sampling:{top_k:2}}}),/unsupported/);
  assert.throws(()=>resolveGeneration({dialect:'openai',reasoningModel:true,local:{sampling:{temperature:1}}}),/unsupported/);
  assert.throws(()=>resolveGeneration({dialect:'generic',legacyMax:100,local:{options:{maxOutputTokens:101}}}),/profile limit/);
  assert.equal(providerCapabilities('vllm').fields.min_p?.field,'min_p');
  assert.equal(samplingConfigSchema.safeParse({top_k:1.5}).success,false);
  assert.deepEqual(resolveGeneration({dialect:'generic'}).apiFields,{});
  assert.throws(()=>buildChatPayload({model:'x',stream:false,system:'',input:'',apiFields:{model:'override'}}));
});
