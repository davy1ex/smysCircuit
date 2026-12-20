import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {WorkflowCard} from '@circuits/contracts';
import {Icon} from '../../shared/icons.tsx';
import '../../shared/library-view.css';
import './styles.css';

import {GraphThumbnail} from '../../shared/graph-thumbnail.tsx';

type Props={visible:boolean;cards:WorkflowCard[];loading:boolean;error:string;tabs:string[];busy:boolean;
  retry:()=>void;open:(id:string)=>void;favorite:(id:string,value:boolean)=>void;
  edit:(id:string,name:string,description:string)=>Promise<boolean>;duplicate:(id:string)=>void;remove:(id:string)=>void;
  create:()=>void;templates:()=>void;close:()=>void};
export function WorkflowLibraryView({visible,cards,loading,error,tabs,busy,retry,open,favorite,edit,duplicate,remove,create,templates,close}:Props) {
  const [query,setQuery]=useState(''),[sort,setSort]=useState<'opened'|'modified'|'name'>('opened');
  const [favorites,setFavorites]=useState(false),[menu,setMenu]=useState<string>();
  const [menuAbove,setMenuAbove]=useState(false);
  const [editing,setEditing]=useState<WorkflowCard>(),[name,setName]=useState(''),[description,setDescription]=useState('');
  const scroll=useRef<HTMLDivElement>(null),offset=useRef(0),menuRef=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{if(visible && scroll.current) scroll.current.scrollTop=offset.current;},[visible]);
  useEffect(()=>{
    if(!visible) {setMenu(undefined);setEditing(undefined);return;}
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape') {if(editing) setEditing(undefined);else if(menu) {
      menuRef.current?.querySelector('button')?.focus();setMenu(undefined);
    } else close();}};
    const outside=(e:PointerEvent)=>{if(menu && !menuRef.current?.contains(e.target as Node)) setMenu(undefined);};
    document.addEventListener('keydown',key);document.addEventListener('pointerdown',outside);
    return ()=>{document.removeEventListener('keydown',key);document.removeEventListener('pointerdown',outside);};
  },[visible,menu,editing,close]);
  const filtered=useMemo(()=>{
    const q=query.trim().toLocaleLowerCase();
    return cards.filter(c=>(!favorites || c.favorite) && (c.name+' '+c.description).toLocaleLowerCase().includes(q))
      .sort((a,b)=>sort==='name'?a.name.localeCompare(b.name) || a.id.localeCompare(b.id):
        ((sort==='opened'?b.openedAt:b.modifiedAt) ?? '').localeCompare((sort==='opened'?a.openedAt:a.modifiedAt) ?? '') ||
        (b.modifiedAt ?? '').localeCompare(a.modifiedAt ?? '') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  },[cards,query,sort,favorites]);
  const resetScroll=()=>{offset.current=0;if(scroll.current) scroll.current.scrollTop=0;};
  return <section className="workflow-library-view" hidden={!visible} aria-label="Workflow library">
    <header className="library-header"><div><span className="library-eyebrow">Workspace</span><h1>Workflows</h1><p>Your saved circuits</p></div>
      <button onClick={close} aria-label="Return to editor"><Icon name="close"/></button></header>
    <div className="library-tools">
      <label className="project-search"><Icon name="search"/><input aria-label="Search workflows" placeholder="Search name or description…" value={query} onChange={e=>{setQuery(e.target.value);resetScroll();}}/></label>
      <select aria-label="Sort workflows" value={sort} onChange={e=>{setSort(e.target.value as typeof sort);resetScroll();}}>
        <option value="opened">Recently opened</option><option value="modified">Last modified</option><option value="name">Name</option>
      </select>
      <button aria-pressed={favorites} onClick={()=>{setFavorites(v=>!v);resetScroll();}}>★ Favorites</button>
    </div>
    <div className="library-scroll" ref={scroll} onScroll={e=>{offset.current=e.currentTarget.scrollTop;if(menu) setMenu(undefined);}}>
      {loading ? <p role="status">Loading workflows…</p> : error ? <div role="alert"><p>{error}</p><button onClick={retry}>Retry</button></div> :
        !cards.length ? <div className="library-empty"><h2>No saved workflows</h2><p>Create a circuit or explore the examples.</p>
          <button onClick={create}>New circuit</button> <button onClick={templates}>Templates</button></div> :
        !filtered.length ? <div className="library-empty"><h2>No matching workflows</h2><button onClick={()=>{setQuery('');setFavorites(false);resetScroll();}}>Clear filters</button></div> :
        <div className="library-grid">{filtered.map(c=><article className="project-card workflow-row" key={c.id} data-workflow-id={c.id}>
          <button className="card-open workflow-open" aria-label={c.name} aria-description={'Open project '+c.id.slice(0,8)} onClick={()=>open(c.id)}>
            <GraphThumbnail preview={c.preview}/><span className="card-title">{c.name}</span>
            <span className="card-description">{c.description || 'No description'}</span>
            <span className="card-meta">{c.modifiedAt?'Modified '+new Date(c.modifiedAt).toLocaleDateString():'Modification date unknown'} · {c.id.slice(0,8)}{tabs.includes(c.id)?' · Open':''}</span>
          </button>
          <div className="card-actions">
            <button aria-label={(c.favorite?'Remove favorite ':'Favorite ')+c.name} aria-pressed={c.favorite} disabled={busy} onClick={()=>favorite(c.id,!c.favorite)}>{c.favorite?'★':'☆'}</button>
            <div className="card-menu-anchor" ref={menu===c.id?menuRef:undefined}>
              <button aria-label={'Actions for '+c.name} aria-expanded={menu===c.id} onClick={e=>{
                const bottom=scroll.current?.getBoundingClientRect().bottom ?? window.innerHeight;
                setMenuAbove(e.currentTarget.getBoundingClientRect().bottom+125>bottom);setMenu(menu===c.id?undefined:c.id);
              }}>⋯</button>
              {menu===c.id && <div className={'card-menu '+(menuAbove?'above':'')}>
                <button onClick={()=>{setEditing(c);setName(c.name);setDescription(c.description);setMenu(undefined);}}>Edit details</button>
                <button disabled={busy} onClick={()=>{setMenu(undefined);duplicate(c.id);}}>Duplicate</button>
                <button disabled={busy} onClick={()=>{setMenu(undefined);remove(c.id);}}>Delete</button>
              </div>}
            </div>
          </div>
        </article>)}</div>}
    </div>
    {editing && <div className="modal-backdrop"><form className="dialog library-edit" role="dialog" aria-label="Edit project details"
      onSubmit={e=>{e.preventDefault();void edit(editing.id,name.trim(),description.trim()).then(ok=>{if(ok)setEditing(undefined);});}}>
      <h2>Edit project details</h2><label>Name<input autoFocus required maxLength={200} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label>Description<textarea maxLength={500} value={description} onChange={e=>setDescription(e.target.value)}/></label>
      <div className="actions"><button type="button" onClick={()=>setEditing(undefined)}>Cancel</button><button className="primary" disabled={busy || !name.trim()}>Save details</button></div>
    </form></div>}
  </section>;
}
