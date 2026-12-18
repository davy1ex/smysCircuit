import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from '../../apps/server/src/shared/store.ts';
import {Providers} from '../../apps/server/src/modules/providers/infrastructure/provider.ts';
import {measureContextUsage,makeContextDocument,normalizeUsage,contextCapacity} from '@circuits/contracts';
import type {Dialect} from '@circuits/contracts';
import {fixture,fixtureUsage,fixtureTokenCount} from '../fixtures/provider.ts';

test('local dialect fixtures report their own defined counts for JSON and streaming',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'context-dialects-'));
  const store=new Store(dir), providers=new Providers(store);
  const f=await fixture('json',undefined,1,false,fixtureUsage);
  const doc=await makeContextDocument({sourceId:'fictional-note',label:'Public note',text:'The room opens on Monday.',sensitivity:'normal'});
  const memory=[{role:'assistant' as const,content:'The plan is ready.'}];
  let trace:unknown;
  try {
    for(const dialect of ['lm-studio','openai','generic'] satisfies Dialect[]) for(const stream of [false,true]) {
      f.setMode(stream?'stream':'json');
      const p=providers.save({alias:dialect+' '+String(stream),endpoint:f.endpoint,model:'fixture-model',stream,dialect,
        runtimeLimits:{contextWindowTokens:500,maxOutputTokens:50}});
      let payload:Record<string,unknown>|undefined;
      const reports:Record<string,number>[]=[];
      await providers.infer(p,'Answer briefly.','Plan a fictional reading room.',new AbortController().signal,()=>{},u=>reports.push(u),
        body=>{payload=body;},{context:[doc],memory});
      const sent=f.requests.at(-1)!.body;
      assert.deepEqual(payload,sent);
      assert.equal(!!sent.stream_options,stream && dialect==='openai');
      const usage=normalizeUsage(reports.at(-1)!);
      const expected=fixtureUsage(sent,'# Result\n\nExact text.');
      assert.equal(usage.input,expected.prompt_tokens);
      assert.equal(usage.total,expected.total_tokens);
      const local=measureContextUsage(sent,{context:[doc],memory,windowTokens:p.runtimeLimits.contextWindowTokens})!;
      assert.equal(contextCapacity(local,usage.input).remaining,500-usage.input!-50);
      if(!stream) for(const text of ['Hello world','Привет мир','const x = 1;','Hello мир = 42']) {
        let inputCount:number|undefined;
        await providers.infer(p,'',text,new AbortController().signal,()=>{},u=>{inputCount=normalizeUsage(u).input;},()=>{});
        const actual=f.requests.at(-1)!.body;
        assert.equal(inputCount,fixtureUsage(actual,'').prompt_tokens);
        assert.ok(measureContextUsage(actual)!.estimatedTokens>0);
      }
      if(dialect==='openai' && !stream) {
        const messages=sent.messages as {role:string;content:string}[];
        trace={description:'Actual loopback request. All text is fictional public fixture data.',
          request:sent,providerUsage:usage,localEstimate:local.estimatedTokens,method:local.method,
          calculations:{fixtureTokenizer:'Unicode words, numbers and individual punctuation; 3 tokens per message plus 3 reply priming',
            prompt:3+messages.reduce((n,m)=>n+3+fixtureTokenCount(m.role)+fixtureTokenCount(m.content),0),
            messages:messages.map(m=>({role:m.role,roleTokens:fixtureTokenCount(m.role),contentTokens:fixtureTokenCount(m.content),framing:3})),
            replyPriming:3,localCategoryTokens:local.categoryTokens,
            contentBytes:messages.reduce((n,m)=>n+Buffer.byteLength(m.content),0),generationReserve:50,
            configuredWindow:500,remaining:contextCapacity(local,usage.input).remaining}};
      }
    }
    const p=providers.save({alias:'missing',endpoint:f.endpoint,model:'fixture-model',stream:true,dialect:'openai'});
    f.setMode('no-usage');
    let reports=0;
    await providers.infer(p,'','No usage',new AbortController().signal,()=>{},()=>reports++,()=>{});
    assert.equal(reports,0);
    if(process.env.CAPTURE_C007_21_TRACE) writeFileSync('docs/examples/c007-2-1-fixture-request.json',JSON.stringify(trace,null,2)+'\n');
  } finally {store.close();rmSync(dir,{recursive:true,force:true});await f.close();}
});

test('deliberately contradictory provider usage is preserved as reported',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'context-contradiction-'));
  const store=new Store(dir), providers=new Providers(store);
  // The legacy fixture intentionally reports four input tokens for every request.
  const f=await fixture('json');
  try {
    const p=providers.save({alias:'contradiction',endpoint:f.endpoint,model:'fixture',stream:false});
    let reported:number|undefined;
    await providers.infer(p,'System instructions','A long fictional question '.repeat(30),new AbortController().signal,
      ()=>{},u=>{reported=normalizeUsage(u).input;},body=>{
        assert.ok(measureContextUsage(body)!.estimatedTokens>4);
      });
    assert.equal(reported,4);
  } finally {store.close();rmSync(dir,{recursive:true,force:true});await f.close();}
});
