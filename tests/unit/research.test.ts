import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearch,publicIPv4} from '../../apps/server/src/modules/research/gateway.ts';
import {chatSearchFromText,searchConfigSchema} from '@circuits/contracts';

test('search filters domains and page age while retaining unknown dates honestly',()=>{
  const config={query:'thinking',domain:'reddit.com',after:'2024-01-01',before:'2026-01-01',limit:5};
  const result=normalizeSearch(config,{web:{results:[
    {title:'Good',url:'https://www.reddit.com/a',page_age:'2025-01-01'},
    {title:'Unknown',url:'https://reddit.com/b',page_age:null},
    {title:'Old',url:'https://reddit.com/c',page_age:'2020-01-01'},
    {title:'Wrong',url:'https://notreddit.com/a'},
    {title:'Unsafe',url:'http://reddit.com/d'}
  ]}});
  assert.equal(result.hits.length,2);
  assert.equal(result.hits[0]?.pageDate,'2025-01-01');
  assert.equal(result.hits[0]?.published,undefined);
  assert.ok(result.warnings.some(w=>w.includes('unknown')));
  assert.deepEqual(normalizeSearch(config,{}).hits,[]);
  assert.equal(searchConfigSchema.safeParse({...config,after:'2026-02-01'}).success,false);
});
test('public destination checks reject private, special and IPv6 addresses',()=>{
  for(const ip of ['127.0.0.1','10.1.1.1','169.254.169.254','192.168.1.1','100.64.1.1','172.31.0.1','::1','0.0.0.0','224.0.0.1'])
    assert.equal(publicIPv4(ip),false,ip);
  assert.equal(publicIPv4('8.8.8.8'),true);
});
test('chat recognizes platform and rolling period without a model call',()=>{
  assert.deepEqual(chatSearchFromText('Search Reddit for thinking discussions over the last two years',new Date('2026-12-19T00:00:00Z')),
    {domain:'reddit.com',after:'2024-12-19',before:'2026-12-19',limit:5,maxPages:3});
});

test('inspection labels failed reads, limits pages and propagates cancellation',async()=>{
  const {inspectSources}=await import('@circuits/components');
  const search=normalizeSearch({query:'test',limit:3},{web:{results:[
    {title:'One',url:'https://example.org/1'},{title:'Two',url:'https://example.org/2',description:'Snippet'},
    {title:'Three',url:'https://example.org/3'}
  ]}});
  const controller=new AbortController();
  const ctx={config:{maxPages:2},inputs:{results:[{type:'core.web-search-result@1.0.0',value:search}]},signal:controller.signal,
    services:{async webRead(url:string) {if(url.endsWith('/2')) throw new Error('Timed out');return 'x'.repeat(14000);}}};
  const output=await inspectSources.execute(ctx);
  const research=output.research!.value as import('@circuits/contracts').ResearchResult;
  assert.deepEqual(research.sources.map(s=>s.status),['read','failed','skipped']);
  assert.equal(research.sources[0]?.truncated,true);
  assert.equal(research.sources[1]?.error,'Timed out');
  const docs=output.context!.value as import('@circuits/contracts').Context;
  assert.match(docs[1]!.text,/Search snippet only/);
  controller.abort();
  await assert.rejects(inspectSources.execute(ctx));
});

test('Brave distinguishes key, rate and provider errors',async()=>{
  const {braveHttpError}=await import('../../apps/server/src/modules/research/gateway.ts');
  assert.equal(braveHttpError(401).code,'WEB_KEY');
  assert.equal(braveHttpError(403).code,'WEB_KEY');
  assert.equal(braveHttpError(429).code,'WEB_RATE');
  assert.equal(braveHttpError(500).code,'WEB_PROVIDER');
});
