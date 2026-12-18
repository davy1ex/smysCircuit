import {useRef,useState} from 'react';
import type {Run,Workflow} from '@circuits/contracts';
import {useHumanDrafts} from '../../entities/human-interaction/index.tsx';
import {conversationProjection} from '../../entities/conversation/index.tsx';

export function DailyChatComposer({chatKey,graph,run,disabled,send,end}:{chatKey:string;graph:Workflow;run?:Run;disabled:boolean;send:(text:string,retry?:boolean)=>Promise<void>;end?:()=>Promise<void>}) {
  const drafts=useHumanDrafts();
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
  const last=conversationProjection(graph,run,'viewer').state?.events.at(-1);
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
    {retryable && <button disabled={disabled || sending} onClick={()=>void submit(true)}>Retry last message</button>}
    {end && <details className="composer-menu"><summary>Session actions</summary>
      <button disabled={sending} onClick={()=>void endSession()}>End session</button></details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
