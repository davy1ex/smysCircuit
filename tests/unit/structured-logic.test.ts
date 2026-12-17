import test from 'node:test';
import assert from 'node:assert/strict';
import {BOOLEAN,NUMBER,STRUCTURED,jsonShapeSchema,structuredJsonSchema,validateShape} from '@circuits/contracts';
import {structuredInference,fieldExtractor,comparator,booleanLogic} from '@circuits/components';
import type {ComponentContext} from '@circuits/component-sdk';

const shape={type:'object',properties:{correct:{type:'boolean'},feedback:{type:'string'}},required:['correct','feedback'],additionalProperties:false} as const;
const ctx=(config:Record<string,unknown>,inputs:ComponentContext['inputs']={},infer?:ComponentContext['services']['infer']):ComponentContext=>({
  config,inputs,signal:new AbortController().signal,services:{infer}
});
test('bounded JSON and supported schemas reject invalid values without coercion',()=>{
  assert.equal(structuredJsonSchema.safeParse({x:Infinity}).success,false);
  assert.equal(structuredJsonSchema.safeParse(JSON.parse('{"__proto__":1}')).success,false);
  assert.equal(jsonShapeSchema.safeParse(shape).success,true);
  assert.equal(jsonShapeSchema.safeParse({...shape,extra:true}).success,false);
  assert.deepEqual(validateShape(jsonShapeSchema.parse(shape),{correct:'false',feedback:'x'}),['$.correct expected boolean']);
});
test('structured inference preserves failure and never retries',async()=>{
  let calls=0;
  const config={profileAlias:'fixture',systemPrompt:'',schema:JSON.stringify(shape),mode:'local'};
  const input={input:[{type:'text',value:'answer'}]};
  const infer=async()=>{calls++;return 'not json';};
  await assert.rejects(structuredInference.execute(ctx(config,input,infer)),/malformed JSON/);
  assert.equal(calls,1);
  await assert.rejects(structuredInference.execute(ctx(config,input,async()=>'{"correct":"false","feedback":"x"}')),/expected boolean/);
  assert.deepEqual((await structuredInference.execute(ctx(config,input,async()=>'{"correct":false,"feedback":"Try again"}'))).result?.value,{correct:false,feedback:'Try again'});
});
test('field extraction, comparison and Boolean operations use typed values',async()=>{
  const data={data:[{type:STRUCTURED,value:{correct:false}}]};
  assert.equal((await fieldExtractor.execute(ctx({field:'correct',type:'boolean'},data))).boolean?.value,false);
  await assert.rejects(fieldExtractor.execute(ctx({field:'missing',type:'boolean'},data)),/Missing field/);
  await assert.rejects(fieldExtractor.execute(ctx({field:'correct',type:'number'},data)),/mismatch/);
  const numbers={left:[{type:NUMBER,value:5}],right:[{type:NUMBER,value:5}]};
  assert.equal((await comparator.execute(ctx({operation:'greater-or-equal'},numbers))).result?.value,true);
  const bools={left:[{type:BOOLEAN,value:false}],right:[{type:BOOLEAN,value:true}]};
  assert.equal((await booleanLogic.execute(ctx({operation:'and'},bools))).result?.value,false);
  assert.equal((await booleanLogic.execute(ctx({operation:'or'},bools))).result?.value,true);
  assert.equal((await booleanLogic.execute(ctx({operation:'not'},bools))).result?.value,true);
});

test('numeric answer check recognizes explicit leading values and leaves reasoning to the evaluator',async()=>{
  const {numericAnswerCheck}=await import('@circuits/components');
  for(const [answer,expected] of [['9',false],['5. Subtract 5',true],['x = 5',true],['Subtract 5 first',false],['5.2',false]] as const) {
    const result=await numericAnswerCheck.execute(ctx({}, {answer:[{type:'text',value:answer}],expected:[{type:NUMBER,value:5}]}));
    assert.equal(result.matches?.value,expected);
  }
});
