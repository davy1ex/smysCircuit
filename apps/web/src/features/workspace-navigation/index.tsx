import {useEffect,useState} from 'react';
import {api,message} from '../../shared/api.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import './navigation.css';

type Navigation={
  projects:{id:string;name:string}[];
  pipelines:{id:string;name:string;revision:number;projectId:string|null;chatCompatible:boolean}[];
  conversations:{id:string;name:string;workflowId:string;revision:number;parentId:string|null;lifecycle:string}[];
};
type Deletion={items:{id:string;name:string}[];runCount:number;counts:{events:number;artifacts:number;interactions:number};active:boolean;token:string};
export function WorkspaceNavigation({refresh,active,openChat,openGraph,newGraph,newChat,deleted,renamed}:{refresh:number;active?:string;openChat:(id:string)=>void;openGraph:(id:string)=>void;newGraph:()=>void;newChat:(id:string)=>void;deleted:(ids:string[])=>void;renamed:(id:string,chat:boolean)=>Promise<void>}) {
  const [data,setData]=useState<Navigation>(),[error,setError]=useState(''),[query,setQuery]=useState('');
  const [archive,setArchive]=useState(false),[collapsed,setCollapsed]=useState<Record<string,boolean>>({});
  const [dialog,setDialog]=useState<{kind:'project'|'rename-project'|'rename-chat'|'rename-pipeline'|'delete'|'storage';id?:string;name?:string}>();
  const [value,setValue]=useState(''),[deletion,setDeletion]=useState<Deletion>(),[storage,setStorage]=useState<{database:{bytes:number};events:Stat[];artifacts:Stat[]}>();
  const [busy,setBusy]=useState(false),[mobileOpen,setMobileOpen]=useState(false);
  type Stat={type:string;count:number;bytes:number};
  const reload=()=>api<Navigation>('/workspace/navigation').then(setData).catch(e=>setError(message(e)));
  useEffect(()=>{void reload();},[refresh]);
  const toggle=(id:string)=>setCollapsed(c=>({...c,[id]:!c[id]}));
  const matches=(s:string)=>s.toLowerCase().includes(query.toLowerCase());
  function edit(kind:NonNullable<typeof dialog>['kind'],id?:string,name='') {
    setError('');setValue(name);setDeletion(undefined);setStorage(undefined);setDialog({kind,id,name});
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
  const menu=(children:React.ReactNode)=><details className="nav-actions"><summary aria-label="Actions">⋯</summary><div>{children}</div></details>;
  const group=(id:string,name:string,children:React.ReactNode,extra?:React.ReactNode)=><section className="nav-group" key={id}>
    <div className="nav-row"><button className="nav-label" aria-expanded={!collapsed[id] || !!query} onClick={()=>toggle(id)}><span>{collapsed[id] && !query?'▸':'▾'}</span>{name}</button>{extra}</div>
    {(!collapsed[id] || !!query) && <div className="nav-children">{children}</div>}
  </section>;
  const chatTree=(workflowId:string)=>{
    const all=data?.conversations.filter(c=>c.workflowId===workflowId && c.lifecycle===(archive?'archived':'active')) ?? [];
    const visible=new Set(all.filter(c=>matches(c.name)).map(c=>c.id));
    if(query) for(let changed=true;changed;) {changed=false;for(const c of all) if(visible.has(c.id) && c.parentId && !visible.has(c.parentId)) {visible.add(c.parentId);changed=true;}}
    const tree=(parent:string|null,seen:Set<string>):React.ReactNode=>all.filter(c=>(all.some(p=>p.id===c.parentId)?c.parentId:null)===parent && visible.has(c.id) && !seen.has(c.id)).map(c=>
      <div key={c.id} className="nav-chat"><div className="nav-row">
        {all.some(x=>x.parentId===c.id) && <button className="nav-fold" aria-label={'Toggle branches of '+c.name} onClick={()=>toggle(c.id)}>{collapsed[c.id]?'▸':'▾'}</button>}
        <button className={'nav-label '+(active===c.id?'nav-current':'')} onClick={()=>{openChat(c.id);setMobileOpen(false);}}>{c.name}</button>
        {menu(<><button onClick={()=>edit('rename-chat',c.id,c.name)}>Rename</button>
          <button onClick={()=>void changeChat(c.id,archive?'active':'archived')}>{archive?'Restore':'Archive'}</button>
          <button onClick={()=>edit('delete',c.id,c.name)}>Delete</button></>)}
      </div>{!collapsed[c.id] && <div className="nav-branches">{tree(c.id,new Set([...seen,c.id]))}</div>}</div>);
    return tree(null,new Set());
  };
  return <><button className="mobile-navigation-toggle" aria-label="Toggle workspace navigation" aria-expanded={mobileOpen}
    onClick={()=>setMobileOpen(v=>!v)}>☰</button>
    <aside className={'workspace-navigator '+(mobileOpen?'mobile-open':'')} aria-label="Workspace navigation">
    <div className="nav-brand"><img src="/brand/mark.svg" alt=""/><strong>SMYS Circuits</strong></div>
    <div className="nav-tools"><input aria-label="Search workspace" placeholder="Search workspace…" value={query} onChange={e=>setQuery(e.target.value)}/>
      <button onClick={()=>edit('project')} title="New project" aria-label="New project">+</button></div>
    <div className="nav-switch"><button aria-pressed={!archive} onClick={()=>setArchive(false)}>Workspace</button><button aria-pressed={archive} onClick={()=>setArchive(true)}>Archive</button></div>
    <div className="nav-scroll">
      {data && [...data.projects,{id:'',name:'Unassigned'}].map(p=>{
        const pipelines=data.pipelines.filter(w=>(w.projectId ?? '')===p.id && (!query || matches(p.name) || matches(w.name) || data.conversations.some(c=>c.workflowId===w.id && matches(c.name))));
        if(query && !pipelines.length && !matches(p.name)) return null;
        return group('project:'+p.id,p.name,pipelines.map(w=>group('pipeline:'+w.id,w.name,chatTree(w.id),
          menu(<>{w.chatCompatible && <button onClick={()=>newChat(w.id)}>New chat</button>}<button onClick={()=>{openGraph(w.id);setMobileOpen(false);}}>Open graph</button>
            <button onClick={()=>edit('rename-pipeline',w.id,w.name)}>Rename</button>
            <label>Move to project<select value={w.projectId ?? ''} onChange={e=>void assign(w.id,e.target.value)}>
              <option value="">Unassigned</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>))),
          p.id?menu(<button onClick={()=>edit('rename-project',p.id,p.name)}>Rename project</button>):undefined);
      })}
      {!data && <p>Loading workspace…</p>}
    </div>
    <div className="nav-footer"><button onClick={newGraph}>New pipeline</button><button onClick={()=>edit('storage')}>SQLite storage</button></div>
    {error && !dialog && <p role="alert">{error}<button onClick={()=>setError('')}>Dismiss</button></p>}
    {dialog && <SurfaceDialog title={dialog.kind==='delete'?'Delete conversation':dialog.kind==='storage'?'SQLite storage':dialog.kind==='project'?'New project':'Rename'} onClose={()=>{setDialog(undefined);setError('');}}>
      {dialog.kind==='delete'? <><p>The following conversations and their run history will be permanently deleted. Shared pipelines remain.</p>
        {deletion && <><ul>{deletion.items.map(c=><li key={c.id}>{c.name}</li>)}</ul><p>{deletion.runCount} runs · {deletion.counts.events} events · {deletion.counts.artifacts} artifacts · {deletion.counts.interactions} interactions</p>
          {deletion.active && <p role="alert">Stop active turns before deleting.</p>}</>}</> :
        dialog.kind==='storage'? storage && <><p>Database pages · {storage.database.bytes.toLocaleString()} bytes</p>
          {(['events','artifacts'] as const).map(k=><section key={k}><h3>{k}</h3><table><thead><tr><th>Type</th><th>Count</th><th>Bytes</th></tr></thead>
            <tbody>{storage[k].map(s=><tr key={s.type}><td>{s.type}</td><td>{s.count}</td><td>{s.bytes}</td></tr>)}</tbody></table></section>)}</> :
          <label className="field-stack">Name<input autoFocus value={value} maxLength={200} onChange={e=>setValue(e.target.value)}/></label>}
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={()=>{setDialog(undefined);setError('');}}>Close</button>
        {dialog.kind!=='storage' && <button className={dialog.kind==='delete'?'stop':'primary'} disabled={busy || (dialog.kind==='delete'? !deletion || deletion.active:!value.trim())} onClick={()=>void submit()}>{dialog.kind==='delete'?'Delete permanently':'Save'}</button>}</footer>
    </SurfaceDialog>}
  </aside></>;
}
