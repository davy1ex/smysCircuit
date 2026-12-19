import {useEffect,useState} from 'react';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {SurfaceDialog} from '../text-editor/index.tsx';
import {api,message} from '../api.ts';
import {fragmentKey,useCollection} from './context-collection.tsx';

type Navigation={projects:{id:string;name:string}[];pipelines:{id:string;name:string;projectId:string|null}[];
  conversations:{id:string;name:string;workflowId:string;lifecycle:string}[]};
export function CollectionSources({current,open,close}:{current:string;open:(id:string)=>void;close:()=>void}) {
  const [data,setData]=useState<Navigation>(),[query,setQuery]=useState(''),[error,setError]=useState('');
  useEffect(()=>{void api<Navigation>('/workspace/navigation').then(setData).catch(e=>setError(message(e)));},[]);
  return <SurfaceDialog title="Add from another chat" onClose={close}>
    <div className="collection-sources">
      <input aria-label="Find a chat" placeholder="Find a chat…" value={query} onChange={e=>setQuery(e.target.value)}/>
      {error && <p role="alert">{error}</p>}
      {data?.conversations.filter(c=>c.id!==current && c.name.toLowerCase().includes(query.toLowerCase())).map(c=>{
        const pipeline=data.pipelines.find(p=>p.id===c.workflowId);
        const project=data.projects.find(p=>p.id===pipeline?.projectId);
        return <button key={c.id} data-chat-id={c.id} onClick={()=>{close();open(c.id);}}><strong>{c.name}</strong>
          <small>{[project?.name,pipeline?.name,c.lifecycle==='archived'?'Archived':undefined].filter(Boolean).join(' · ')}</small></button>;
      })}
      {!data && !error && <p>Loading chats…</p>}
    </div>
  </SurfaceDialog>;
}

export function CollectionReview({chatId,providers,binding,close,open}:{chatId:string;providers:Provider[];binding?:string;close:()=>void;open:(id:string)=>void}) {
  const collection=useCollection(),{fragments}=collection;
  const [expanded,setExpanded]=useState<string>(),[summary,setSummary]=useState<string>(),[originals,setOriginals]=useState(false);
  const [provider,setProvider]=useState(binding ?? ''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  function prepare() {
    setSummary('# Conversation summary\n\n'+fragments.map(f=>{
      const first=f.text.trim().match(/^[\s\S]*?(?:[.!?](?=\s|$)|\n|$)/)?.[0] ?? f.text.trim();
      return '- **'+f.chatName+' · '+f.sender+'** — '+first.slice(0,400)+(first.length>400?'…':'');
    }).join('\n'));
  }
  async function submit() {
    if(busy) return;
    setBusy(true);setError('');
    try {
      const result=await api<WorkflowRecord>('/chats/'+chatId+'/collect','POST',{
        sources:fragments.map(f=>({chatId:f.chatId,runId:f.runId,eventId:f.eventId,
          ...(summary===undefined || originals?{text:f.text}:{})})),
        ...(summary!==undefined?{summary,includeOriginals:originals}:{}),providerId:provider || null});
      collection.clear();open(result.id);
    } catch(e) {setError(message(e));} finally {setBusy(false);}
  }
  const invalid=!fragments.length || (summary!==undefined?!summary.trim() || originals && fragments.some(f=>!f.text.trim()):fragments.some(f=>!f.text.trim()));
  return <SurfaceDialog title="Review transfer" onClose={close}>
    <div className="chat-transfer"><div className="chat-transfer-body">
      <p>{fragments.length} selected {fragments.length===1?'message':'messages'} · Review what will enter the new chat.</p>
      <div className="transfer-fragments">{fragments.map(f=>{
        const key=fragmentKey(f);
        return <section key={key}><div className="fragment-heading"><strong>{f.sender} · {f.sequence}</strong>
          <div><button aria-expanded={expanded===key} onClick={()=>setExpanded(expanded===key?undefined:key)}>{expanded===key?'Done editing':'Edit fragment'}</button>
            <button aria-label={'Remove '+f.chatName+' message '+f.sequence} onClick={()=>{collection.remove(key);setSummary(undefined);}}>Remove</button></div></div>
          <small>From {f.chatName}{f.privateState?' · Private':''}</small>
          {expanded===key?<textarea aria-label={'Edit '+f.sender+' message '+f.sequence} rows={6} maxLength={200000} value={f.text}
            onChange={e=>{collection.edit(key,e.target.value);setSummary(undefined);}}/>:<p className="fragment-preview">{f.text}</p>}
        </section>;
      })}</div>
      {summary===undefined?<button onClick={prepare}>Prepare Markdown summary</button>:<>
        <label>Review Markdown summary<textarea aria-label="Review Markdown summary" rows={7} maxLength={200000} value={summary} onChange={e=>setSummary(e.target.value)}/></label>
        <label className="inline-check"><input type="checkbox" checked={originals} onChange={e=>setOriginals(e.target.checked)}/>Include selected original messages too</label>
        <button onClick={()=>setSummary(undefined)}>Use selected fragments instead</button>
      </>}
      <label>New chat model<select aria-label="New chat model" value={provider} onChange={e=>setProvider(e.target.value)}>
        <option value="">Application default</option>
        {providers.filter(p=>p.trusted || p.id===binding).map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
      </select></label>
      {fragments.some(f=>f.privateState) && <p>Private material remains private. External transfers require separate authorization.</p>}
      {error && <p role="alert">{error}</p>}
    </div><footer><button onClick={close}>Back to selection</button>
      <button className="primary" disabled={busy || invalid} onClick={()=>void submit()}>Create chat with context</button></footer></div>
  </SurfaceDialog>;
}
