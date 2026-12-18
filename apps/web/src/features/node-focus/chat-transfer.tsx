import {useState} from 'react';
import type {ChatMaterial,ConversationEvent,WorkflowRecord} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {api,message} from '../../shared/api.ts';

export function ChatTransferDialog({chatId,runId,material,returnEvent,close,open}:{chatId:string;runId?:string;
  material:ChatMaterial;returnEvent?:string;close:()=>void;open:(id:string)=>void}) {
  const events=material.state.events;
  const [selected,setSelected]=useState<string[]>([]),[edits,setEdits]=useState<Record<string,string>>({});
  const [summary,setSummary]=useState<string|undefined>(),[originals,setOriginals]=useState(false);
  const [text,setText]=useState(events.find(e=>e.id===returnEvent)?.content ?? '');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const name=(e:ConversationEvent)=>material.state.participants.find(p=>p.id===e.sender)?.name ?? e.sender;
  const chosen=events.filter(e=>selected.includes(e.id));
  function draftSummary() {
    // A local, editable extractive draft works without a configured model.
    setSummary('# Conversation summary\n\n'+chosen.map(e=>{
      const content=(edits[e.id] ?? e.content).trim();
      const first=content.match(/^[\s\S]*?(?:[.!?](?=\s|$)|\n|$)/)?.[0] ?? content;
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
          eventIds:selected,edits:Object.fromEntries(chosen.map(e=>[e.id,edits[e.id] ?? e.content])),
          ...(summary!==undefined?{summary,includeOriginals:originals}:{})});
        open(result.id);
      }
      close();
    } catch(e) {setError(message(e));} finally {setBusy(false);}
  }
  return <SurfaceDialog title={returnEvent?'Return result to parent':'Transfer context'} onClose={close}>
    <div className="chat-transfer">
      {returnEvent?<><p>Review the text before adding it to the parent chat. It will be available for the next turn.</p>
        <label>Result to return<textarea aria-label="Result to return" rows={10} value={text} maxLength={200000} onChange={e=>setText(e.target.value)}/></label></>:
      <>
        <p>Select messages to copy into a new chat. Only the reviewed material will be transferred.</p>
        <div className="chat-transfer-list">{events.map(e=><section key={e.id}>
          <label><input type="checkbox" checked={selected.includes(e.id)} onChange={ev=>{
            setSelected(old=>ev.target.checked?[...old,e.id]:old.filter(id=>id!==e.id));setSummary(undefined);
          }}/>{name(e)} · {e.content.slice(0,90)}</label>
          {selected.includes(e.id) && <textarea aria-label={'Edit '+name(e)+' message '+e.sequence} rows={3}
            value={edits[e.id] ?? e.content} maxLength={200000} onChange={ev=>{setEdits(old=>({...old,[e.id]:ev.target.value}));setSummary(undefined);}}/>}
        </section>)}</div>
        <button disabled={!chosen.length} onClick={draftSummary}>Prepare Markdown summary</button>
        {summary!==undefined && <><label>Review Markdown summary<textarea aria-label="Review Markdown summary" rows={8} value={summary} maxLength={200000} onChange={e=>setSummary(e.target.value)}/></label>
          <label><input type="checkbox" checked={originals} onChange={e=>setOriginals(e.target.checked)}/>Include selected original messages too</label></>}
      </>}
      {material.privateState && <p>Private conversation material will remain marked private.</p>}
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={close}>Cancel</button><button className="primary" disabled={busy || (returnEvent?!text.trim():!chosen.length || summary!==undefined && !summary.trim() || chosen.some(e=>!(edits[e.id] ?? e.content).trim()))} onClick={()=>void submit()}>
        {returnEvent?'Confirm and add to parent':'Create chat with context'}</button></footer>
    </div>
  </SurfaceDialog>;
}
