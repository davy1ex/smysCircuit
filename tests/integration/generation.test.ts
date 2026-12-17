import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../../apps/server/src/shared/store.ts';
import {Providers} from '../../apps/server/src/modules/providers/infrastructure/provider.ts';
import {resolveGeneration} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('dialect mappings send validated fields and never retry rejected configurations',async()=>{
  const f=await fixture('json');const dir=mkdtempSync(join(tmpdir(),'generation-'));
  const store=new Store(dir);const providers=new Providers(store);
  try {
    const p=providers.save({alias:'test',endpoint:f.endpoint,model:'fixture',stream:false,dialect:'lm-studio',
      runtimeLimits:{maxOutputTokens:128},generationDefaults:{sampling:{seed:0,temperature:0.5}}});
    const generation=resolveGeneration({dialect:'lm-studio',legacyMax:128,profile:p.generationDefaults,
      connected:{sampling:{temperature:0,top_k:4,repetition_penalty:1.2},options:{stop:['END']}}});
    await providers.infer(p,'system','task',new AbortController().signal,()=>{},()=>{},()=>{}, {generation});
    assert.equal(f.requests.length,1);
    const body=f.requests[0]!.body;
    assert.equal(body.temperature,0);assert.equal(body.seed,0);assert.equal(body.top_k,4);
    assert.equal(body.repeat_penalty,1.2);assert.equal(body.max_tokens,128);assert.deepEqual(body.stop,['END']);
    assert.throws(()=>providers.save({alias:'bad',endpoint:f.endpoint,model:'fixture',stream:false,dialect:'generic',
      generationDefaults:{sampling:{top_k:4}}}),/unsupported/);
    await assert.rejects(providers.infer(p,'','task',new AbortController().signal,()=>{},()=>{},()=>{},
      {generation:{...generation,effective:{sampling:{min_p:0.2}}}}),/unsupported/);
    assert.equal(f.requests.length,1);
    const v=providers.save({alias:'vllm',endpoint:f.endpoint,model:'fixture',stream:false,dialect:'vllm'});
    const flags=resolveGeneration({dialect:'vllm',connected:{options:{include_stop_str_in_output:false}}});
    await providers.infer(v,'','task',new AbortController().signal,()=>{},()=>{},()=>{},{generation:flags});
    assert.equal(f.requests[1]!.body.include_stop_str_in_output,false);
    const updated=providers.save({alias:'vllm',endpoint:f.endpoint,model:'fixture',stream:false},v.id);
    assert.equal(updated.dialect,'vllm');
  } finally {store.close();rmSync(dir,{recursive:true,force:true});await f.close();}
});
