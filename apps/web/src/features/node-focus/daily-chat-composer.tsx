import {useRef,useState} from 'react';
import {contextCapacity} from '@circuits/contracts';
import type {Provider,Run,Workflow} from '@circuits/contracts';
import {useHumanDrafts} from '../../entities/human-interaction/index.tsx';
import {conversationProjection} from '../../entities/conversation/index.tsx';
import {ContextUsageView} from '../../entities/inference-metrics/index.tsx';
import {useSettings} from '../../shared/settings-state/index.ts';
import {previewChatContext} from './chat-context.ts';
import './chat-context.css';

export function DailyChatComposer({chatKey,graph,run,providers,bindings,disabled,send,end}:{chatKey:string;graph:Workflow;run?:Run;providers:Provider[];bindings:Record<string,string>;disabled:boolean;send:(text:string,retry?:boolean)=>Promise<void>;end?:()=>Promise<void>}) {
  const drafts=useHumanDrafts();
  const settings=useSettings();
  const key=chatKey+'/daily-chat';
  const value=drafts.values[key] ?? '';
  const [sending,setSending]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  async function endSession() {
    if(!end || lock.current) return;
    lock.current=true;setSending(true);setError('');
    try {await end();} catch(e) {setError(e instanceof Error?e.message:'Could not end session');}
    finally {lock.current=false;setSending(false);}
  }
  const projection=conversationProjection(graph,run,'viewer');
  const last=projection.state?.events.at(-1);
  const model=graph.nodes.find(n=>n.id==='model-assistant');
  const provider=providers.find(p=>p.id===bindings[String(model?.config.profileAlias ?? '')]);
  const preview=previewChatContext(graph,projection.state,value,provider,projection.privateState,settings.record.overrides);
  const lastCall=run?.attempts.findLast(a=>a.nodeId==='model-assistant' && !!a.request && a.status==='succeeded');
  const reported=lastCall?.metrics?.usage?.input;
  const complete=reported!==undefined && lastCall?.metrics?.usageComplete===true;
  const actual=lastCall?.contextUsage ?? lastCall?.metrics?.contextUsage;
  const settingsChanged=!!actual && (actual.windowTokens!==provider?.runtimeLimits.contextWindowTokens ||
    actual.model!==provider?.model || (!!preview && actual.generationReserve!==preview.generationReserve));
  const useActual=!value && !!actual && !settingsChanged;
  const shown=useActual ? actual : preview;
  const count=useActual && complete ? reported : shown?.estimatedTokens;
  const capacity=shown ? contextCapacity(shown,count) : {};
  const format=(n:number)=>n.toLocaleString();
  const retryable=!!last && last.sender==='human' && !!run && ['failed','cancelled','interrupted'].includes(run.status);
  async function submit(retry=false) {
    const text=retry ? last?.content : value;
    if(!text?.trim() || disabled || lock.current) return;
    lock.current=true;setSending(true);setError('');
    try {
      await send(text,retry);
      if(!retry) drafts.set(key,'');
    } catch(e) {setError(e instanceof Error?e.message:'Message could not be sent.');}
    finally {lock.current=false;setSending(false);}
  }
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
      <button className="human-primary" disabled={disabled || sending || !value.trim()} onClick={()=>void submit()}>{sending?'Sending…':'Send'}</button>
    </div>
    <details className="chat-context-indicator">
      <summary>Context · {count===undefined?'Unknown':(useActual && complete?'':'~')+format(count)+' input tokens'}
        {' · Window '+(shown?.windowTokens===undefined?'Unknown':format(shown.windowTokens))}
        {capacity.remaining!==undefined && ' · '+format(capacity.remaining)+' remaining'+(shown?.generationReserve===undefined?' before response':'')}
      </summary>
      {useActual && lastCall && <><p>Last completed request</p><ContextUsageView expanded attempt={lastCall}/></>}
      {!useActual && preview && <><p>Next request estimate{!value?' · empty draft':''}</p>
        <ContextUsageView expanded attempt={{nodeId:'model-assistant',status:'queued',inputs:{},contextUsage:preview}}/></>}
      {!useActual && lastCall && <><p>Last completed request</p><ContextUsageView attempt={lastCall}/></>}
      <small>Remaining capacity subtracts the configured response reserve when known.</small>
    </details>
    {lastCall && (value || settingsChanged) && <small>Last response · {reported===undefined?'Provider input usage Unknown':format(reported)+' input tokens · provider reported'}</small>}
    {retryable && <button disabled={disabled || sending} onClick={()=>void submit(true)}>Retry last message</button>}
    {end && <details className="composer-menu"><summary>Session actions</summary>
      <button disabled={sending} onClick={()=>void endSession()}>End session</button></details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
