import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {api,message} from '../api.ts';
import {Icon} from '../icons.tsx';
import {SurfaceDialog} from '../text-editor/index.tsx';
import './tree.css';

export type TreeChat={id:string;name:string;workflowId:string;parentId:string|null;lifecycle:string};
export function ConversationTree({chats,active,query,collapsed,toggle,open,actions,onRename}:{chats:TreeChat[];active?:string;query:string;
  collapsed:Record<string,boolean>;toggle:(id:string)=>void;open:(id:string)=>void;actions?:(chat:TreeChat)=>React.ReactNode;onRename?:(chat:TreeChat)=>void}) {
  const [menu,setMenu]=useState<{chat:TreeChat;x:number;y:number}>();
  const menuRef=useRef<HTMLDivElement>(null),trigger=useRef<HTMLElement|null>(null);
  function showMenu(chat:TreeChat,x:number,y:number,element:HTMLElement) {
    trigger.current=element;
    setMenu({chat,x:Math.max(8,Math.min(x,window.innerWidth-180)),y:Math.max(8,Math.min(y,window.innerHeight-52))});
  }
  useEffect(()=>{
    if(!menu) return;
    menuRef.current?.querySelector('button')?.focus();
    const outside=(e:PointerEvent)=>{if(!menuRef.current?.contains(e.target as Node)) setMenu(undefined);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape') {e.preventDefault();e.stopPropagation();setMenu(undefined);trigger.current?.focus();}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);
    return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);};
  },[menu]);
  const visible=new Set(chats.filter(c=>c.name.toLowerCase().includes(query.trim().toLowerCase())).map(c=>c.id));
  if(query.trim()) for(let changed=true;changed;) {
    changed=false;
    for(const c of chats) if(visible.has(c.id) && c.parentId && !visible.has(c.parentId)) {visible.add(c.parentId);changed=true;}
  }
  const children=(parent:string|null,seen:Set<string>):React.ReactNode=>chats.filter(c=>
    (chats.some(p=>p.id===c.parentId)?c.parentId:null)===parent && visible.has(c.id) && !seen.has(c.id)).map(c=>{
      const hasChildren=chats.some(x=>x.parentId===c.id && visible.has(x.id));
      const folded=!!collapsed[c.id] && !query.trim();
      return <div key={c.id} className="conversation-tree-item nav-chat" data-conversation-id={c.id}>
        <div className="nav-row" onContextMenu={onRename?e=>{
          e.preventDefault();showMenu(c,e.clientX,e.clientY,e.currentTarget.querySelector('.nav-label') as HTMLElement);
        }:undefined}>
          <button className={'nav-label '+(active===c.id?'nav-current':'')} aria-current={active===c.id?'page':undefined} onClick={()=>open(c.id)}
            onKeyDown={onRename?e=>{
              if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')) {
                e.preventDefault();const r=e.currentTarget.getBoundingClientRect();showMenu(c,r.left,r.bottom,e.currentTarget);
              }
            }:undefined}>{c.name}</button>
          {hasChildren && <button className="nav-fold" aria-label={'Toggle branches of '+c.name} aria-expanded={!folded} title={folded?'Expand branches':'Collapse branches'} onClick={()=>toggle(c.id)}>
            <Icon name={folded?'plus':'minus'} size={14}/>
          </button>}
          {onRename && <button className="nav-context-trigger" aria-label={'Actions for conversation '+c.name} aria-haspopup="menu"
            onClick={e=>{const r=e.currentTarget.getBoundingClientRect();showMenu(c,r.right-160,r.bottom,e.currentTarget);}}>
            <Icon name="more" size={17}/>
          </button>}
          {actions?.(c)}
        </div>
        {hasChildren && !folded && <div className="nav-branches">{children(c.id,new Set([...seen,c.id]))}</div>}
      </div>;
    });
  return <div className="conversation-tree">{children(null,new Set())}
    {menu && onRename && createPortal(<div className="conversation-row-menu" role="menu" ref={menuRef}
      style={{left:menu.x,top:menu.y}}>
      <button role="menuitem" onClick={()=>{setMenu(undefined);onRename(menu.chat);}}>Rename conversation</button>
    </div>,document.body)}
  </div>;
}

