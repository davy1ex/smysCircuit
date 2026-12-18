import {useCallback,useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {settingsRegistry,effectiveBudget,defaultSampling,resolveGeneration} from '@circuits/contracts';
import type {SettingDefinition,SettingsRecord,SettingValue,Provider,Workflow} from '@circuits/contracts';
import {api,message,ApiError} from '../shared/api.ts';
import {ProvidersDialog} from '../features/providers/index.tsx';
import {Icon} from '../shared/icons.tsx';
import type {IconName} from '../shared/icons.tsx';
import {SettingsContext} from '../shared/settings-state/index.ts';
import './settings.css';

const empty:SettingsRecord={revision:0,overrides:{}};
const extraSearch:Record<string,string>={
  models:'provider profile endpoint model key trust connection dialect timeout deadline inactivity token',
  privacy:'knowledge private sensitivity context transfer profile file consent',
  storage:'sqlite export backup local preferences',
  about:'version application SMYS Circuits'
};
const navigationGroups=[
  {label:'Application',ids:['general','canvas']},
  {label:'Intelligence',ids:['models','inference']},
  {label:'Execution',ids:['execution']},
  {label:'Data',ids:['privacy','storage']},
  {label:'Information',ids:['about']}
];
const categoryIcons:Record<string,IconName>={
  general:'settings',canvas:'panel',models:'model',inference:'sliders',
  execution:'activity',privacy:'shield',storage:'database',about:'info'
};
export function SettingsProvider({children}:{children:ReactNode}) {
  const [record,setRecord]=useState<SettingsRecord>(empty);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [category,setCategory]=useState<string>();
  const [budget,setBudget]=useState<Workflow['budget']>();
  const [query,setQuery]=useState('');
  const [saving,setSaving]=useState(false);
  const [providers,setProviders]=useState<Provider[]>([]);
  const search=useRef<HTMLInputElement>(null);
  const dialog=useRef<HTMLElement>(null);
  const previous=useRef<HTMLElement|null>(null);
  const reload=useCallback(async()=>{
    try {setRecord(await api<SettingsRecord>('/settings'));setReady(true);setError('');}
    catch(e){setError(message(e));}
  },[]);
  const loadProviders=useCallback(async()=>{
    setProviders(await api<Provider[]>('/providers'));
    window.dispatchEvent(new Event('smys-providers-changed'));
  },[]);
  useEffect(()=>{void reload();},[reload]);
  useEffect(()=>{
    document.documentElement.dataset.animations=String(settingsRegistry.resolve(record.overrides,'general.animations').value);
  },[record]);
  const open=useCallback((id='general',workflowBudget?:Workflow['budget'])=>{
    previous.current=document.activeElement as HTMLElement;
    setBudget(workflowBudget);setQuery('');setCategory(id);setError('');
    void reload();
    void loadProviders().catch(e=>setError(message(e)));
  },[reload,loadProviders]);
  const close=useCallback(()=>{
    setCategory(undefined);setError('');
    requestAnimationFrame(()=>previous.current?.focus());
  },[]);
  const isOpen=category!==undefined;
  useEffect(()=>{if(isOpen) search.current?.focus();},[isOpen]);
  async function update(changes:Record<string,SettingValue>,reset:string[]) {
    if(saving || !ready) return;
    setSaving(true);setError('');
    try {setRecord(await api<SettingsRecord>('/settings','PUT',{revision:record.revision,changes,reset}));}
    catch(e) {
      setError(message(e));
      if(e instanceof ApiError && e.status===409) {
        try {setRecord(await api<SettingsRecord>('/settings'));} catch {/* Keep the conflict visible. */}
      }
    } finally {setSaving(false);}
  }
  async function exportSettings() {
    try {
      const data=await api('/settings/export');
      const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
      const link=document.createElement('a');link.href=url;link.download='smys-preferences.json';link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(e){setError(message(e));}
  }
  const categories=settingsRegistry.listCategories();
  const definitions=settingsRegistry.list();
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches=(text:string)=>words.every(w=>text.toLowerCase().includes(w));
  const visible=categories.filter(c=>!words.length || matches([c.label,c.description,extraSearch[c.id]??'',...definitions.filter(d=>d.category===c.id).flatMap(d=>[d.label,d.description,...d.keywords??[]])].join(' ')));
  const current=categories.find(c=>c.id===category) ?? categories[0]!;
  const fields=definitions.filter(d=>d.category===current.id && (!words.length || matches([current.label,d.label,d.description,...d.keywords??[]].join(' '))));
  return <SettingsContext.Provider value={{record,ready,category,open,close}}>{children}
    {isOpen && <div className="settings-backdrop" onMouseDown={close}>
      <section ref={dialog} className="settings-window" role="dialog" aria-modal="true"
        aria-label={current.id==='models'?'Provider settings':'Settings'} onMouseDown={e=>e.stopPropagation()}
        onKeyDown={e=>{
          e.stopPropagation();
          if(e.key==='Escape') {e.preventDefault();close();}
          if(e.key==='Tab') {
            const focusable=[...dialog.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,a[href]')].filter(el=>el.getClientRects().length);
            if(!focusable.length) return;
            if(e.shiftKey && document.activeElement===focusable[0]) {e.preventDefault();focusable.at(-1)?.focus();}
            else if(!e.shiftKey && document.activeElement===focusable.at(-1)) {e.preventDefault();focusable[0]?.focus();}
          }
        }}>
        <header className="settings-header"><h2>Settings</h2>
          <button onClick={close} aria-label="Close settings"><Icon name="close"/></button></header>
        <div className="settings-layout">
          <aside className="settings-nav">
            <label className="settings-search"><Icon name="search" size={17}/><input ref={search} aria-label="Search settings" placeholder="Search settings" value={query}
              onChange={e=>{const q=e.target.value;setQuery(q);const w=q.toLowerCase().trim().split(/\s+/).filter(Boolean);
                if(w.length) {const hit=categories.find(c=>w.every(s=>[c.label,c.description,extraSearch[c.id]??'',...definitions.filter(d=>d.category===c.id).flatMap(d=>[d.label,d.description])].join(' ').toLowerCase().includes(s)));if(hit) setCategory(hit.id);}
              }}/></label>
            <nav aria-label="Settings categories" onKeyDown={e=>{
              if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key)) return;
              const buttons=[...e.currentTarget.querySelectorAll<HTMLButtonElement>('button')];
              const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
              if(index<0) return;
              e.preventDefault();
              const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:
                (index+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
              buttons[next]?.focus();buttons[next]?.click();
            }}>
              {[...navigationGroups,{label:'Other',ids:categories.filter(c=>!navigationGroups.some(g=>g.ids.includes(c.id))).map(c=>c.id)}].map(group=>{
                const entries=group.ids.flatMap(id=>visible.filter(c=>c.id===id));
                return entries.length>0 && <div className="settings-nav-group" role="group" aria-label={group.label} key={group.label}>
                  <span className="settings-group-label" aria-hidden="true">{group.label}</span>
                  {entries.map(c=><button key={c.id} className={current.id===c.id?'selected':''} aria-current={current.id===c.id?'page':undefined}
                    onClick={()=>setCategory(c.id)}><Icon name={categoryIcons[c.id] ?? 'settings'} size={18}/><span>{c.label}</span></button>)}
                </div>;
              })}
            </nav>
            {!visible.length && <p>No matching settings.</p>}
          </aside>
          <main className="settings-content">
            <div className="settings-title"><div><h3>{current.label}</h3><p>{current.description}</p></div>
              {definitions.some(d=>d.category===current.id && Object.hasOwn(record.overrides,d.id)) && <button disabled={saving || !ready}
                onClick={()=>void update({},definitions.filter(d=>d.category===current.id).map(d=>d.id))}>Reset category</button>}</div>
            {error && <div className="settings-error" role="alert">{error} <button onClick={()=>void reload()}>Reload</button></div>}
            {!ready && <p role="status">Loading preferences… <button onClick={()=>void reload()}>Retry</button></p>}
            {fields.filter(d=>!d.advanced).map(d=><SettingField key={d.id} definition={d} record={record} disabled={saving || !ready} update={update}/>)}
            {fields.some(d=>d.advanced) && <details className="settings-advanced" open={!!query || undefined}><summary>Advanced</summary>
              {fields.filter(d=>d.advanced).map(d=><SettingField key={d.id} definition={d} record={record} disabled={saving || !ready} update={update}/>)}</details>}
            {current.id==='models' && <ProvidersDialog embedded providers={providers} onClose={close} onChange={loadProviders}/>}
            {current.id==='inference' && <InferencePreview providers={providers} record={record}/>}
            {current.id==='inference' && <div className="settings-note"><strong>Value priority</strong>
              <p>Application fallback → provider profile → local node → connected input. The provider output ceiling still applies. Unsupported application defaults are omitted with a warning.</p>
              <button onClick={()=>setCategory('models')}>Edit provider defaults</button></div>}
            {current.id==='execution' && <div className="settings-note"><strong>Effective workflow budget</strong>
              <p>{budget ? 'Workflow override' : 'Application defaults'} · {(budget ?? effectiveBudget(record.overrides)).maxModelCalls} calls · {(budget ?? effectiveBudget(record.overrides)).activeSeconds} seconds</p>
              <p>Edit explicit budgets in the workflow’s Execution budgets. Provider deadlines remain separate.</p></div>}
            {current.id==='privacy' && <div className="settings-note"><strong>Private data stays explicit</strong>
              <p>Select resources and private sections in the node editor. External transfers require separate approval for the current plan. Provider destination trust is managed per profile.</p>
              <button onClick={()=>setCategory('models')}>Manage provider trust</button></div>}
            {current.id==='storage' && <div className="settings-note"><strong>Local storage</strong>
              <p>Preferences and projects are stored in the local SQLite data directory. Workspace tabs, panel state and library views remain in browser storage. Back up the data directory and its vault key together.</p>
              <button onClick={()=>void exportSettings()}>Export preferences</button>
              <p>Exports registered preference overrides only. Provider profiles, credentials, trust, resources and run history are excluded.</p></div>}
            {current.id==='about' && <div className="settings-note"><strong>SMYS Circuits</strong><p>Developer Preview · 0.1.0</p><p>Local visual workspace for explicit AI workflows.</p></div>}
          </main>
        </div>
        <div className={saving?'settings-save-indicator':'settings-sr-only'} aria-live="polite">{saving?'Saving…':''}</div>
      </section>
    </div>}
  </SettingsContext.Provider>;
}

function SettingField({definition:d,record,disabled,update}:{definition:SettingDefinition;record:SettingsRecord;disabled:boolean;
  update:(changes:Record<string,SettingValue>,reset:string[])=>Promise<void>}) {
  const resolved=settingsRegistry.resolve(record.overrides,d.id);
  const [draft,setDraft]=useState(String(resolved.value ?? ''));
  const [error,setError]=useState('');
  const [showSource,setShowSource]=useState(false);
  const overridden=Object.hasOwn(record.overrides,d.id);
  const dirty=d.editor.kind!=='boolean' && draft!==String(resolved.value ?? '');
  useEffect(()=>{setDraft(String(resolved.value ?? ''));setError('');},[resolved.value]);
  function commit() {
    const value=d.editor.kind==='number' ? (draft.trim()===''?null:Number(draft)) : draft;
    const parsed=d.schema.safeParse(value);
    if(!parsed.success) {setError('Enter a valid value'+(d.editor.min!==undefined?' between '+d.editor.min+' and '+d.editor.max:'')+'.');return;}
    setError('');
    if(value!==resolved.value) void update({[d.id]:value},[]);
  }
  return <div className="setting-field">
    <div className="setting-copy">
      <div className="setting-label"><label htmlFor={'setting-'+d.id}>{d.label}</label>
        {!overridden && <button className="setting-info" aria-label={'Value source for '+d.label} aria-expanded={showSource}
          onClick={()=>setShowSource(v=>!v)}><Icon name="info" size={14}/></button>}</div>
      <p>{d.description}</p>
      {(overridden || showSource) && <small className="setting-source">Effective · {resolved.value===null?'No application override':String(resolved.value)} · {resolved.source}</small>}
      {error && <p className="settings-error" role="alert">{error}</p>}
    </div>
    <div className="setting-controls">
      {d.editor.kind==='boolean' ? <input id={'setting-'+d.id} type="checkbox" role="switch" checked={Boolean(resolved.value)} disabled={disabled}
        onChange={e=>void update({[d.id]:e.target.checked},[])}/> :
        <input id={'setting-'+d.id} type={d.editor.kind==='number'?'number':'text'} min={d.editor.min} max={d.editor.max} step={d.editor.step}
          value={draft} placeholder="Unset" disabled={disabled} aria-invalid={!!error} onChange={e=>setDraft(e.target.value)}
          onBlur={e=>{if(!(e.relatedTarget as HTMLElement|null)?.closest('.setting-controls button')) commit();}} onKeyDown={e=>{if(e.key==='Enter') e.currentTarget.blur();}}/>}
      {(overridden || dirty) && <button disabled={disabled} onClick={()=>{
        setDraft(String(d.defaultValue ?? ''));setError('');
        if(overridden) void update({},[d.id]);
      }} aria-label={'Reset '+d.label}>Reset</button>}
    </div>
  </div>;
}

function InferencePreview({providers,record}:{providers:Provider[];record:SettingsRecord}) {
  const [id,setId]=useState('');
  const provider=providers.find(p=>p.id===id);
  let resolution:ReturnType<typeof resolveGeneration>|undefined;
  let error='';
  if(provider) {
    try {resolution=resolveGeneration({dialect:provider.dialect ?? 'generic',reasoningModel:provider.reasoningModel,
      legacyMax:provider.runtimeLimits.maxOutputTokens,defaults:defaultSampling(record.overrides),profile:provider.generationDefaults});}
    catch(e){error=message(e);}
  }
  return <div className="settings-note"><strong>Profile value preview</strong>
    <p>Inspect fallback values before node or connected overrides are applied.</p>
    <label className="settings-profile-select">Provider profile<select value={id} onChange={e=>setId(e.target.value)}>
      <option value="">Select a profile</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias}</option>)}
    </select></label>
    {error && <p role="alert">{error}</p>}
    {resolution && <>
      {(['temperature','top_p'] as const).map(key=><p key={key}>{key} · {resolution!.effective.sampling?.[key] ?? 'Implicit model default'} · {resolution!.sources[key] ?? 'Provider/model'}</p>)}
      {resolution.warnings.map(w=><p key={w}>{w}</p>)}
    </>}
    {!providers.length && <p>No provider profiles configured.</p>}
  </div>;
}
