import {useEffect,useRef,useState} from 'react';
import {api,message} from '../../shared/api.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import './navigation.css';
import type {WorkflowCard} from '@circuits/contracts';
import {GraphThumbnail} from '../../shared/graph-thumbnail.tsx';
import {ConversationTree} from '../../shared/conversation-tree/index.tsx';

type Navigation={
  projects:{id:string;name:string}[];
  pipelines:{id:string;name:string;revision:number;projectId:string|null;chatCompatible:boolean}[];
  conversations:{id:string;name:string;workflowId:string;revision:number;parentId:string|null;lifecycle:string}[];
};
type Deletion={items:{id:string;name:string}[];runCount:number;counts:{events:number;artifacts:number;interactions:number};active:boolean;token:string};
export function WorkspaceNavigation({visible,close,cards,favorite,duplicate,remove,editDetails,refresh,active,openChat,openGraph,newGraph,newChat,deleted,renamed}:{visible:boolean;close:()=>void;cards:WorkflowCard[];favorite:(id:string,value:boolean)=>void;duplicate:(id:string)=>void;remove:(id:string)=>void;editDetails:(id:string,name:string,description:string)=>Promise<boolean>;refresh:number;active?:string;openChat:(id:string)=>void;openGraph:(id:string)=>void;newGraph:()=>void;newChat:(id:string)=>void;deleted:(ids:string[])=>void;renamed:(id:string,chat:boolean)=>Promise<void>}) {
  const [data,setData]=useState<Navigation>(),[error,setError]=useState(''),[query,setQuery]=useState('');
  const [archive,setArchive]=useState(false),[collapsed,setCollapsed]=useState<Record<string,boolean>>({});
  const [dialog,setDialog]=useState<{kind:'project'|'rename-project'|'rename-chat'|'rename-pipeline'|'details'|'delete'|'storage';id?:string;name?:string}>();
  const [description,setDescription]=useState('');
  const [value,setValue]=useState(''),[deletion,setDeletion]=useState<Deletion>(),[storage,setStorage]=useState<{database:{bytes:number};events:Stat[];artifacts:Stat[]}>();
  const [busy,setBusy]=useState(false);
  const libraryRef=useRef<HTMLElement>(null);
  type Stat={type:string;count:number;bytes:number};
  const reload=()=>api<Navigation>('/workspace/navigation').then(setData).catch(e=>setError(message(e)));
  useEffect(()=>{if(visible) void reload();},[refresh,visible]);
  const toggle=(id:string)=>setCollapsed(c=>({...c,[id]:!c[id]}));
  const matches=(s:string)=>s.toLowerCase().includes(query.toLowerCase());
  function edit(kind:NonNullable<typeof dialog>['kind'],id?:string,name='') {
    setError('');setValue(name);setDeletion(undefined);setStorage(undefined);setDialog({kind,id,name});
    if(kind==='details') setDescription(cards.find(c=>c.id===id)?.description ?? '');
    if(kind==='delete') void api<Deletion>('/chats/'+id+'/deletion').then(setDeletion).catch(e=>setError(message(e)));
    if(kind==='storage') void api<NonNullable<typeof storage>>('/workspace/storage').then(setStorage).catch(e=>setError(message(e)));
  }
  async function submit() {
    if(!dialog || busy) return;
    setBusy(true);setError('');
    try {
      if(dialog.kind==='delete') {
        if(!deletion || deletion.active) return;
        await api('/chats/'+dialog.id,'DELETE',{token:deletion.token});
        deleted(deletion.items.map(c=>c.id));
      } else if(dialog.kind==='details' && dialog.id) {
        if(!await editDetails(dialog.id,value.trim(),description.trim())) return;
      } else if(dialog.kind==='project') await api('/workspace/projects','POST',{name:value});
      else if(dialog.kind==='rename-project') await api('/workspace/projects/'+dialog.id,'PATCH',{name:value});
      else if(dialog.kind==='rename-chat') await api('/chats/'+dialog.id,'PATCH',{name:value});
      else if(dialog.kind==='rename-pipeline') {
        const w=await api<import('@circuits/contracts').WorkflowRecord>('/workflows/'+dialog.id);
        await api('/workflows/'+dialog.id,'PUT',{revision:w.revision,graph:{...w.definition,name:value}});
      }
      if((dialog.kind==='rename-chat' || dialog.kind==='rename-pipeline') && dialog.id) await renamed(dialog.id,dialog.kind==='rename-chat');
      setDialog(undefined);await reload();
    } catch(e) {setError(message(e));} finally {setBusy(false);}
  }
  async function changeChat(id:string,lifecycle:'active'|'archived') {
    setError('');
    try {await api('/chats/'+id,'PATCH',{lifecycle});await reload();} catch(e){setError(message(e));}
  }
  async function assign(id:string,projectId:string) {
    try {await api('/workspace/pipelines/'+id+'/project','PUT',{projectId:projectId || null});await reload();}
    catch(e){setError(message(e));}
  }
  const menu=(children:React.ReactNode)=><details className="nav-actions" onClick={e=>{
    if((e.target as HTMLElement).closest('button')) {
      e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();
    } else if((e.target as HTMLElement).closest('summary')) {
      libraryRef.current?.querySelectorAll<HTMLDetailsElement>('.nav-actions[open]').forEach(other=>{
        if(other!==e.currentTarget) other.open=false;
      });
    }
  }}><summary aria-label="Actions">⋯</summary><div>{children}</div></details>;
  const chatTree=(workflowId:string)=>{
    const all=data?.conversations.filter(c=>c.workflowId===workflowId && c.lifecycle===(archive?'archived':'active')) ?? [];
    const matchesPipeline=matches(data?.pipelines.find(w=>w.id===workflowId)?.name ?? '') ||
      matches(cards.find(c=>c.id===workflowId)?.description ?? '');
    return <ConversationTree chats={all} active={active} query={matchesPipeline?'':query}
      collapsed={collapsed} toggle={toggle} open={openChat} actions={c=>
        menu(<><button onClick={()=>edit('rename-chat',c.id,c.name)}>Rename</button>
          <button onClick={()=>void changeChat(c.id,archive?'active':'archived')}>{archive?'Restore':'Archive'}</button>
          <button onClick={()=>edit('delete',c.id,c.name)}>Delete</button></>)}/>;
  };
  const [project,setProject]=useState<string>('all');
  const [expanded,setExpanded]=useState<string>();
  const [favorites,setFavorites]=useState(false);
  const [sort,setSort]=useState<'name'|'recent'>('recent');
  const closeLibrary=()=>close();
  useEffect(()=>{
    if(!visible) return;
    const key=(e:KeyboardEvent)=>{
      if(e.key!=='Escape' || dialog) return;
      const menu=libraryRef.current?.querySelector<HTMLDetailsElement>('.nav-actions[open]');
      if(menu) {
        e.preventDefault();e.stopPropagation();menu.open=false;menu.querySelector('summary')?.focus();
      } else close();
    };
    const outside=(e:PointerEvent)=>{
      libraryRef.current?.querySelectorAll<HTMLDetailsElement>('.nav-actions[open]').forEach(menu=>{
        if(!menu.contains(e.target as Node)) menu.open=false;
      });
    };
    document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside,true);
    return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside,true);};
  },[visible,dialog,close]);
  return <section ref={libraryRef} className="platform-library" hidden={!visible} aria-label="Workflow library">
    <header className="platform-library-header">
      <div className="platform-brand"><img src="/brand/mark.svg" alt=""/><span>SMYS Circuits</span></div>
      <button onClick={closeLibrary}>Return to editor</button>
    </header>
    <div className="platform-library-body">
      <aside className="platform-projects" aria-label="Projects">
        <h2>Projects</h2>
        <button aria-pressed={project==='all'} onClick={()=>setProject('all')}>All pipelines</button>
        {data?.projects.map(p=><div className="project-choice" key={p.id}>
          <button aria-pressed={project===p.id} onClick={()=>setProject(p.id)}>{p.name}</button>
          {menu(<button onClick={()=>edit('rename-project',p.id,p.name)}>Rename project</button>)}
        </div>)}
        <button aria-pressed={project===''} onClick={()=>setProject('')}>Unassigned</button>
        <button onClick={()=>edit('project')}>+ New project</button>
        <button onClick={()=>edit('storage')}>SQLite storage</button>
      </aside>
      <main className="platform-catalog">
        <div className="platform-intro"><div><span className="library-eyebrow">Workspace</span><h1>Pipeline library</h1>
          <p>Open a graph or continue a conversation in its pipeline.</p></div><button className="primary" onClick={newGraph}>+ New pipeline</button></div>
        <div className="platform-filters">
          <label className="project-search"><input aria-label="Search workspace" placeholder="Search pipelines and conversations…" value={query} onChange={e=>setQuery(e.target.value)}/></label>
          <button aria-pressed={!archive} onClick={()=>setArchive(false)}>Pipelines</button>
          <button aria-pressed={archive} onClick={()=>setArchive(true)}>Archive</button>
          <button aria-pressed={favorites} onClick={()=>setFavorites(v=>!v)}>★ Favorites</button>
          <select aria-label="Sort pipelines" value={sort} onChange={e=>setSort(e.target.value as typeof sort)}>
            <option value="recent">Recently opened</option><option value="name">Name</option>
          </select>
        </div>
        {!data && <p role="status">Loading workspace…</p>}
        {data && <div className="platform-cards">{data.pipelines.filter(w=>
          (!favorites || cards.some(c=>c.id===w.id && c.favorite)) &&
          (project==='all' || (w.projectId ?? '')===project) &&
          (!query || matches(w.name) || matches(cards.find(c=>c.id===w.id)?.description ?? '') ||
            data.conversations.some(c=>c.workflowId===w.id && matches(c.name))) &&
          (!archive || data.conversations.some(c=>c.workflowId===w.id && c.lifecycle==='archived'))
        ).sort((a,b)=>sort==='name' ? a.name.localeCompare(b.name) :
          (cards.find(c=>c.id===b.id)?.openedAt ?? '').localeCompare(cards.find(c=>c.id===a.id)?.openedAt ?? '') || a.name.localeCompare(b.name)).map(w=>{
          const card=cards.find(c=>c.id===w.id);
          const count=data.conversations.filter(c=>c.workflowId===w.id && c.lifecycle===(archive?'archived':'active')).length;
          return <article className="platform-card" key={w.id} data-workflow-id={w.id}>
            <div className="platform-card-preview">{card && <GraphThumbnail preview={card.preview}/>}</div>
            <div className="platform-card-content">
              <span className="platform-card-kind">{w.chatCompatible?'Conversation pipeline':'Graph pipeline'} · {data.projects.find(p=>p.id===w.projectId)?.name ?? 'Unassigned'}</span>
              <button className="platform-card-title" onClick={()=>{openGraph(w.id);}}>{w.name}</button>
              {card?.description && <p>{card.description}</p>}
              <div className="platform-card-actions">
                <button onClick={()=>{openGraph(w.id);}}>Open graph</button>
                {w.chatCompatible && <button aria-expanded={expanded===w.id} onClick={()=>setExpanded(expanded===w.id?undefined:w.id)}>Conversations · {count}</button>}
                {menu(<>{w.chatCompatible && <button onClick={()=>{newChat(w.id);}}>New chat</button>}
                  <button onClick={()=>edit('details',w.id,w.name)}>Edit details</button>
                  {card && <button onClick={()=>favorite(w.id,!card.favorite)}>{card.favorite?'Remove favorite':'Favorite'}</button>}
                  <button onClick={()=>duplicate(w.id)}>Duplicate</button>
                  <button onClick={()=>remove(w.id)}>Delete pipeline</button>
                  <label>Move to project<select value={w.projectId ?? ''} onChange={e=>void assign(w.id,e.target.value)}>
                    <option value="">Unassigned</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                </>)}
              </div>
              {expanded===w.id && <div className="platform-conversations">
                {w.chatCompatible && !archive && <button onClick={()=>{newChat(w.id);}}>New chat</button>}
                {chatTree(w.id)}
              </div>}
            </div>
          </article>;
        })}</div>}
      </main>
    </div>
    {error && !dialog && <p role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></p>}
    {dialog && <SurfaceDialog title={dialog.kind==='delete'?'Delete conversation':dialog.kind==='storage'?'SQLite storage':dialog.kind==='project'?'New project':dialog.kind==='details'?'Edit project details':'Rename'} onClose={()=>{setDialog(undefined);setError('');}}>
      {dialog.kind==='delete'? <><p>The following conversations and their run history will be permanently deleted. Shared pipelines remain.</p>
        {deletion && <><p>{Math.max(0,deletion.items.length-1)} branches will also be deleted.</p><ul>{deletion.items.map(c=><li key={c.id}>{c.name}</li>)}</ul><p>{deletion.runCount} runs · {deletion.counts.events} events · {deletion.counts.artifacts} artifacts · {deletion.counts.interactions} interactions</p>
          {deletion.active && <p role="alert">Stop active turns before deleting.</p>}</>}</> :
        dialog.kind==='storage'? storage && <><p>Database pages · {storage.database.bytes.toLocaleString()} bytes</p>
          {(['events','artifacts'] as const).map(k=><section key={k}><h3>{k}</h3><table><thead><tr><th>Type</th><th>Count</th><th>Bytes</th></tr></thead>
            <tbody>{storage[k].map(s=><tr key={s.type}><td>{s.type}</td><td>{s.count}</td><td>{s.bytes}</td></tr>)}</tbody></table></section>)}</> :
          <label className="field-stack">Name<input autoFocus value={value} maxLength={200} onChange={e=>setValue(e.target.value)}/></label>}
      {dialog.kind==='details' && <label className="field-stack">Description<textarea maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}/></label>}
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={()=>{setDialog(undefined);setError('');}}>Close</button>
        {dialog.kind!=='storage' && <button className={dialog.kind==='delete'?'stop':'primary'} disabled={busy || (dialog.kind==='delete'? !deletion || deletion.active:!value.trim())} onClick={()=>void submit()}>{dialog.kind==='delete'?'Delete permanently':dialog.kind==='details'?'Save details':'Save'}</button>}</footer>
    </SurfaceDialog>}
  </section>;
}
