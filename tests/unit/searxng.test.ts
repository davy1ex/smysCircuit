import test from 'node:test';
import assert from 'node:assert/strict';
import {searchEndpointSchema} from '@circuits/contracts';
import {normalizeSearxng} from '../../apps/server/src/modules/research/searxng.ts';

test('SearXNG normalization checks domains and dates and preserves partial results',()=>{
  const result=normalizeSearxng({query:'test',domain:'example.org',after:'2024-01-01',before:'2025-12-31',limit:3},{
    unresponsive_engines:[['google','timeout']],
    results:[
      {title:'<b>Current</b>',url:'https://sub.example.org/a',content:'A &amp; B',publishedDate:'2025-01-02T12:00:00Z'},
      {title:'Unknown',url:'https://example.org/b'},
      {title:'Old',url:'https://example.org/c',publishedDate:'2020-01-01'},
      {title:'Wrong',url:'https://notexample.org/a'},
      {title:'Unsafe',url:'http://example.org/a'},
      {title:'Duplicate',url:'https://example.org/b'}
    ]
  });
  assert.equal(result.provider,'searxng');
  assert.deepEqual(result.hits.map(h=>h.title),['Current','Unknown']);
  assert.equal(result.hits[0]?.published,'2025-01-02');
  assert.equal(result.hits[0]?.description,'A & B');
  assert.ok(result.warnings.some(w=>w.includes('engines did not respond')));
  assert.ok(result.warnings.some(w=>w.includes('Date unknown')));
  assert.throws(()=>normalizeSearxng({query:'x',limit:1},{error:'bad'}));
});

test('configured endpoints allow explicit local URLs and reject credentials and non-HTTP schemes',()=>{
  assert.equal(searchEndpointSchema.parse('http://127.0.0.1:8080/'),'http://127.0.0.1:8080');
  assert.equal(searchEndpointSchema.parse('https://search.example.org/prefix/'),'https://search.example.org/prefix');
  for(const url of ['file:///tmp/x','http://user:pass@localhost','https://example.org/?token=x','https://example.org/#x','not a URL'])
    assert.equal(searchEndpointSchema.safeParse(url).success,false,url);
});

test('search endpoint trust does not allow reading private result pages',async()=>{
  const {BraveResearchGateway}=await import('../../apps/server/src/modules/research/gateway.ts');
  const gateway=new BraveResearchGateway({} as import('../../apps/server/src/shared/store.ts').Store);
  await assert.rejects(gateway.read('https://127.0.0.1/private',new AbortController().signal),/public IPv4/);
  await assert.rejects(gateway.read('http://127.0.0.1/private',new AbortController().signal));
});
