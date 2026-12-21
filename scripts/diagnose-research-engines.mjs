import {mkdirSync} from 'node:fs';
if(!process.argv.includes('--allow-live-local')) {console.error('Pass --allow-live-local to run live network diagnostics.');process.exit(1);}
mkdirSync('.data',{recursive:true});
import {writeFileSync} from 'node:fs';
import {normalizeSearxng} from '../apps/server/src/modules/research/searxng.ts';
const endpoint='http://127.0.0.1:8080';
const queries=['LM Studio local models discussion','llama.cpp quantization performance','Apple Silicon local LLM inference','RAG evaluation retrieval quality'];
const cases=queries.map(query=>({query})).concat(['bing','duckduckgo','google'].map(engine=>({query:queries[0],engine})));
const records=[];
for(const {query,engine} of cases) {
 const u=new URL('/search',endpoint);u.searchParams.set('q','site:reddit.com '+query);u.searchParams.set('format','json');if(engine)u.searchParams.set('engines',engine);
 const record={query,engine:engine??'default',url:u.href};
 try {
  const response=await fetch(u,{signal:AbortSignal.timeout(35000)});record.status=response.status;const raw=await response.json();record.raw=raw;
  const normalized=normalizeSearxng({query,domain:'reddit.com',limit:10},raw);record.filtered=normalized;
  const counts={};for(const hit of raw.results??[]) for(const e of hit.engines??[hit.engine??'unknown']) {counts[e]??={all:0,reddit:0};counts[e].all++;try{const host=new URL(hit.url).hostname;if(host==='reddit.com'||host.endsWith('.reddit.com'))counts[e].reddit++;}catch{/* Ignore malformed result URLs. */}}
  record.engineCounts=counts;record.unresponsive=raw.unresponsive_engines??[];
 }catch(e){record.error=String(e);}
 records.push(record);writeFileSync('.data/c008-searx-probe.json',JSON.stringify(records,null,2));
 console.log(query,engine??'default',record.status,JSON.stringify(record.engineCounts), 'filtered',record.filtered?.hits.length,'unresponsive',JSON.stringify(record.unresponsive),record.error??'');
}
