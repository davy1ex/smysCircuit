import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeUsage,measuredCost,summarizeInference,modelPriceSchema} from '@circuits/contracts';

test('usage and tariff preserve unknown and explicit zero',()=>{
  const price=modelPriceSchema.parse({inputPerMillion:2,outputPerMillion:8,currency:'USD',source:'Fixture'});
  assert.deepEqual(normalizeUsage({prompt_tokens:0,completion_tokens:3,total_tokens:3,cached_tokens:0,reasoning_tokens:-1}),{input:0,output:3,total:3,cached:0});
  assert.equal(measuredCost({input:4,output:3},price),0.000032);
  assert.equal(measuredCost({input:4},price),undefined);
  assert.equal(measuredCost({input:4,output:3},{...price,inputPerMillion:0,outputPerMillion:0}),0);
  assert.equal(modelPriceSchema.safeParse({...price,inputPerMillion:-1}).success,false);
  const a={metrics:{providerId:'p',providerName:'P',requestedModel:'m',status:'succeeded' as const,usageComplete:true,startedAt:'now',timingSource:'client' as const,usage:{total:7},price,cost:0.1}};
  assert.equal(summarizeInference([a,a,{}]).total,14);
  assert.equal(summarizeInference([a,{request:{}}]).total,undefined);
  assert.equal(summarizeInference([a,{request:{}}]).costs,undefined);
});
