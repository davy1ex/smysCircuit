import {useEffect,useState} from 'react';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {api,message} from '../../shared/api.ts';

type Chat={id:string;name:string;workflowId:string;revision:number};
type Graph={id:string;name:string;revision:number};
export function ChatLibrary({workspaceId,close,open,create,adopt,busy}:{workspaceId?:string;close:()=>void;open:(id:string)=>void;
  create:(workflowId?:string)=>void;adopt:(id:string,revision:number)=>void;busy:boolean}) {
  const [chats,setChats]=useState<Chat[]>([]),[graphs,setGraphs]=useState<Graph[]>([]),[selected,setSelected]=useState('');
  const [error,setError]=useState(''),[loading,setLoading]=useState(true),[query,setQuery]=useState('');
  useEffect(()=>{
    let active=true;
    void Promise.all([api<Chat[]>('/chats'),api<Graph[]>('/chat-graphs')]).then(([cs,gs])=>{
      if(active) {
        const graphId=cs.find(c=>c.id===workspaceId)?.workflowId ?? workspaceId;
        const scoped=gs.filter(g=>g.id===graphId);
        setChats(cs.filter(c=>c.workflowId===graphId));setGraphs(scoped);setSelected(scoped[0]?.id ?? '');
      }
    }).catch(e=>{if(active) setError(message(e));}).finally(()=>{if(active) setLoading(false);});
    return ()=>{active=false;};
  },[workspaceId]);
  return <SurfaceDialog title="Chats" onClose={close}>
    <div className="chat-library">
      {graphs.length>0 && <label>Workflow <select aria-label="Chat workflow" value={selected} onChange={e=>setSelected(e.target.value)}>
        {graphs.map(g=><option key={g.id} value={g.id}>{g.name} · v{g.revision}</option>)}
      </select></label>}
      <button className="primary" disabled={busy || loading} onClick={()=>create(selected || undefined)}>New chat</button>
      <input aria-label="Search chats" placeholder="Search chats…" value={query} onChange={e=>setQuery(e.target.value)}/>
      {loading && <p>Loading chats…</p>}{error && <p role="alert">{error}</p>}
      {!loading && !chats.length && <p>No chats yet.</p>}
      <ul>{chats.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())).map(c=>{
        const latest=graphs.find(g=>g.id===c.workflowId);
        return <li key={c.id}><button onClick={()=>open(c.id)}>{c.name}</button>
          {latest && latest.revision!==c.revision && <button disabled={busy} onClick={()=>adopt(c.id,latest.revision)}>Use v{latest.revision}</button>}
        </li>;
      })}</ul>
    </div>
  </SurfaceDialog>;
}