type Navigation={conversations:TreeChat[];pipelines?:{id:string}[]};
type Preferences={open:boolean;collapsed:Record<string,boolean>};
function read(key:string):Preferences {
  try {const p=JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Preferences>;
    return {open:p.open===true,collapsed:p.collapsed ?? {}};
  } catch {return {open:false,collapsed:{}};}
}
export function ConversationNavigator({chatId,refresh,openChat,newChat,onRenamed}:{chatId:string;refresh:number;openChat:(id:string)=>void;newChat:(workflowId:string)=>void;onRenamed:(id:string,name:string)=>void}) {
  const [data,setData]=useState<Navigation>(),[error,setError]=useState('');
  useEffect(()=>{
    let live=true;
    void api<Navigation>('/workspace/navigation').then(d=>{if(live){setData(d);setError('');}})
      .catch(e=>{if(live)setError(message(e));});
    return ()=>{live=false;};
  },[chatId,refresh]);
  const workflowId=data?.conversations.find(c=>c.id===chatId)?.workflowId ?? data?.pipelines?.find(p=>p.id===chatId)?.id;
  if(!workflowId) return null;
  return <Navigator key={workflowId} workflowId={workflowId} chats={data!.conversations.filter(c=>c.workflowId===workflowId && c.lifecycle==='active')}
    chatId={chatId} openChat={openChat} newChat={newChat} error={error} onRename={async(id,name)=>{
      await api('/chats/'+id,'PATCH',{name});
      setData(d=>d?{...d,conversations:d.conversations.map(c=>c.id===id?{...c,name}:c)}:d);
      onRenamed(id,name);
    }}/>;
}
function Navigator({workflowId,chats,chatId,openChat,newChat,error,onRename}:{workflowId:string;chats:TreeChat[];chatId:string;
  openChat:(id:string)=>void;newChat:(id:string)=>void;error:string;onRename:(id:string,name:string)=>Promise<void>}) {
  const key='smys.conversations.v1.'+workflowId;
  const [prefs,setPrefs]=useState(()=>read(key)),[query,setQuery]=useState('');
  const [renaming,setRenaming]=useState<TreeChat>(),[name,setName]=useState(''),[renameError,setRenameError]=useState(''),[saving,setSaving]=useState(false);
  async function saveName() {
    if(!renaming || !name.trim() || saving) return;
    setSaving(true);setRenameError('');
    try {await onRename(renaming.id,name.trim());setRenaming(undefined);}
    catch(e) {setRenameError(message(e));} finally {setSaving(false);}
  }
  useEffect(()=>{
    // Reveal the selected conversation whenever selection changes.
    setPrefs(p=>{
      const collapsed={...p.collapsed};
      const seen=new Set<string>();
      let parent=chats.find(c=>c.id===chatId)?.parentId;
      while(parent && !seen.has(parent)) {seen.add(parent);delete collapsed[parent];parent=chats.find(c=>c.id===parent)?.parentId;}
      return {...p,collapsed};
    });
  // The list is refreshed independently of selection.
  },[chatId,chats.length]);
  useEffect(()=>{try {localStorage.setItem(key,JSON.stringify(prefs));} catch {/* Optional storage. */}},[key,prefs]);
  return <>
    <button className="conversations-toggle" aria-expanded={prefs.open} onClick={()=>setPrefs(p=>({...p,open:!p.open}))}>Conversations</button>
    {prefs.open && <aside className="conversation-navigator" aria-label="Conversations">
      <header><strong>Conversations</strong><button aria-label="Close conversations" onClick={()=>setPrefs(p=>({...p,open:false}))}>×</button></header>
      <button className="navigator-new" onClick={()=>newChat(workflowId)}><Icon name="plus" size={18}/>New conversation</button>
      <label className="navigator-search"><Icon name="search" size={18}/>
        <input aria-label="Search conversations" placeholder="Search conversations…" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      {error && <p role="alert">{error}</p>}
      <ConversationTree chats={chats} active={chatId} query={query} collapsed={prefs.collapsed}
        toggle={id=>setPrefs(p=>({...p,collapsed:{...p.collapsed,[id]:!p.collapsed[id]}}))} open={openChat}
        onRename={c=>{setRenaming(c);setName(c.name);setRenameError('');}}/>
    </aside>}
    {renaming && <SurfaceDialog title="Rename conversation" onClose={()=>{if(!saving)setRenaming(undefined);}}>
      <form className="conversation-rename-form" onSubmit={e=>{e.preventDefault();void saveName();}}>
        <label>Name<input autoFocus maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
        {renameError && <p role="alert">{renameError}</p>}
        <footer><button type="button" disabled={saving} onClick={()=>setRenaming(undefined)}>Cancel</button>
          <button className="primary" disabled={saving || !name.trim()}>Save name</button></footer>
      </form>
    </SurfaceDialog>}
  </>;
}
