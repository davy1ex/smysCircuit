import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSettingsRegistry,settingsRegistry,effectiveBudget,defaultSampling,resolveGeneration} from '@circuits/contracts';

test('registered settings validate defaults, extensions and export only known values',()=>{
  const r=createSettingsRegistry();
  r.registerCategory({id:'example',label:'Example',description:'Extension settings',order:20});
  const definition={id:'example.enabled',category:'example',label:'Enabled',description:'Enable example',
    scope:'application' as const,schema:r.get('general.animations')!.schema,defaultValue:false,editor:{kind:'boolean' as const}};
  r.register(definition);
  assert.equal(r.resolve({},definition.id).source,'Built-in default');
  assert.equal(r.resolve({[definition.id]:true},definition.id).source,'Application preference');
  assert.throws(()=>r.register(definition));
  assert.throws(()=>r.validate('execution.maxCalls',21));
  assert.throws(()=>r.validate('unknown',true));
  assert.deepEqual(r.export({'general.animations':false,secret:'never export'}),{'general.animations':false});
  assert.deepEqual(effectiveBudget({}),{maxModelCalls:20,activeSeconds:300});
  assert.deepEqual(defaultSampling({'inference.temperature':0,'inference.topP':null}),{sampling:{temperature:0}});
  assert.equal(settingsRegistry.resolve({},'canvas.follow').value,false);
});

test('global sampling remains below profile, local and connected values',()=>{
  const defaults=defaultSampling({'inference.temperature':0.1,'inference.topP':0.7});
  const result=resolveGeneration({dialect:'generic',defaults,profile:{sampling:{temperature:0.2}},
    local:{sampling:{temperature:0.3}},connected:{sampling:{temperature:0,top_p:0.5}}});
  assert.deepEqual(result.effective.sampling,{temperature:0,top_p:0.5});
  assert.deepEqual(result.sources,{temperature:'connected',top_p:'connected'});
  assert.equal(resolveGeneration({dialect:'generic',defaults}).sources.temperature,'application default');
  const restricted=resolveGeneration({dialect:'openai',reasoningModel:true,defaults});
  assert.deepEqual(restricted.apiFields,{});
  assert.ok(restricted.warnings.some(w=>w.includes('omitted')));
  assert.throws(()=>resolveGeneration({dialect:'generic',legacyMax:10,local:{options:{maxOutputTokens:11}}}),/profile limit/);
});
