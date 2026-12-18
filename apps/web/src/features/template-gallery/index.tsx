import {useEffect,useRef,useState} from 'react';
import type {WorkflowPreview} from '@circuits/contracts';
import {GraphThumbnail} from '../../shared/graph-thumbnail.tsx';
import {Icon} from '../../shared/icons.tsx';
import {api,message} from '../../shared/api.ts';
import './styles.css';

type Category='Core'|'Laboratory'|'Applications'|'Playground';
export type TemplateCard={id:string;name:string;category:Category;description:string;exampleResult:string;
  resources:string[];selection?:'profile'|'file';preview:WorkflowPreview};
type ProfileChoice={id:string;name:string;sections:{id:string;name:string;sensitivity:'normal'|'private'}[]};
type FileChoice={id:string;name:string;sensitivity:'normal'|'private'};
export type TemplateSelection={profileId?:string;sectionId?:string;fileId?:string;allowPrivate?:boolean};

export function TemplateGallery({visible,close,use,busy}:{visible:boolean;close:()=>void;use:(id:string,selection:TemplateSelection)=>void;busy:boolean}) {
  const [cards,setCards]=useState<TemplateCard[]>([]),[error,setError]=useState(''),[loading,setLoading]=useState(false);
  const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[selected,setSelected]=useState<TemplateCard>();
  const [mode,setMode]=useState<'result'|'graph'>('result');
  const [profiles,setProfiles]=useState<ProfileChoice[]>([]),[files,setFiles]=useState<FileChoice[]>([]);
  const [profileId,setProfileId]=useState(''),[sectionId,setSectionId]=useState(''),[fileId,setFileId]=useState(''),[allowPrivate,setAllowPrivate]=useState(false);
  const [resourceError,setResourceError]=useState('');
  const scroll=useRef<HTMLDivElement>(null),last=useRef<HTMLButtonElement|null>(null),dialog=useRef<HTMLElement>(null);
  function load() {
    setLoading(true);setError('');
    void api<TemplateCard[]>('/template-catalog').then(setCards).catch(e=>setError(message(e))).finally(()=>setLoading(false));
  }
  useEffect(()=>{if(visible && !cards.length) load();},[visible]); // Catalog is immutable for this session.
  useEffect(()=>{
    if(!visible) {setSelected(undefined);return;}
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape') {
        if(selected) {setSelected(undefined);requestAnimationFrame(()=>last.current?.focus());} else close();
      }
      if(e.key==='Tab' && selected && dialog.current) {
        const items=[...dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex="0"]')];
        const first=items[0],end=items.at(-1);
        if(e.shiftKey && document.activeElement===first) {e.preventDefault();end?.focus();}
        else if(!e.shiftKey && document.activeElement===end) {e.preventDefault();first?.focus();}
      }
    };
    document.addEventListener('keydown',key);return ()=>document.removeEventListener('keydown',key);
  },[visible,selected,close]);
  function inspect(c:TemplateCard,button:HTMLButtonElement) {
    last.current=button;setSelected(c);setMode('result');setProfileId('');setSectionId('');setFileId('');setAllowPrivate(false);setResourceError('');
    if(c.selection) void api<{profiles:ProfileChoice[];files:FileChoice[]}>('/template-resources')
      .then(r=>{setProfiles(r.profiles);setFiles(r.files);}).catch(e=>setResourceError(message(e)));
  }
  function back() {setSelected(undefined);requestAnimationFrame(()=>last.current?.focus());}
  const section=profiles.find(p=>p.id===profileId)?.sections.find(s=>s.id===sectionId);
  const privateValue=selected?.selection==='profile'?section?.sensitivity==='private':files.find(f=>f.id===fileId)?.sensitivity==='private';
  const ready=!selected?.selection || (selected.selection==='profile'?!!section:!!fileId) && (!privateValue || allowPrivate);
  const matches=[...cards].sort((a,b)=>['Core','Laboratory','Applications','Playground'].indexOf(a.category)-['Core','Laboratory','Applications','Playground'].indexOf(b.category)).filter(c=>(category==='All'||c.category===category) && (c.name+' '+c.description+' '+c.id).toLowerCase().includes(query.trim().toLowerCase()));
  return <section className="workflow-library-view template-gallery" hidden={!visible} aria-label="Template gallery">
    <header className="library-header"><div><span className="library-eyebrow">Workspace</span><h1>Templates</h1><p>Explore circuits by their example results</p></div>
      <button onClick={close} aria-label="Return to editor"><Icon name="close"/></button></header>
    <div className="library-tools">
      <label className="project-search"><Icon name="search"/><input aria-label="Search templates" placeholder="Search templates…" value={query} onChange={e=>{setQuery(e.target.value);if(scroll.current) scroll.current.scrollTop=0;}}/></label>
      <div className="template-filters" aria-label="Template categories">{['All','Core','Laboratory','Applications','Playground'].map(c=><button key={c} aria-pressed={category===c} onClick={()=>{setCategory(c);if(scroll.current) scroll.current.scrollTop=0;}}>{c}</button>)}</div>
    </div>
    <div className="library-scroll" ref={scroll}>
      {loading?<p role="status">Loading templates…</p>:error?<div role="alert">{error} <button onClick={load}>Retry</button></div>:
      !matches.length?<p role="status">No matching templates. Clear the search or choose another category.</p>:
      <div className="library-grid">{matches.map(c=><article className="project-card template-card" data-template-id={c.id} key={c.id}>
        <button className="card-open" aria-label={'Inspect '+c.name} onClick={e=>inspect(c,e.currentTarget)}>
          <div className="result-sample" aria-hidden="true"><span className="sample-label">EXAMPLE RESULT</span>
            {c.exampleResult.split('\n').slice(0,4).map((line,i)=><span className="sample-line" key={i}>{line}</span>)}</div>
          <span className="card-meta">{c.category}</span><span className="card-title">{c.name}</span><span className="card-description">{c.description}</span>
        </button>
      </article>)}</div>}
    </div>
    {selected && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget) back();}}>
      <section ref={dialog} className="dialog template-detail" role="dialog" aria-modal="true" aria-label={selected.name}>
        <header className="library-header"><div><span className="library-eyebrow">{selected.category}</span><h2>{selected.name}</h2></div>
          <button autoFocus onClick={back} aria-label="Close template details"><Icon name="close"/></button></header>
        <p>{selected.description}</p>
        <div className="preview-switch" role="group" aria-label="Template preview">
          <button aria-pressed={mode==='result'} onClick={()=>setMode('result')}>Example result</button>
          <button aria-pressed={mode==='graph'} onClick={()=>setMode('graph')}>View graph</button>
        </div>
        {mode==='result'?<div className="detail-result"><small>Prepared fictional example</small><p>{selected.exampleResult}</p></div>:<GraphThumbnail preview={selected.preview}/>}
        <div><h3>Required resources</h3><ul>{selected.resources.map((r,i)=><li key={i}>{r}</li>)}</ul></div>
        {selected.selection==='profile' && <div className="selection-fields">
          <small>Create profiles in Knowledge if none are available.</small>
          <label>Local profile<select value={profileId} onChange={e=>{setProfileId(e.target.value);setSectionId('');setAllowPrivate(false);}}><option value="">Select a profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Profile section<select value={sectionId} onChange={e=>{setSectionId(e.target.value);setAllowPrivate(false);}}><option value="">Select a section</option>{profiles.find(p=>p.id===profileId)?.sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        </div>}
        {selected.selection==='file' && <label>Local document<select value={fileId} onChange={e=>{setFileId(e.target.value);setAllowPrivate(false);}}><option value="">Select a document</option>{files.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}</select></label>}
        {privateValue && <label><input type="checkbox" checked={allowPrivate} onChange={e=>setAllowPrivate(e.target.checked)}/> Include this private resource in the circuit</label>}
        {resourceError && <p role="alert">{resourceError}</p>}
        <footer className="actions"><button onClick={back}>Back</button><button className="primary" disabled={busy || !ready} onClick={()=>use(selected.id,{
          ...(profileId?{profileId,sectionId}:{}),...(fileId?{fileId}:{}),...(allowPrivate?{allowPrivate:true}:{})
        })}>Use template</button></footer>
      </section>
    </div>}
  </section>;
}
