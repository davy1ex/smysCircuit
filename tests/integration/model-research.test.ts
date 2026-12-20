import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdtempSync,rmSync,readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Provider,Run,RunPlan,RunScope,WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {researchFixture} from '../fixtures/research.ts';

for(const stream of [false,true]) test('model research conversation via '+(stream?'stream':'JSON'),async()=>{
  const directory=mkdtempSync(join(tmpdir(),'model-research-'));
  const requests:Record<string,unknown>[]=[];
  const replies:Array<{name:string;args:object}|string>=[
    {name:'web_search',args:{query:'SMYS discussions',domain:'reddit.com',after:'2024-12-20',before:'2026-12-20'}},
    {name:'inspect_sources',args:{index:2}},'Обсуждения источника.',
    {name:'inspect_sources',args:{index:2}},'Во втором источнике обсуждают практику.',
    'Второй источник отличается от первого.',
    'Иными словами, подходы различаются.',
    'Сегодня воскресенье.'
  ];
  const provider=createServer((req,res)=>{
    const chunks:Buffer[]=[];req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      const body=JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>;
      requests.push(body);
      const reply=replies.shift() ?? 'Unexpected request';
      const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n';
      if(body.stream) {
        res.writeHead(200,{'content-type':'text/event-stream'});
        if(typeof reply==='string') res.write(frame({choices:[{delta:{content:reply}}]}));
        else {
          const args=JSON.stringify(reply.args),half=Math.floor(args.length/2);
          res.write(frame({choices:[{delta:{tool_calls:[{index:0,id:'call-1',type:'function',function:{name:reply.name,arguments:args.slice(0,half)}}]}}]}));
          res.write(frame({choices:[{delta:{tool_calls:[{index:0,function:{arguments:args.slice(half)}}]}}]}));
        }
        res.end(frame({choices:[{delta:{},finish_reason:typeof reply==='string'?'stop':'tool_calls'}]})+'data: [DONE]\n\n');
      } else {
        res.writeHead(200,{'content-type':'application/json'});
        res.end(JSON.stringify({choices:[{message:typeof reply==='string'?{content:reply}:{content:null,tool_calls:[{id:'call-1',type:'function',function:{name:reply.name,arguments:JSON.stringify(reply.args)}}]},
          finish_reason:typeof reply==='string'?'stop':'tool_calls'}]}));
      }
    });
  });
  await new Promise<void>(r=>provider.listen(0,'127.0.0.1',r));
  const reads:string[]=[],queries:unknown[]=[];
  const app=createApp({directory,researchGateway:{
    async search(c,s){queries.push(c);return researchFixture.search(c,s);},
    async read(url,s){s.throwIfAborted();reads.push(url);return 'READ PAGE '+url;}
  }});
  let base='';
  async function api<T>(path:string,method='GET',body?:unknown):Promise<T> {
    const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(res.ok,await res.clone().text());return await res.json() as T;
  }
  async function wait(id:string,status:Run['status']) {
    for(let i=0;i<600;i++) {
      const r=await api<Run>('/runs/'+id);
      if(r.status===status) return r;
      if(r.status==='failed') throw new Error(r.error);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw new Error('Timeout '+status);
  }
  try {
    await app.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;
    const p=await api<Provider>('/providers','POST',{alias:'LM fixture',dialect:'lm-studio',
      endpoint:'http://127.0.0.1:'+(provider.address() as AddressInfo).port+'/v1',model:'fixture-tools',stream});
    const graph=JSON.parse(readFileSync('examples/workflows/33-model-driven-research.json','utf8'));
    let w=await api<WorkflowRecord>('/workflows','POST',{graph});
    await api('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});
    w=await api<WorkflowRecord>('/workflows/'+w.id);
    async function turn(text:string,previous?:Run,control?:RunScope['modelResearch']) {
      const scope:RunScope={mode:'workflow',usePins:false,chatTurn:true,...(previous?{continueConversationFrom:previous.id}:{}),...(control?{modelResearch:control}:{})};
      const plan=await api<RunPlan>('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
      let r=await api<Run>('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,approved:true,
        planHash:plan.hash,maxCalls:plan.calls,...(plan.webOperations?.length?{webApproved:true}:{})});
      r=await wait(r.id,'waiting_for_human');
      const interaction=r.attempts.find(a=>a.interaction)!.interaction!;
      await api('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',
        {action:'choose',id:'send',values:{text,recipients:'["assistant"]'}});
      return await wait(r.id,'succeeded');
    }
    const a=await turn('Найди обсуждения SMYS на Reddit за последние два года');
    assert.equal(a.webCalls?.search,1);assert.equal(a.webCalls?.read,1);
    assert.deepEqual(JSON.parse(JSON.stringify(queries[0])),{query:'SMYS discussions',domain:'reddit.com',after:'2024-12-20',before:'2026-12-20',limit:5});
    assert.match(reads[0]!,/unavailable/);
    const firstTools=requests[0]!.tools as {function:{name:string}}[];
    assert.deepEqual(firstTools.map(t=>t.function.name),['web_search']);
    assert.match(JSON.stringify(requests[1]),/Discussion of practice/);
    assert.match(JSON.stringify(requests[2]),/READ PAGE/);
    const b=await turn('Прочитай второй источник подробнее',a);
    assert.equal(b.webCalls?.search ?? 0,0);assert.equal(b.webCalls?.read,1);
    assert.match(JSON.stringify(requests[3]),/inspect_sources/);
    assert.match(JSON.stringify(requests[3]),/Найди обсуждения/);
    const c=await turn('Сравни его с первым',b);
    const d=await turn('Теперь объясни вывод своими словами',c);
    const e=await turn('Какой сегодня день?',d);
    assert.equal(e.webCalls?.search ?? 0,0);
    const final=JSON.stringify(requests[7]);
    assert.match(final,/Какой сегодня день/);assert.match(final,/Time zone:/);assert.match(final,/UTC:/);
    assert.match(final,/Сравни его с первым/);
    assert.match(JSON.stringify(requests[0]),/Answer in the language of the user/);
    assert.ok(app.engine.events(a.id,0).some(ev=>ev.type==='model.tool-selected'));
    // Turning research off retains the conversation and removes all network nodes from the snapshot.
    replies.push('Ответ без поиска.');
    const off=await turn('Обычный вопрос',e,{mode:'off'});
    assert.equal(off.webCalls?.search ?? 0,0);
    assert.equal(requests.at(-1)?.tools,undefined);
    // Explicit search remains usable without native tool selection.
    replies.push('Ответ по результатам.');
    const manual=await turn('Поищи вручную',off,{mode:'manual',query:{query:'manual query',domain:'reddit.com'}});
    assert.equal(manual.webCalls?.search,1);
    replies.push({name:'web_search',args:{query:'first query'}},{name:'web_search',args:{query:'second query'}},'Результат второго поиска.');
    const extra=await turn('Поищи ещё',manual);
    assert.equal(extra.webCalls?.search,2);
    const generic=await api<Provider>('/providers','POST',{alias:'generic fixture',dialect:'generic',
      endpoint:'http://127.0.0.1:'+(provider.address() as AddressInfo).port+'/v1',model:'fixture-generic',stream});
    w=await api<WorkflowRecord>('/workflows','POST',{graph});
    await api('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:generic.id});
    w=await api<WorkflowRecord>('/workflows/'+w.id);
    replies.push('Ответ без инструментов.');
    const fallback=await turn('Какой сегодня день?');
    assert.equal(fallback.webCalls?.search ?? 0,0);
    assert.equal(requests.at(-1)?.tools,undefined);

    if(process.env.CAPTURE_MODEL_RESEARCH) {
      const dir='.data/model-research';mkdirSync(dir,{recursive:true});
      writeFileSync(join(dir,'fixture-evidence.json'),JSON.stringify({requests,queries,reads,
        events:[a,b,c,d,e,off,manual].map(r=>({run:r.id,events:app.engine.events(r.id,0).filter(ev=>['model.tool-selected','request.sent','artifact.committed'].includes(ev.type))}))},null,2));
    }
  } finally {await app.engine.stop();await app.app.close();await new Promise<void>((r,j)=>provider.close(e=>e?j(e):r()));rmSync(directory,{recursive:true,force:true});}
});
