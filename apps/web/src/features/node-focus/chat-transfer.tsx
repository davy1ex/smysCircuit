import {useState} from 'react';
import type {ChatMaterial,ConversationEvent,WorkflowRecord} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {api,message} from '../../shared/api.ts';

export function ChatTransferDialog({chatId,runId,material,selectedIds,edits,edit,returnEvent,close,cancel,open}:{
  chatId:string;runId?:string;material:ChatMaterial;selectedIds:string[];edits:Record<string,string>;
  edit:(id:string,text:string)=>void;returnEvent?:string;close:()=>void;cancel:()=>void;open:(id:string)=>void
}) {
  const events=material.state.events;
  const [expanded,setExpanded]=useState<string>(),[summary,setSummary]=useState<string|undefined>(),[originals,setOriginals]=useState(false);
  const [text,setText]=useState(events.find(e=>e.id===returnEvent)?.content ?? '');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const name=(e:ConversationEvent)=>material.state.participants.find(p=>p.id===e.sender)?.name ?? e.sender;
  const chosen=events.filter(e=>selectedIds.includes(e.id));
  const content=(e:ConversationEvent)=>edits[e.id] ?? e.content;
  function draftSummary() {
    setSummary('# Conversation summary\n\n'+chosen.map(e=>{
      const first=content(e).trim().match(/^[\s\S]*?(?:[.!?](?=\s|$)|\n|$)/)?.[0] ?? content(e).trim();
      return '- **'+name(e)+'** — '+first.slice(0,400)+(first.length>400?'…':'');
    }).join('\n'));
  }
  async function submit() {
    setBusy(true);setError('');
    try {
      if(returnEvent) {
        const result=await api<{chatId:string}>('/chats/'+chatId+'/return','POST',{sourceRunId:runId,eventId:returnEvent,text});
        open(result.chatId);
      } else {
        const result=await api<WorkflowRecord>('/chats/'+chatId+'/create','POST',{sourceRunId:runId,mode:'transfer',
          eventIds:chosen.map(e=>e.id),edits:Object.fromEntries(chosen.map(e=>[e.id,content(e)])),
          ...(summary!==undefined?{summary,includeOriginals:originals}:{})});
        open(result.id);
      }
    } catch(e) {setError(message(e));} finally {setBusy(false);}
  }
  const invalid=returnEvent?!text.trim():!chosen.length || (summary!==undefined ? !summary.trim() || originals && chosen.some(e=>!content(e).trim()) : chosen.some(e=>!content(e).trim()));
  return <SurfaceDialog title={returnEvent?'Return result to parent':'Review transfer'} onClose={close}>
    <div className={'chat-transfer'+(returnEvent?' return-review':'')}>
      <div className="chat-transfer-body">
      {returnEvent?<><p>Review the text before adding it to the parent chat. It will be available for the next turn.</p>
        <label>Result to return<textarea aria-label="Result to return" rows={Math.min(14,Math.max(4,text.split('\n').length+2,Math.ceil(text.length/85)))} value={text} maxLength={200000} onChange={e=>setText(e.target.value)}/></label></>:
      <>
        <p>{chosen.length} selected {chosen.length===1?'message':'messages'} · Review what will enter the new chat.</p>
        <div className="transfer-fragments">{chosen.map(e=><section key={e.id}>
          <div className="fragment-heading"><strong>{name(e)} · {e.sequence}</strong>
            <button aria-expanded={expanded===e.id} onClick={()=>setExpanded(expanded===e.id?undefined:e.id)}>{expanded===e.id?'Done editing':'Edit fragment'}</button></div>
          {expanded===e.id?<textarea aria-label={'Edit '+name(e)+' message '+e.sequence} rows={6} value={content(e)} maxLength={200000}
            onChange={ev=>{edit(e.id,ev.target.value);setSummary(undefined);}}/>:<p className="fragment-preview">{content(e)}</p>}
        </section>)}</div>
        {summary===undefined?<button onClick={draftSummary}>Prepare Markdown summary</button>:<>
          <label>Review Markdown summary<textarea aria-label="Review Markdown summary" rows={7} value={summary} maxLength={200000} onChange={e=>setSummary(e.target.value)}/></label>
          <label className="inline-check"><input type="checkbox" checked={originals} onChange={e=>setOriginals(e.target.checked)}/>Include selected original messages too</label>
          <button onClick={()=>setSummary(undefined)}>Use selected fragments instead</button>
        </>}
      </>}
      {material.privateState && <p>Private conversation material will remain marked private.</p>}
      {error && <p role="alert">{error}</p>}
      </div>
      <footer>{!returnEvent && <button onClick={close}>Back to selection</button>}
        <button onClick={cancel}>Cancel</button><button className="primary" disabled={busy || invalid} onClick={()=>void submit()}>
          {returnEvent?'Confirm and add to parent':'Create chat with context'}</button></footer>
    </div>
  </SurfaceDialog>;
}
