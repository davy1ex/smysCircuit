import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createApp} from '../apps/server/src/app/server.ts';
if(!process.argv.includes('--allow-live-local')) {
 console.error('This command calls local LM Studio and SearXNG. Pass --allow-live-local to continue.');process.exit(1);
}
mkdirSync('.data',{recursive:true});
const dir=mkdtempSync(join(process.cwd(),'.data/c008-live-'));
const trace={model:[],search:[],turns:[]};
const save=()=>writeFileSync(join(dir,'trace.json'),JSON.stringify(trace,null,2));
async function proxy(target,kind) {
 const server=createServer(async(req,res)=>{
  try {
   const chunks=[];for await(const c of req) chunks.push(c);
   const body=Buffer.concat(chunks).toString();
   const record=kind==='model'?{path:req.url,request:body?JSON.parse(body):null}:{path:req.url};
   trace[kind].push(record);save();
   const upstream=await fetch(target+req.url,{method:req.method,headers:body?{'content-type':'application/json'}:{},...(body?{body}:{}),signal:AbortSignal.timeout(600000)});
   const raw=await upstream.text();
   try {
    const parsed=JSON.parse(raw);
    if(kind==='model' && parsed.choices) {
      record.response={model:parsed.model,usage:parsed.usage,choices:parsed.choices.map(c=>({
        finish_reason:c.finish_reason,message:{role:c.message?.role,content:c.message?.content,tool_calls:c.message?.tool_calls}
      }))};
    } else record.response=parsed;
   } catch {record.response=kind==='search'?raw.slice(0,2000000):'Non-JSON response omitted';}
   record.status=upstream.status;save();
   res.writeHead(upstream.status,{'content-type':upstream.headers.get('content-type')??'application/json'});res.end(raw);
  } catch(e) {res.writeHead(502);res.end(String(e));}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {server,url:'http://127.0.0.1:'+server.address().port};
}
const lm=await proxy('http://127.0.0.1:1234','model');
const sx=await proxy('http://127.0.0.1:8080','search');
const app=createApp({directory:join(dir,'db')});let base;
async function api(path,method='GET',body) {
 const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const t=await r.text();if(!r.ok) throw Error(path+' '+r.status+' '+t.slice(0,1000));return JSON.parse(t);
}
async function wait(id,status) {
 const end=Date.now()+650000;
 while(Date.now()<end) {const r=await api('/runs/'+id);if(r.status===status)return r;if(r.status==='failed'||r.status==='cancelled')throw Error(JSON.stringify({status:r.status,error:r.error,attempts:r.attempts.filter(a=>a.status==='failed').map(a=>({node:a.nodeId,error:a.error}))}));await new Promise(r=>setTimeout(r,500));}
 throw Error('wait timed out');
}
try {
 await app.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+app.app.server.address().port;
 const p=await api('/providers','POST',{alias:'Local Gemma diagnostic',dialect:'lm-studio',endpoint:lm.url+'/v1',model:'google/gemma-4-e4b',stream:false});
 await api('/research/provider','PUT',{provider:'searxng',endpoint:sx.url,trustEndpoint:true});
 const ready=await api('/research/provider/test','POST',{provider:'searxng'});
 if(!ready.configured)throw Error('SearXNG not ready');
 let w=await api('/workflows','POST',{graph:JSON.parse(readFileSync('examples/workflows/33-model-driven-research.json','utf8'))});
 await api('/workflows/'+w.id+'/provider-bindings/demo-model','PUT',{providerId:p.id});w=await api('/workflows/'+w.id);
 let previous;
 for(const question of ['Найди свежие новости о LM Studio','Прочитай второй результат','Чем он отличается от первого?','Найди обсуждения этого на Reddit','Какой сегодня день недели?','123 день найди какой']) {
  console.log('START',question);
  const scope={mode:'workflow',usePins:false,chatTurn:true,...(previous?{continueConversationFrom:previous.id}:{})};
  const plan=await api('/workflows/'+w.id+'/plan','POST',{revision:w.revision,scope});
  let r=await api('/workflows/'+w.id+'/runs','POST',{mode:'configured',revision:w.revision,scope,approved:true,planHash:plan.hash,maxCalls:plan.calls,...(plan.webOperations?.length?{webApproved:true}:{})});
  r=await wait(r.id,'waiting_for_human');const interaction=r.attempts.find(a=>a.interaction).interaction;
  await api('/workflows/'+w.id+'/runs/'+r.id+'/interactions/'+interaction.id,'POST',{action:'choose',id:'send',values:{text:question,recipients:'["assistant"]'}});
  r=await wait(r.id,'succeeded');previous=r;
  const events=app.engine.events(r.id,0);
  trace.turns.push({question,run:r.id,webCalls:r.webCalls,attempts:r.attempts.map(a=>({node:a.nodeId,status:a.status,...(a.request?{request:a.request}:{}),...(['core.web-search','core.inspect-sources','core.conversation-append'].includes(a.component.type)?{inputs:a.inputs,outputs:a.outputs}:{})})),events:events.filter(e=>/tool-selected|web|request.sent/.test(e.type))});
  save();console.log('DONE',r.id,JSON.stringify(r.webCalls),r.attempts.find(a=>a.nodeId==='append-assistant')?.inputs?.message?.[0]?.value?.slice(0,180));
 }
} catch(e) {trace.error=String(e);save();console.error(e);process.exitCode=1;}
finally {await app.engine.stop();await app.app.close();lm.server.close();sx.server.close();console.log('TRACE',dir+'/trace.json');}
