import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Provider,Run,RunPlan,WorkflowRecord,SearchConfig,Workflow} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {readTemplate} from '../../apps/server/src/modules/workflows/templates/catalog.ts';
import {toolProvider} from '../fixtures/tool-provider.ts';
import type {ToolReply} from '../fixtures/tool-provider.ts';

for(const dialect of ['lm-studio','openai'] as const) test('standalone researcher uses bounded tools via '+dialect,async()=>{
  const directory=mkdtempSync(join(tmpdir(),'researcher-'));
  const replies:ToolReply[]=[];
  const model=await toolProvider(replies);
  const queries:SearchConfig[]=[],reads:string[]=[];
  let empty=false,fail=false;
  const app=createApp({directory,researchGateway:{
    async search(c,s) {
      s.throwIfAborted();queries.push(c);
      if(fail) throw new Error('Search fixture failed');
      return {query:c.query,domain:c.domain,limit:c.limit,provider:'searxng',warnings:[],hits:empty?[]:[
        {title:'Study',url:'https://example.org/study',description:'Study snippet',source:'example.org'},
        {title:'Review',url:'https://example.org/review',description:'Review snippet',source:'example.org'}]};
    },
    async read(url,s){s.throwIfAborted();reads.push(url);return 'Full review evidence';}
  }});
  async function api<T>(method:'GET'|'POST'|'PUT',path:string,body?:unknown,status=200):Promise<T> {
    const r=await app.app.inject({method,url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  }
  async function wait(id:string) {
    for(let i=0;i<500;i++) {
      const r=await api<Run>('GET','/runs/'+id);
      if(!['queued','running'].includes(r.status)) return r;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Run timeout');
  }
  try {
    const p=await api<Provider>('POST','/providers',{alias:'tools',dialect,endpoint:model.endpoint,model:'fixture',stream:dialect==='lm-studio'},201);
    const graph=readTemplate('researcher');
    await api('GET','/template-catalog');
    assert.equal(model.requests.length,0);assert.equal(queries.length,0);
    const w=await api<WorkflowRecord>('POST','/workflows',{graph},201);
    await api('PUT','/workflows/'+w.id+'/provider-bindings/demo-model',{providerId:p.id});
    const saved=await api<WorkflowRecord>('GET','/workflows/'+w.id);
    const plan=await api<RunPlan>('POST','/workflows/'+w.id+'/plan',{revision:saved.revision});
    assert.equal(plan.calls,3);
    const auth={mode:'configured',revision:saved.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls};
    await api('POST','/workflows/'+w.id+'/runs',auth,403);
    assert.equal(model.requests.length,0);assert.equal(queries.length,0);
    async function run(){return wait((await api<Run>('POST','/workflows/'+w.id+'/runs',{...auth,webApproved:true},202)).id);}
    replies.push({name:'web_search',args:{query:'spaced repetition evidence',domain:''}},
      {name:'inspect_sources',args:{index:2}},'Evidence [Review](https://example.org/review)');
    const r=await run();
    assert.equal(r.status,'succeeded',r.error);
    assert.deepEqual(r.webCalls,{search:1,read:1});
    assert.equal(r.calls,3);
    assert.equal(queries[0]?.query,'spaced repetition evidence');assert.equal(queries[0]?.domain,undefined);
    assert.deepEqual(reads,['https://example.org/review']);
    assert.match(JSON.stringify(model.requests[2]),/Full review evidence/);
    assert.match(JSON.stringify(model.requests[2]),/Search snippet/);
    assert.match(JSON.stringify(model.requests[2]),/Current local date/);
    assert.match(JSON.stringify(r.attempts.find(a=>a.nodeId==='answer')?.outputs),/https:\/\/example.org\/review/);
    assert.match(JSON.stringify(model.requests[1]?.tools),/inspect_sources/);
    replies.push({name:'web_search',args:{query:'site research',domain:'example.org'}},'Only snippets support this answer.');
    const scoped=await run();assert.equal(scoped.status,'succeeded');
    assert.equal(queries.at(-1)?.domain,'example.org');assert.equal(scoped.calls,2);
    replies.push({name:'web_search',args:{query:'first query',domain:''}},
      {name:'web_search',args:{query:'refined query',domain:''}},'Refined evidence.');
    const refined=await run();assert.equal(refined.status,'succeeded');
    assert.deepEqual(refined.webCalls,{search:2,read:0});assert.equal(refined.calls,3);
    assert.equal(queries.at(-1)?.query,'refined query');
    empty=true;
    replies.push({name:'web_search',args:{query:'missing evidence',domain:''}},'No results found.');
    const none=await run();assert.equal(none.status,'succeeded');assert.equal(none.webCalls?.read,0);
    assert.match(JSON.stringify(model.requests.at(-1)),/No search results/);
    replies.push('No external evidence needed.');
    const direct=await run();assert.equal(direct.status,'succeeded');assert.equal(direct.calls,1);
    assert.equal(direct.webCalls?.search ?? 0,0);
    replies.push({name:'web_search',raw:'{bad'});
    assert.equal((await run()).status,'failed');
    replies.push({name:'web_search',args:{query:'x',domain:'https://invalid.org'}});
    assert.equal((await run()).status,'failed');
    replies.push({error:true});assert.equal((await run()).status,'failed');
    fail=true;replies.push({name:'web_search',args:{query:'failure',domain:''}});
    assert.equal((await run()).status,'failed');
    assert.deepEqual((await api<WorkflowRecord>('GET','/workflows/'+w.id)).definition,saved.definition);
    fail=false;empty=false;
    async function runCopy(copy:Workflow,providerId=p.id) {
      const created=await api<WorkflowRecord>('POST','/workflows',{graph:copy},201);
      await api('PUT','/workflows/'+created.id+'/provider-bindings/demo-model',{providerId});
      const current=await api<WorkflowRecord>('GET','/workflows/'+created.id);
      const plan=await api<RunPlan>('POST','/workflows/'+created.id+'/plan',{revision:current.revision});
      return wait((await api<Run>('POST','/workflows/'+created.id+'/runs',{mode:'configured',revision:current.revision,
        approved:true,webApproved:true,planHash:plan.hash,maxCalls:plan.calls},202)).id);
    }
    const limited=structuredClone(graph);
    limited.budget!.maxModelCalls=1;
    replies.push({name:'web_search',args:{query:'budget test',domain:''}});
    const budgetRun=await runCopy(limited);
    assert.equal(budgetRun.status,'limited');assert.equal(budgetRun.calls,1);
    const privateGraph=structuredClone(graph);
    privateGraph.nodes.find(n=>n.id==='task')!.type='core.context-to-text';
    privateGraph.nodes.find(n=>n.id==='task')!.config={};
    delete privateGraph.nodes.find(n=>n.id==='task')!.operator;
    privateGraph.nodes.push({id:'private',type:'core.context',version:'1.0.0',label:'Private task',
      position:{x:0,y:0},config:{documents:[{sourceId:'private',label:'Private',text:'PRIVATE TASK',sensitivity:'private'}]}});
    privateGraph.edges.push({id:'private-task',source:'private',sourcePort:'context',target:'task',targetPort:'context',enabled:true,order:0});
    const before=queries.length;
    replies.push({name:'web_search',args:{query:'private task',domain:''}});
    const denied=await runCopy(privateGraph);
    assert.equal(denied.status,'failed');assert.match(denied.error!,/Private inputs cannot be sent/);
    assert.equal(queries.length,before);
    const generic=await api<Provider>('POST','/providers',{alias:'generic',dialect:'generic',endpoint:model.endpoint,model:'fixture',stream:false},201);
    replies.push('Native tools unavailable.');
    const fallback=await runCopy(graph,generic.id);
    assert.equal(fallback.status,'succeeded');assert.equal(model.requests.at(-1)?.tools,undefined);
  } finally {await app.engine.stop();await app.app.close();await model.close();rmSync(directory,{recursive:true,force:true});}
});
