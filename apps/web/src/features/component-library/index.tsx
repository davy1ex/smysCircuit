import {useEffect,useMemo,useState} from 'react';
import {createPortal} from 'react-dom';
import type {DragEvent} from 'react';
import type {ComponentPreset,DataTypeDescriptor,Manifest,Port} from '@circuits/contracts';
import {compatibleTypes} from '@circuits/contracts';
import {componentAccent,portClass,portHelp} from '../../shared/component-presentation/index.ts';
import {api,message} from '../../shared/api.ts';
import {Icon} from '../../shared/icons.tsx';
import {Markdown} from '../../shared/markdown/index.tsx';

const bundledGuides:Record<string,()=>Promise<{default:string}>>={
  'docs/NODE_CATALOG.md':()=>import('../../../../../docs/NODE_CATALOG.md?raw'),
  'docs/COMPONENT_CONTRACT.md':()=>import('../../../../../docs/COMPONENT_CONTRACT.md?raw'),
  'docs/COMPONENT_DEVELOPMENT.md':()=>import('../../../../../docs/COMPONENT_DEVELOPMENT.md?raw')
};

const preferenceKey='thinking-circuits.component-library.v1';
export const presetDragType='application/x-smys-component-preset';
export const componentDragType='application/x-smys-component';
export type LibraryPreference={view:'preview'|'list';bookmarks:string[];collapsed:string[]};
export const componentKey=(m:Manifest)=>m.typeId+'@'+m.version;
export function readLibraryPreference():LibraryPreference {
  try {
    const p=JSON.parse(localStorage.getItem(preferenceKey) ?? '{}') as Partial<LibraryPreference>;
    return {view:p.view==='list'?'list':'preview',bookmarks:Array.isArray(p.bookmarks)?p.bookmarks.filter(x=>typeof x==='string'):[],
      collapsed:Array.isArray(p.collapsed)?p.collapsed.filter(x=>typeof x==='string'):[]};
  } catch {return {view:'preview',bookmarks:[],collapsed:[]};}
}
export function matchesComponent(m:Manifest,query:string,types:DataTypeDescriptor[]) {
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const text=[m.label,m.typeId,m.category,m.description,...(m.documentation?.tags ?? []),
    ...[...m.inputs,...m.outputs,...(m.parameterPorts ?? [])].flatMap(p=>[p.id,p.type,types.find(t=>t.wireId===p.type)?.name ?? ''])].join(' ').toLowerCase();
  return words.every(w=>text.includes(w));
}
export type Discovery={type:string;direction:'input'|'output'};
export type Candidate={manifest:Manifest;port:string;configurable:boolean};
export function compatibleCandidates(catalog:Manifest[],types:DataTypeDescriptor[],discovery:Discovery):Candidate[] {
  const type=types.find(t=>t.wireId===discovery.type);
  return catalog.flatMap(manifest=>{
    const ports:({port:Port;configurable:boolean})[]=discovery.direction==='output'
      ? [...manifest.inputs.map(port=>({port,configurable:false})),...(manifest.parameterPorts ?? []).map(port=>({port,configurable:true}))]
      : manifest.outputs.map(port=>({port,configurable:false}));
    return ports.filter(({port})=>compatibleTypes(type,types.find(t=>t.wireId===port.type)))
      .map(({port,configurable})=>({manifest,port:port.id,configurable}));
  });
}
function PreviewPort({port,direction,configurable=false}:{port:Port;direction:'input'|'output';configurable?:boolean}) {
  return <span className={'preview-port '+direction+' '+portClass(port.type)} title={portHelp(port,direction,configurable)}
    aria-label={portHelp(port,direction,configurable)}>
    <i/><span className="preview-port-name">{port.id}</span><small>{port.type}</small>
    <em>{configurable?'Configurable':direction==='input'?port.required?'Required':'Optional':port.multiple?'Multiple':''}</em>
  </span>;
}
export function ComponentPreview({manifest:m}:{manifest:Manifest}) {
  return <span className="component-preview" data-accent={componentAccent(m)}>
    <span className="preview-heading"><i/>{m.label}<small>{m.category}</small></span>
    <span className="preview-columns">
      <span>{m.inputs.map(p=><PreviewPort key={p.id} port={p} direction="input"/>)}
        {m.parameterPorts?.map(p=><PreviewPort key={p.id} port={p} direction="input" configurable/>)}</span>
      <span>{m.outputs.map(p=><PreviewPort key={p.id} port={p} direction="output"/>)}</span>
    </span>
  </span>;
}
export function ComponentDetails({manifest:m,onClose}:{manifest:Manifest;onClose:()=>void}) {
  const d=m.documentation;
  const [guide,setGuide]=useState<string>();
  const [guideError,setGuideError]=useState('');
  const reference=d?.documentation;
  const loadGuide=reference && Object.hasOwn(bundledGuides,reference) ? bundledGuides[reference] : undefined;
  return createPortal(<div className="modal-backdrop"><section className="dialog component-details" role="dialog" aria-label={'Component details '+m.label}>
    <div className="side-heading"><h2>{m.label}</h2><button aria-label="Close component details" onClick={onClose}>×</button></div>
    <p>{m.description}</p><p className="muted">{m.category} · {m.typeId} · v{m.version}</p>
    <ComponentPreview manifest={m}/>
    <h3>Ports</h3><p>Connect an output to an input of the same type. Drag a port onto empty canvas to find compatible components.</p>
    {(['inputs','outputs'] as const).map(direction=><div key={direction}>
      {[...m[direction],...(direction==='inputs'?m.parameterPorts ?? []:[])].map(p=><p key={p.id}>
        {portHelp(p,direction==='inputs'?'input':'output',!!m.parameterPorts?.some(x=>x.id===p.id)).split('\n').join(' · ')}</p>)}
    </div>)}
    <h3>Configuration</h3>
    {m.fields.length ? m.fields.map(f=><p key={f.key}>{f.label} · {f.kind}
      {f.overriddenBy && <> · connected override {f.overriddenBy}</>}
      {m.presetFields?.includes(f.key) && <> · available for presets</>}</p>) : <p>No configurable fields.</p>}
    <h3>Usage</h3>{d?.examples.length ? d.examples.map(x=><p key={x}>{x}</p>):<p>Examples not supplied.</p>}
    <h3>Limitations and effects</h3>
    <p>Side effects · {d?.sideEffects.join(' · ') || (d?.author==='Unspecified'?'Not documented':'None declared')}</p>
    {d?.limitations.map(x=><p key={x}>{x}</p>)}
    <p className="muted">Author · {d?.author ?? 'Unspecified'}</p>
    {loadGuide && <button onClick={()=>{
      if(guide!==undefined) {setGuide(undefined);return;}
      void loadGuide().then(module=>setGuide(module.default)).catch(()=>setGuideError('Documentation could not be loaded.'));
    }}>{guide===undefined?'Open documentation':'Close documentation'}</button>}
    {reference && !loadGuide && (/^https:\/\//i.test(reference)
      ? <a href={reference} target="_blank" rel="noreferrer">Open documentation</a> : <p className="muted">Documentation · {reference}</p>)}
    {guideError && <p role="status">{guideError}</p>}
    {guide!==undefined && <div className="component-guide"><Markdown text={guide}/></div>}
  </section></div>,document.body);
}
export function SaveComponentPreset({manifest,config,onClose,onSaved}:{manifest:Manifest;config:Record<string,unknown>;onClose:()=>void;onSaved:()=>void}) {
  const [name,setName]=useState('');
  const [fields,setFields]=useState<string[]>([]);
  const [error,setError]=useState('');
  async function save() {
    try {await api('/component-presets','POST',{name,type:manifest.typeId,version:manifest.version,config,fields});onSaved();onClose();}
    catch(e) {setError(message(e));}
  }
  return createPortal(<div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="Save component preset">
    <h2>Save component preset</h2><p>{manifest.label} · Select configuration fields to copy. Review text for private information before saving.</p>
    <label>Name<input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
    {(manifest.presetFields ?? []).filter(key=>Object.hasOwn(config,key)).map(key=><label className="check" key={key}><input type="checkbox" checked={fields.includes(key)}
      onChange={e=>setFields(old=>e.target.checked?[...old,key]:old.filter(k=>k!==key))}/>{manifest.fields.find(f=>f.key===key)?.label ?? key}</label>)}
    <p>Unselected fields use component defaults. Provider and knowledge bindings are excluded.</p>
    {error && <p role="alert">{error}</p>}
    <button disabled={!name.trim() || !fields.length} onClick={()=>void save()}>Save preset</button><button onClick={onClose}>Cancel</button>
  </section></div>,document.body);
}
type LibraryProps={presetRevision:number;onPreset:(p:ComponentPreset)=>void;catalog:Manifest[];types:DataTypeDescriptor[];search:string;setSearch:(s:string)=>void;active:boolean;onClose:()=>void;
  onAdd:(m:Manifest)=>void;onGroup:()=>void};
