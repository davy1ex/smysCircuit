import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeSearxng} from '../../apps/server/src/modules/research/searxng.ts';

test('SearXNG exposes unavailable engines and excludes off-domain results',()=>{
  const result=normalizeSearxng({query:'local models',domain:'reddit.com',limit:5},{
    results:[{url:'https://example.com/',title:'Local models'}],
    unresponsive_engines:[['google','access denied'],['duckduckgo','Suspended: access denied'],['unsafe\n','error']]
  });
  assert.equal(result.hits.length,0);
  assert.ok(result.warnings.some(w=>w.includes('google, duckduckgo')));
  assert.ok(result.warnings.some(w=>w.includes('requested domain reddit.com')));
  assert.ok(result.warnings.every(w=>!w.includes('unsafe')));
});
