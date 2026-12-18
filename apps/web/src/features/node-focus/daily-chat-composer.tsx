import {useEffect,useState,useRef} from 'react';
import {contextCapacity} from '@circuits/contracts';
import type {Context,HumanProfile,LocalTextFile,Provider,Run,Workflow} from '@circuits/contracts';
import {useHumanDrafts} from '../../entities/human-interaction/index.tsx';
import {conversationProjection} from '../../entities/conversation/index.tsx';
import {ContextUsageView} from '../../entities/inference-metrics/index.tsx';
import {useSettings} from '../../shared/settings-state/index.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {api,message} from '../../shared/api.ts';
import {chatDocuments,previewChatContext} from './chat-context.ts';
import {ChatKnowledgePicker} from './chat-context-controls.tsx';
import type {useChatPreferences} from './chat-context-controls.tsx';
import './chat-context.css';

const compact=(n:number)=>new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1}).format(n);
export function DailyChatComposer({chatKey,graph,run,runs,providers,bindings,context,disabled,send,end,stop}:{
  chatKey:string;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  context:ReturnType<typeof useChatPreferences>;disabled:boolean;send:(text:string,retry?:boolean)=>Promise<void>;end?:()=>Promise<void>;stop?:()=>void}) {
  const drafts=useHumanDrafts(),settings=useSettings();
  const key=chatKey+'/daily-chat',value=drafts.values[key] ?? '';
  const [sending,setSending]=useState(false),[error,setError]=useState(''),[inspect,setInspect]=useState(false);
  const [profiles,setProfiles]=useState<HumanProfile[]>([]),[files,setFiles]=useState<LocalTextFile[]>([]);
  const [documents,setDocuments]=useState<Context>([]),[resourceError,setResourceError]=useState('');
  const [ready,setReady]=useState(false),[reveal,setReveal]=useState(false);
  const lock=useRef(false);
  const selected=context.prefs.knowledge;
  const selectionKey=JSON.stringify(selected);
  useEffect(()=>{
    if(!inspect && !selected.length) {setDocuments([]);setReady(true);setResourceError('');return;}
    let active=true;if(selected.length) setReady(false);setResourceError('');
    void Promise.all([api<HumanProfile[]>('/knowledge/profiles'),api<LocalTextFile[]>('/knowledge/files')]).then(async([p,f])=>{
      if(active) {setProfiles(p);setFiles(f);}
      const docs=await chatDocuments(JSON.parse(selectionKey),p,f);
      if(active) {setProfiles(p);setFiles(f);setDocuments(docs);setReady(true);}
    }).catch(e=>{if(active) {setResourceError(message(e));setReady(false);}});
    return ()=>{active=false;};
  },[inspect,selectionKey,selected.length]);
  const projection=conversationProjection(graph,run,'viewer'),last=projection.state?.events.at(-1);
  const model=graph.nodes.find(n=>n.id==='model-assistant');
  const provider=providers.find(p=>p.id===bindings[String(model?.config.profileAlias ?? '')]) ?? providers.find(p=>p.isDefault);
  const partial=run?.attempts.findLast(a=>a.id===context.prefs.partial && a.nodeId==='model-assistant')?.partial;
  const preview=ready ? previewChatContext(graph,projection.state,value,provider,projection.privateState,settings.record.overrides,
    context.prefs.excluded,documents,partial) : undefined;
  const usage=preview?.usage,capacity=usage?contextCapacity(usage):{};
  const lastCall=run?.attempts.findLast(a=>a.nodeId==='model-assistant' && !!a.request) ??
    runs.flatMap(r=>r.attempts.filter(a=>a.nodeId==='model-assistant' && !!a.request).reverse())[0];
  const retryable=!!last && last.sender==='human' && !!run && ['failed','cancelled','interrupted'].includes(run.status);
  async function submit(retry=false) {
    const text=retry ? last?.content : value;
    if(!text?.trim() || disabled || lock.current || !ready) return;
    lock.current=true;setSending(true);setError('');
    try {await send(text,retry);if(!retry) drafts.set(key,'');}
    catch(e) {setError(message(e));}
    finally {lock.current=false;setSending(false);}
  }
  async function endSession() {
    if(!end || lock.current) return;
    lock.current=true;setSending(true);setError('');
    try {await end();} catch(e) {setError(message(e));}
    finally {lock.current=false;setSending(false);}
  }
  const sensitive=projection.privateState || documents.some(d=>d.sensitivity==='private');
  return <section className="conversation-composer" aria-label="Human interaction">
    {run?.status==='failed' && <p role="alert">Response failed. {run.error ?? 'Check the model settings and try again.'}</p>}
    {run?.status==='cancelled' && <p role="status">Generation stopped. You can send a follow-up.</p>}
    <div className="composer-input">
      <textarea aria-label="Message" placeholder="Write a message…" rows={2} maxLength={200000} value={value}
        disabled={sending} onChange={e=>drafts.set(key,e.target.value)} onKeyDown={e=>{
          if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229) {
            e.preventDefault();if(!e.repeat) void submit();
          }
        }}/>
      {stop ? <button className="stop" onClick={stop}>Stop</button> :
        <button className="human-primary" disabled={disabled || sending || !value.trim() || !ready} onClick={()=>void submit()}>{sending?'Sending…':'Send'}</button>}
    </div>
    <div className="chat-context-bar">
      <button className="chat-context-trigger" onClick={()=>{setInspect(true);setReveal(false);}} aria-label="Context">
        {usage ? '~'+compact(usage.estimatedTokens)+' / '+(usage.windowTokens===undefined?'Unknown limit':compact(usage.windowTokens)+' tokens')+
          (capacity.remaining===undefined?'':' · ~'+compact(capacity.remaining)+' available') : 'Context · Unknown'}
        <span>Context ▸</span>
      </button>
      {retryable && <button disabled={disabled || sending || !ready} onClick={()=>void submit(true)}>Retry last message</button>}
      {end && <details className="composer-menu"><summary>Session actions</summary><button disabled={sending} onClick={()=>void endSession()}>End session</button></details>}
    </div>
    {inspect && <SurfaceDialog title="Context" onClose={()=>setInspect(false)}>
      <div className="chat-context-dialog">
        <p>Next request · {usage?'~'+usage.estimatedTokens.toLocaleString()+' input tokens':'estimate unavailable'}
          {' · Limit '+(usage?.windowTokens?.toLocaleString() ?? 'Unknown')}
          {' · Response reserve '+(usage?.generationReserve?.toLocaleString() ?? 'Unknown')}</p>
        {capacity.remaining!==undefined && <p>Estimated available · {capacity.remaining.toLocaleString()} tokens{usage?.generationReserve===undefined?' before response':''}</p>}
        {!ready && <p role="status">Loading selected Knowledge…</p>}
        {usage && <details><summary>Next request token breakdown</summary>
          <ContextUsageView expanded attempt={{nodeId:'model-assistant',status:'queued',inputs:{},contextUsage:usage}}/></details>}
        <h3>Conversation messages</h3>
        <ul>{projection.state?.events.map(e=><li key={e.id}>
          {e.sender} · {context.prefs.excluded.includes(e.id)?'Excluded':'Included'}
          {' · '}{e.content.slice(0,100)}
          <button onClick={()=>context.toggle(e.id)}>{context.prefs.excluded.includes(e.id)?'Include':'Exclude'}</button>
        </li>)}</ul>
        <p>Draft · {value ? value.slice(0,200) : 'Empty'}</p>
        <ChatKnowledgePicker sources={selected} change={knowledge=>context.update({...context.prefs,knowledge})}
          profiles={profiles} files={files} error={resourceError}/>
        {preview && <details><summary>Next provider request</summary>
          {sensitive && !reveal ? <button onClick={()=>setReveal(true)}>Reveal private request</button> :
            <pre>{JSON.stringify(preview.payload,null,2)}</pre>}
        </details>}
        {lastCall && <><h3>Previous request</h3>
          <p>Provider input usage · {lastCall.metrics?.usage?.input===undefined?'Unknown':lastCall.metrics.usage.input.toLocaleString()+' tokens'}</p>
          <details><summary>Previous request details</summary><ContextUsageView expanded attempt={lastCall}/></details></>}
        <button onClick={()=>setInspect(false)}>Done</button>
      </div>
    </SurfaceDialog>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