export function ComponentLibrary({catalog,types,search,setSearch,active,onClose,onAdd,onGroup,presetRevision,onPreset}:LibraryProps) {
  const [pref,setPref]=useState(readLibraryPreference);
  const [details,setDetails]=useState<Manifest>();
  const [presets,setPresets]=useState<ComponentPreset[]>([]);
  const [editing,setEditing]=useState<ComponentPreset>();
  const [presetName,setPresetName]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{
    if(active) void api<ComponentPreset[]>('/component-presets').then(setPresets).catch(e=>setError(message(e)));
  },[active,presetRevision]);
  async function rename() {
    if(!editing) return;
    try {
      const updated=await api<ComponentPreset>('/component-presets/'+editing.id,'PUT',{name:presetName,revision:editing.revision});
      setPresets(old=>old.map(p=>p.id===updated.id?updated:p));setEditing(undefined);setError('');
    } catch(e) {setError(message(e));}
  }
  async function remove(p:ComponentPreset) {
    try {await api('/component-presets/'+p.id,'DELETE',{revision:p.revision});setPresets(old=>old.filter(x=>x.id!==p.id));setEditing(undefined);setError('');}
    catch(e) {setError(message(e));}
  }
  const visiblePresets=presets.filter(p=>(p.name+' '+p.type).toLowerCase().includes(search.toLowerCase().trim()));
  useEffect(()=>{
    if(active) setPref(readLibraryPreference());
    const sync=(e:StorageEvent)=>{if(e.key===preferenceKey) setPref(readLibraryPreference());};
    window.addEventListener('storage',sync);return ()=>window.removeEventListener('storage',sync);
  },[active]);
  const update=(patch:Partial<LibraryPreference>)=>setPref(old=>{
    const next={...old,...patch};try {localStorage.setItem(preferenceKey,JSON.stringify(next));} catch {/* Optional storage. */}return next;
  });
  const filtered=useMemo(()=>catalog.filter(m=>matchesComponent(m,search,types)),[catalog,search,types]);
  function drag(e:DragEvent,m:Manifest) {
    e.dataTransfer.setData(componentDragType,componentKey(m));e.dataTransfer.effectAllowed='copy';
  }
  function item(m:Manifest) {
    const key=componentKey(m),bookmarked=pref.bookmarks.includes(key);
    return <article className={'library-card '+(pref.view==='list'?'compact':'')} key={key} draggable onDragStart={e=>drag(e,m)}>
      <button className="library-item" draggable onDragStart={e=>{e.stopPropagation();drag(e,m);}} title={'Add '+m.label} onClick={()=>onAdd(m)}>
        {pref.view==='preview'?<><span className="library-card-name">{m.label}</span><ComponentPreview manifest={m}/><span className="library-description">{m.description}</span></>:
          <><span className="library-dot" data-accent={componentAccent(m)}/><span>{m.label}</span></>}
      </button>
      <div className="library-card-actions">
        <button aria-label={(bookmarked?'Remove bookmark ':'Bookmark ')+m.label} aria-pressed={bookmarked}
          onClick={()=>update({bookmarks:bookmarked?pref.bookmarks.filter(x=>x!==key):[...pref.bookmarks,key]})}>{bookmarked?'★':'☆'}</button>
        <button aria-label={'Details for '+m.label} title="Component details" onClick={()=>setDetails(m)}><Icon name="inspect" size={15}/></button>
      </div>
    </article>;
  }
  const categories=[...new Set(filtered.map(m=>m.category))];
  return <aside className="library floating-panel node-library-panel" aria-label="Node library">
    <div className="library-top"><strong>Nodes</strong><div className="library-view" aria-label="Library view">
      {(['list','preview'] as const).map(v=><button key={v} aria-pressed={pref.view===v} onClick={()=>update({view:v})}>{v==='list'?'List':'Preview'}</button>)}
    </div><button aria-label="Collapse library" onClick={onClose}>×</button></div>
    <p className="library-description">Click to add a node, or drag it onto the canvas. Drag an output to a compatible input to connect them.</p>
    <label className="library-search"><Icon name="search" size={17}/><input aria-label="Search components" placeholder="Search nodes or port types…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    {visiblePresets.length>0 && <section><h3>Component presets</h3>{visiblePresets.map(p=>{
      const available=catalog.some(m=>m.typeId===p.type && m.version===p.version);
      return <article className="library-card" key={p.id} draggable={available} onDragStart={e=>{
        e.dataTransfer.setData(presetDragType,p.id);e.dataTransfer.effectAllowed='copy';
      }}><button className="library-item" disabled={!available} onClick={()=>onPreset(p)}>{p.name} <small>{available?p.type:'Component unavailable'}</small></button>
        <div className="library-card-actions"><button aria-label={'Manage preset '+p.name} onClick={()=>{setEditing(p);setPresetName(p.name);setError('');}}>Edit</button></div>
      </article>;
    })}</section>}
    {error && <p role="alert">{error}</p>}
    {editing && createPortal(<div className="modal-backdrop"><section className="dialog" role="dialog" aria-label="Manage component preset">
      <h2>Manage component preset</h2><label>Name<input value={presetName} maxLength={100} onChange={e=>setPresetName(e.target.value)}/></label>
      <button disabled={!presetName.trim()} onClick={()=>void rename()}>Rename</button>
      <button onClick={()=>{if(window.confirm('Delete this preset? Existing nodes will stay unchanged.')) void remove(editing);}}>Delete</button>
      <button onClick={()=>setEditing(undefined)}>Cancel</button>{error && <p role="alert">{error}</p>}
    </section></div>,document.body)}
    {pref.bookmarks.length>0 && <section><h3>Bookmarked</h3>{filtered.filter(m=>pref.bookmarks.includes(componentKey(m))).map(item)}</section>}
    {categories.map(category=><section key={category}>
      <button className="library-category" aria-expanded={!!search || !pref.collapsed.includes(category)}
        onClick={()=>update({collapsed:pref.collapsed.includes(category)?pref.collapsed.filter(c=>c!==category):[...pref.collapsed,category]})}>
        <span>{search || !pref.collapsed.includes(category)?'⌄':'›'}</span>{category}<small>{filtered.filter(m=>m.category===category).length}</small>
      </button>
      {(!!search || !pref.collapsed.includes(category)) && filtered.filter(m=>m.category===category).map(item)}
    </section>)}
    {!filtered.length && !visiblePresets.length && <p className="library-description">No matching components.</p>}
    {'group frame'.includes(search.toLowerCase()) && <button className="library-group" onClick={onGroup}>＋ Group Frame</button>}
    {details && <ComponentDetails manifest={details} onClose={()=>setDetails(undefined)}/>}
  </aside>;
}
