import {useEffect,useState} from 'react';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {api,message} from '../../shared/api.ts';

export function ChatLibrary({close,open,create,busy}:{close:()=>void;open:(id:string)=>void;create:()=>void;busy:boolean}) {
  const [chats,setChats]=useState<{id:string;name:string}[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(true);
  const [query,setQuery]=useState('');
  useEffect(()=>{
    let active=true;
    void api<{id:string;name:string}[]>('/chats').then(records=>{
      if(active) setChats(records);
    }).catch(e=>{if(active) setError(message(e));}).finally(()=>{if(active) setLoading(false);});
    return ()=>{active=false;};
  },[]);
  return <SurfaceDialog title="Chats" onClose={close}>
    <div className="chat-library">
      <button className="primary" disabled={busy} onClick={create}>New chat</button>
      <input aria-label="Search chats" placeholder="Search chats…" value={query} onChange={e=>setQuery(e.target.value)}/>
      {loading && <p>Loading chats…</p>}{error && <p role="alert">{error}</p>}
      {!loading && !chats.length && <p>No chats yet.</p>}
      <ul>{chats.filter(c=>c.name.toLowerCase().includes(query.toLowerCase())).map(c=><li key={c.id}>
        <button onClick={()=>open(c.id)}>{c.name}</button>
      </li>)}</ul>
    </div>
  </SurfaceDialog>;
}
