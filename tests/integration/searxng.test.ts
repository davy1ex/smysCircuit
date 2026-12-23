import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Run,RunPlan,WorkflowRecord,ResearchStatus} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {searchSearxng} from '../../apps/server/src/modules/research/searxng.ts';

test('configured SearXNG handles JSON errors, graph search, cancellation and restart',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'searxng-test-'));
  let mode:'ok'|'disabled'|'invalid'|'redirect'|'slow'='disabled';
  const requests:URL[]=[];
  let slowStarted=false;
  const upstream=createServer((req,res)=>{
    const url=new URL(req.url!,'http://127.0.0.1');requests.push(url);
    if(!url.searchParams.has('q') && mode!=='disabled' && mode!=='invalid' && mode!=='redirect') {
      res.writeHead(400,{'content-type':'application/json'}).end(JSON.stringify({error:'No query'}));return;
    }
    if(mode==='slow') {slowStarted=true;return;}
    if(mode==='disabled') {res.writeHead(403).end();return;}
    if(mode==='redirect') {res.writeHead(302,{location:'http://127.0.0.1:1/'}).end();return;}
    if(mode==='invalid') {res.end('<html>bad</html>');return;}
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({results:[
      {title:'One',url:'https://example.org/one',content:'Evidence',publishedDate:'2025-06-01T00:00:00Z'},
      {title:'Unknown',url:'https://example.org/two',content:'Snippet'},
      {title:'Outside',url:'https://other.org/a'}
    ],unresponsive_engines:[['one','timeout']]}));
  });
  await new Promise<void>(r=>upstream.listen(0,'127.0.0.1',r));
  const endpoint='http://127.0.0.1:'+(upstream.address() as AddressInfo).port;
  let app=createApp({directory});
  async function call<T>(method:'GET'|'POST'|'PUT',path:string,body?:unknown,expected=200):Promise<T> {
    const response=await app.app.inject({method,url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(response.statusCode,expected,response.body);return response.json() as T;
  }
  async function wait(id:string):Promise<Run> {
    for(let i=0;i<200;i++) {
      const run=await call<Run>('GET','/runs/'+id);
      if(!['queued','running'].includes(run.status)) return run;
      await new Promise(r=>setTimeout(r,10));
    }
    throw new Error('Run timeout');
  }
  try {
    await call('PUT','/research/provider',{provider:'searxng',endpoint},403);
    let status=await call<ResearchStatus>('PUT','/research/provider',{provider:'searxng',endpoint,trustEndpoint:true});
    assert.equal(status.configured,false);
    status=await call('POST','/research/provider/test',{provider:'searxng'});
    assert.equal(status.searxng.jsonStatus,'disabled');
    mode='invalid';status=await call('POST','/research/provider/test',{provider:'searxng'});
    assert.equal(status.searxng.jsonStatus,'invalid');
    mode='redirect';status=await call('POST','/research/provider/test',{provider:'searxng'});
    assert.equal(status.searxng.jsonStatus,'unavailable');
    mode='ok';status=await call('POST','/research/provider/test',{provider:'searxng'});
    assert.equal(status.configured,true);
    status=await call('PUT','/research/provider',{key:'fixture-brave-key',trustEndpoint:true});
    assert.equal(status.provider,'brave');assert.equal(status.searxng.configured,true);
    status=await call('PUT','/research/provider',{provider:'searxng',endpoint,trustEndpoint:true});
    assert.equal(status.configured,true);assert.equal(status.brave.configured,true);
    assert.ok(!JSON.stringify(status).includes('fixture-brave-key'));
    await searchSearxng(endpoint,{query:'test',limit:1,after:'2025-08-01'},new AbortController().signal,new Date('2026-01-01T00:00:00Z'));
    assert.equal(requests.at(-1)?.searchParams.get('time_range'),'year');
    await searchSearxng(endpoint,{query:'whole web',limit:2},new AbortController().signal);
    assert.equal(requests.at(-1)?.searchParams.get('q'),'whole web');
    const graph=JSON.parse(readFileSync('examples/workflows/31-web-research.json','utf8'));
    graph.nodes=graph.nodes.filter((n:{id:string})=>['input','search'].includes(n.id));
    graph.edges=graph.edges.filter((e:{id:string})=>e.id==='q');
    Object.assign(graph.nodes.find((n:{id:string})=>n.id==='search').config,
      {provider:'searxng',domain:'example.org',after:'2025-01-01',before:'2025-12-31'});
    const w=await call<WorkflowRecord>('POST','/workflows',{graph},201);
    const plan=await call<RunPlan>('POST','/workflows/'+w.id+'/plan',{revision:w.revision});
    assert.ok(plan.webOperations?.[0]?.includes(endpoint));
    const auth={mode:'configured',revision:w.revision,approved:true,webApproved:true,planHash:plan.hash,maxCalls:0};
    const run=await call<Run>('POST','/workflows/'+w.id+'/runs',auth,202);
    const done=await wait(run.id);
    assert.equal(done.status,'succeeded',done.error);
    const result=done.attempts.find(a=>a.nodeId==='search')!.outputs!.results!.value as {provider:string;hits:unknown[]};
    assert.equal(result.provider,'searxng');assert.equal(result.hits.length,2);
    assert.equal(requests.at(-1)?.pathname,'/search');
    assert.match(requests.at(-1)!.searchParams.get('q')!,/^site:example.org /);
    assert.equal(requests.at(-1)?.searchParams.get('format'),'json');
    mode='disabled';
    await call('POST','/workflows/'+w.id+'/runs',auth,422);
    mode='slow';
    const slow=await call<Run>('POST','/workflows/'+w.id+'/runs',auth,202);
    for(let i=0;i<200 && !slowStarted;i++) await new Promise(r=>setTimeout(r,5));
    assert.equal(slowStarted,true);
    await call('POST','/runs/'+slow.id+'/cancel',{});
    assert.equal((await wait(slow.id)).status,'cancelled');
    await app.engine.stop();await app.app.close();
    app=createApp({directory});
    status=await call('GET','/research/provider');
    assert.equal(status.provider,'searxng');assert.equal(status.endpoint,endpoint);assert.equal(status.configured,true);
    await call('PUT','/research/provider',{provider:'searxng',endpoint:'http://127.0.0.1:1',trustEndpoint:true});
    status=await call('POST','/research/provider/test',{provider:'searxng'});
    assert.equal(status.searxng.jsonStatus,'unavailable');
    await call('POST','/workflows/'+w.id+'/runs',auth,422);
    await assert.rejects(searchSearxng(endpoint,{query:'x',limit:1},AbortSignal.abort()));
  } finally {
    await app.engine.stop();await app.app.close();
    upstream.closeAllConnections();await new Promise<void>(r=>upstream.close(()=>r()));
    rmSync(directory,{recursive:true,force:true});
  }
});
