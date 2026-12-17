import {useEffect,useRef,useState} from 'react';
import type {DragEvent} from 'react';
import {FILE_MAX_BYTES,fileDataSchema,profileExportSchema} from '@circuits/contracts';
import type {HumanProfile,LocalTextFile,ProfileData,ProfileSection,WorkflowRecord,Provider} from '@circuits/contracts';
import {api,message} from '../../shared/api.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {Markdown} from '../../shared/markdown/index.tsx';
import {Icon} from '../../shared/icons.tsx';

export const knowledgeDragType='application/x-smys-knowledge';
export type KnowledgeSelection={kind:'profile';resourceId:string;sectionId:string}|{kind:'file';resourceId:string};
const descriptions:Record<string,string>={
  Identity:'How you describe yourself and the roles that matter to you.',
  Occupation:'Your professional activities and responsibilities.',
  Expertise:'Knowledge, skills and experience you want to share.',
  Interests:'Subjects and activities you enjoy exploring.',
  Worldview:'Beliefs and perspectives that shape your understanding.',
  Principles:'Values and principles that guide your decisions.',
  Goals:'Short-term and long-term objectives.',
  Preferences:'How you prefer to communicate and collaborate.',
  Constraints:'Practical limits and boundaries to respect.',
  'Writing Style':'Editorial preferences and examples of your writing.'
};
function description(s:ProfileSection) {return descriptions[s.name] ?? 'A custom section for information you choose to share.';}
function download(name:string,content:string,type:string) {
  const url=URL.createObjectURL(new Blob([content],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();URL.revokeObjectURL(url);
}
async function readFile(file:File) {
  if(file.size>FILE_MAX_BYTES) throw new Error('File exceeds 128 KiB');
  return fileDataSchema.parse({name:file.name,content:new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()),sensitivity:'private'});
}
function changed() {window.dispatchEvent(new Event('knowledge-changed'));}
function dragSelection(e:DragEvent,selection:KnowledgeSelection) {
  e.dataTransfer.setData(knowledgeDragType,JSON.stringify(selection));e.dataTransfer.effectAllowed='copy';
}
export function parseKnowledgeSelection(raw:string):KnowledgeSelection|undefined {
  try {
    const v=JSON.parse(raw) as Partial<KnowledgeSelection> & {sectionId?:unknown};
    if(!v || typeof v.resourceId!=='string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(v.resourceId)) return;
    if(v.kind==='file') return {kind:'file',resourceId:v.resourceId};
    if(v.kind==='profile' && typeof v.sectionId==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v.sectionId))
      return {kind:'profile',resourceId:v.resourceId,sectionId:v.sectionId};
  } catch {/* Ignore unsupported drag payloads. */}
}
export async function resolveKnowledgeSelection(selection:KnowledgeSelection):Promise<Record<string,unknown>> {
  if(selection.kind==='profile') {
    const profiles=await api<HumanProfile[]>('/knowledge/profiles');
    const profile=profiles.find(p=>p.id===selection.resourceId);
    if(!profile?.sections.some(s=>s.id===selection.sectionId)) throw new Error('Profile section is unavailable.');
    return {profileId:profile.id,sectionId:selection.sectionId,allowPrivate:false};
  }
  const files=await api<LocalTextFile[]>('/knowledge/files');
  if(!files.some(f=>f.id===selection.resourceId)) throw new Error('Document is unavailable.');
  return {fileId:selection.resourceId,allowPrivate:false};
}
function Menu({children,label='Resource actions'}:{children:React.ReactNode;label?:string}) {
  return <details className="knowledge-menu"><summary aria-label={label} title={label}><Icon name="more" size={18}/></summary>
    <div onClick={e=>{if((e.target as HTMLElement).closest('button')) (e.currentTarget.parentElement as HTMLDetailsElement).open=false;}}>{children}</div>
  </details>;
}
function Technical({id,revision,hash}:{id:string;revision:number;hash?:string}) {
  return <details className="knowledge-technical"><summary>Technical details</summary>
    <dl><dt>Source ID</dt><dd>{id}</dd><dt>Revision</dt><dd>{revision}</dd>
      {hash && <><dt>SHA-256</dt><dd>{hash}</dd></>}</dl></details>;
}
type InterviewConfig={profileId:string;allowPrivate:boolean;mode:'acquaintance'|'update';objectives:string;language:string};
type LibraryProps={initialProfileId?:string;onClose:()=>void;onAdd?:(s:KnowledgeSelection)=>void;onOpenWorkflow?:(w:WorkflowRecord)=>void};
export function KnowledgeLibrary({onClose,onAdd,onOpenWorkflow,initialProfileId}:LibraryProps) {
  const [profiles,setProfiles]=useState<HumanProfile[]>([]);
  const [files,setFiles]=useState<LocalTextFile[]>([]);
  const [workflows,setWorkflows]=useState<WorkflowRecord[]>([]);
  const [search,setSearch]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [expanded,setExpanded]=useState<string>();
  const [editor,setEditor]=useState<string|undefined>(initialProfileId);
  const [interview,setInterview]=useState<InterviewConfig>();
  const [starting,setStarting]=useState(false);
  const [providers,setProviders]=useState<Provider[]>([]);
  const [providerId,setProviderId]=useState('');
  const [reader,setReader]=useState<string>();
  const [form,setForm]=useState<{kind:'profile'|'file'|'rename-profile'|'rename-file';id?:string;name:string}>();
  const [fileDraft,setFileDraft]=useState('');
  const profileImport=useRef<HTMLInputElement>(null),fileImport=useRef<HTMLInputElement>(null);
  async function reload() {
    try {
      const [ps,fs,ws]=await Promise.all([api<HumanProfile[]>('/knowledge/profiles'),api<LocalTextFile[]>('/knowledge/files'),api<WorkflowRecord[]>('/workflows')]);
      setProfiles(ps);setFiles(fs);setWorkflows(ws);
    } catch(e) {setError(message(e));} finally {setLoading(false);}
  }
  useEffect(()=>{
    void reload();const refresh=()=>void reload();
    window.addEventListener('knowledge-changed',refresh);return ()=>window.removeEventListener('knowledge-changed',refresh);
  },[]);
  async function perform(fn:()=>Promise<void>) {
    setError('');try {await fn();await reload();changed();} catch(e) {setError(message(e));}
  }
  async function submitForm() {
    if(!form || !form.name.trim()) return;
    await perform(async()=>{
      if(form.kind==='profile') {
        const p=await api<HumanProfile>('/knowledge/profiles','POST',{name:form.name});setEditor(p.id);
      } else if(form.kind==='file') {
        const f=await api<LocalTextFile>('/knowledge/files','POST',{name:form.name,content:fileDraft,sensitivity:'private'});setReader(f.id);
      } else if(form.kind==='rename-profile') {
        const p=profiles.find(p=>p.id===form.id);if(!p) throw new Error('Profile unavailable');
        await api('/knowledge/profiles/'+p.id,'PUT',{revision:p.revision,profile:{name:form.name,sections:p.sections}});
      } else {
        const f=files.find(f=>f.id===form.id);if(!f) throw new Error('Document unavailable');
        await api('/knowledge/files/'+f.id,'PUT',{revision:f.revision,file:{name:form.name,content:f.content,sensitivity:f.sensitivity}});
      }
      setForm(undefined);setFileDraft('');
    });
  }
  function prepareInterview(p:HumanProfile) {
    setEditor('');setProviderId('');void api<Provider[]>('/providers').then(setProviders).catch(e=>setError(message(e)));setInterview({profileId:p.id,allowPrivate:false,mode:p.sections.some(s=>s.content.trim())?'update':'acquaintance',objectives:'',language:'English'});setError('');
  }
  async function startInterview() {
    if(!interview || starting) return;
    setStarting(true);setError('');
    try {
      const graph=await api<import('@circuits/contracts').Workflow>('/knowledge/interview-template','POST',interview);
      const record=await api<WorkflowRecord>('/workflows','POST',{graph});
      if(providerId) await api('/workflows/'+record.id+'/provider-bindings/demo-model','PUT',{providerId});
      const opened=providerId ? await api<WorkflowRecord>('/workflows/'+record.id) : record;
      setInterview(undefined);onOpenWorkflow?.(opened);
    } catch(e) {setError(message(e));} finally {setStarting(false);}
  }
  async function exportProfile(p:HumanProfile) {
    if(!window.confirm('Export this profile, including its private sections?')) return;
    await perform(async()=>download('human-profile.json',JSON.stringify(await api('/knowledge/profiles/'+p.id+'/export'),null,2),'application/json'));
  }
  function exportFile(f:LocalTextFile) {
    if(f.sensitivity==='private' && !window.confirm('Export this private document?')) return;
    download(f.name,f.content,'text/plain');
  }
  function removeProfile(p:HumanProfile) {
    if(window.confirm('Delete this profile? Connected sections will become unavailable.')) void perform(async()=>{await api('/knowledge/profiles/'+p.id,'DELETE',{revision:p.revision});});
  }
  function removeFile(f:LocalTextFile) {
    if(window.confirm('Delete this document? Connected sources will become unavailable.')) void perform(async()=>{await api('/knowledge/files/'+f.id,'DELETE',{revision:f.revision});});
  }
  const query=search.trim().toLowerCase();
  const matches=(s:string)=>s.toLowerCase().includes(query);
  const shownProfiles=profiles.filter(p=>matches(p.name) || p.sections.some(s=>matches(s.name)));
  const shownFiles=files.filter(f=>matches(f.name));
  const currentProfile=profiles.find(p=>p.id===editor),currentFile=files.find(f=>f.id===reader);
  return <>
    <aside className="library floating-panel knowledge-library" aria-label="Knowledge library">
      <div className="library-top"><strong>Knowledge</strong><button aria-label="Close knowledge library" onClick={onClose}>×</button></div>
      <label className="library-search"><Icon name="search" size={17}/><input aria-label="Search knowledge" placeholder="Search knowledge…" value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <div className="knowledge-create"><button onClick={()=>setForm({kind:'profile',name:''})}><Icon name="plus" size={15}/> Profile</button>
        <button onClick={()=>{setFileDraft('');setForm({kind:'file',name:'Untitled.md'});}}><Icon name="plus" size={15}/> Document</button>
        <Menu label="Import resources"><button onClick={()=>profileImport.current?.click()}>Import profile</button><button onClick={()=>fileImport.current?.click()}>Import text or Markdown</button></Menu>
      </div>
      <input hidden ref={profileImport} type="file" accept=".json,application/json" onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';if(f) void perform(async()=>{
          if(f.size>900000) throw new Error('Profile exceeds import limit');
          const data=profileExportSchema.parse(JSON.parse(await f.text()));
          const p=await api<HumanProfile>('/knowledge/import','POST',data);setEditor(p.id);
        });
      }}/>
      <input hidden ref={fileImport} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';if(f) void perform(async()=>{
          const added=await api<LocalTextFile>('/knowledge/files','POST',await readFile(f));setReader(added.id);
        });
      }}/>
      <div className="knowledge-results">
      {error && <p role="alert">{error}</p>}
      {loading ? <p>Loading knowledge…</p> : !profiles.length && !files.length ?
        <div className="knowledge-empty"><Icon name="book" size={28}/><h3>Your knowledge library</h3>
          <p>Create a profile with your own sections or import a text or Markdown document. Connect only what a workflow needs.</p></div> :
        !shownProfiles.length && !shownFiles.length ? <p className="muted">No matching resources.</p> : <>
          {!!shownProfiles.length && <section><h3>Profiles</h3>{shownProfiles.map(p=><article className="knowledge-card" key={p.id}>
            <div className="knowledge-card-head"><button className="knowledge-card-title" onClick={()=>setEditor(p.id)}><Icon name="book" size={17}/><span>{p.name}<small>Profile · {p.sections.length} sections</small></span></button>
              <Menu><button onClick={()=>setEditor(p.id)}>Open profile</button><button onClick={()=>prepareInterview(p)}>Start interview</button><button onClick={()=>setForm({kind:'rename-profile',id:p.id,name:p.name})}>Rename</button>
                <button onClick={()=>void exportProfile(p)}>Export</button><button onClick={()=>removeProfile(p)}>Delete</button></Menu></div>
            <button className="knowledge-expand" onClick={()=>prepareInterview(p)}>Start interview</button>
            <button className="knowledge-expand" aria-expanded={expanded===p.id || !!query} onClick={()=>setExpanded(expanded===p.id?'':p.id)}>
              {expanded===p.id || query?'▾':'▸'} Sections</button>
            {(expanded===p.id || !!query) && <div className="knowledge-section-list">{p.sections.filter(s=>matches(p.name) || matches(s.name)).map(s=>{
              const selection:KnowledgeSelection={kind:'profile',resourceId:p.id,sectionId:s.id};
              return <div key={s.id} className="knowledge-section-row" draggable={!!onAdd} onDragStart={e=>dragSelection(e,selection)}>
                <span>{s.name}<small>{s.content.trim()?'Filled':'Empty'} · {s.sensitivity==='private'?'Private':'Normal'}</small>
                  {s.sensitivity==='normal' && s.content.trim() && <small className="resource-excerpt">{s.content}</small>}</span>
                {onAdd && <button aria-label={'Add '+s.name+' to canvas'} title="Add to canvas" onClick={()=>onAdd(selection)}>＋</button>}
              </div>;
            })}</div>}
          </article>)}</section>}
          {!!shownFiles.length && <section><h3>Documents</h3>{shownFiles.map(f=>{
            const selection:KnowledgeSelection={kind:'file',resourceId:f.id};
            return <article className="knowledge-card" key={f.id}>
              <div className="knowledge-card-head"><button className="knowledge-card-title" draggable={!!onAdd} onDragStart={e=>dragSelection(e,selection)} onClick={()=>setReader(f.id)}>
                <Icon name="source" size={17}/><span>{f.name}<small>Document · {f.sensitivity==='private'?'Private':'Normal'}</small></span></button>
                <Menu><button onClick={()=>setReader(f.id)}>Read document</button><button onClick={()=>setForm({kind:'rename-file',id:f.id,name:f.name})}>Rename</button>
                  <button onClick={()=>exportFile(f)}>Export</button><button onClick={()=>removeFile(f)}>Delete</button></Menu></div>
              {f.sensitivity==='normal' && f.content.trim() && <p className="resource-excerpt">{f.content}</p>}
              {onAdd && <button className="knowledge-expand" onClick={()=>onAdd(selection)}>＋ Add to canvas</button>}
            </article>;
          })}</section>}
        </>}
      </div>
    </aside>
    {form && <SurfaceDialog title={form.kind==='profile'?'Create profile':form.kind==='file'?'Create document':'Rename resource'} onClose={()=>setForm(undefined)}>
      <label>Name<input autoFocus maxLength={160} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
      {form.kind==='file' && <label>Markdown content<textarea rows={10} value={fileDraft} onChange={e=>setFileDraft(e.target.value)}/></label>}
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={()=>setForm(undefined)}>Cancel</button><button className="primary" disabled={!form.name.trim()} onClick={()=>void submitForm()}>{form.kind.startsWith('rename')?'Save name':'Create'}</button></footer>
    </SurfaceDialog>}
    {interview && <SurfaceDialog title="Know Thyself · Start interview" onClose={()=>setInterview(undefined)}>
      <p>Open an editable circuit for {profiles.find(p=>p.id===interview.profileId)?.name}. Choose a provider for the interview or select one in the circuit before running.</p>
      <label>Interview mode<select value={interview.mode} onChange={e=>setInterview({...interview,mode:e.target.value as InterviewConfig['mode']})}>
        <option value="acquaintance">Initial acquaintance</option><option value="update">Update profile</option></select></label>
      <label>Objectives (optional)<textarea value={interview.objectives} maxLength={2000} onChange={e=>setInterview({...interview,objectives:e.target.value})}/></label>
      <label>Inference provider<select value={providerId} onChange={e=>setProviderId(e.target.value)}>
        <option value="">Select later in the circuit</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
      </select></label>
      <label>Preferred language<input value={interview.language} maxLength={80} onChange={e=>setInterview({...interview,language:e.target.value})}/></label>
      {profiles.find(p=>p.id===interview.profileId)?.sections.some(s=>s.sensitivity==='private' && !!s.content.trim()) &&
        <label><input type="checkbox" checked={interview.allowPrivate} onChange={e=>setInterview({...interview,allowPrivate:e.target.checked})}/> Include private sections in this interview</label>}
      {error && <p role="alert">{error}</p>}
      <footer><button onClick={()=>setInterview(undefined)}>Cancel</button><button className="primary" disabled={starting} onClick={()=>void startInterview()}>Open interview circuit</button></footer>
    </SurfaceDialog>}
    {currentProfile && <ProfileEditor profile={currentProfile} onInterview={()=>prepareInterview(currentProfile)} workflows={workflows} onOpenWorkflow={onOpenWorkflow}
      onClose={()=>setEditor(undefined)} onSaved={p=>{setProfiles(old=>old.map(x=>x.id===p.id?p:x));changed();}}/>}
    {currentFile && <DocumentReader file={currentFile} onClose={()=>setReader(undefined)} onSaved={f=>{
      setFiles(old=>old.map(x=>x.id===f.id?f:x));changed();
    }}/>}
  </>;
}

function ProfileEditor({profile,workflows,onOpenWorkflow,onClose,onSaved,onInterview}:{profile:HumanProfile;workflows:WorkflowRecord[];onInterview:()=>void;
  onOpenWorkflow?:LibraryProps['onOpenWorkflow'];onClose:()=>void;onSaved:(p:HumanProfile)=>void}) {
  const [base,setBase]=useState(profile);
  const [draft,setDraft]=useState<ProfileData>({name:profile.name,sections:structuredClone(profile.sections)});
  const [selected,setSelected]=useState<string>();
  const [revealed,setRevealed]=useState(false);
  const [preview,setPreview]=useState(false);
  const [error,setError]=useState('');
  const [status,setStatus]=useState('Saved');
  const [contentHash,setContentHash]=useState<string>();
  const section=draft.sections.find(s=>s.id===selected);
  useEffect(()=>{
    let active=true;
    setContentHash(undefined);
    const saved=base.sections.find(s=>s.id===selected);
    if(saved) void crypto.subtle.digest('SHA-256',new TextEncoder().encode(saved.content)).then(bytes=>{
      if(active) setContentHash(Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join(''));
    }).catch(()=>{/* The resolved Context also records the content hash. */});
    return ()=>{active=false;};
  },[base,selected]);
  const dirty=status==='Unsaved changes';
  const references=workflows.filter(w=>w.definition.nodes.some(n=>n.config.profileId===profile.id));
  function update(next:ProfileData) {setDraft(next);setStatus('Unsaved changes');setError('');}
  function updateSection(patch:Partial<ProfileSection>) {
    update({...draft,sections:draft.sections.map(s=>s.id===selected?{...s,...patch}:s)});
  }
  function select(id?:string) {setSelected(id);setRevealed(false);setPreview(false);}
  function close() {if(!dirty || window.confirm('Discard unsaved profile changes?')) onClose();}
  async function save() {
    try {
      const p=await api<HumanProfile>('/knowledge/profiles/'+base.id,'PUT',{revision:base.revision,profile:draft});
      setBase(p);setDraft({name:p.name,sections:structuredClone(p.sections)});setStatus('Saved');setError('');onSaved(p);
    } catch(e) {setError(message(e));}
  }
  function add() {
    if(draft.sections.length>=100) return;
    const s:ProfileSection={id:crypto.randomUUID(),name:'New section',content:'',sensitivity:'private'};
    update({...draft,sections:[...draft.sections,s]});select(s.id);
  }
  function move(delta:number) {
    const sections=[...draft.sections],i=sections.findIndex(s=>s.id===selected),j=i+delta;
    if(i<0 || j<0 || j>=sections.length) return;
    [sections[i],sections[j]]=[sections[j]!,sections[i]!];update({...draft,sections});
  }
  return <SurfaceDialog title={'Profile · '+base.name} fullScreen onClose={close}>
    <div className="profile-workspace">
      <nav className="profile-nav" aria-label="Profile sections">
        <button className={!selected?'active':''} onClick={()=>select()}>Overview</button>
        <small>Sections</small>
        {draft.sections.map(s=><button key={s.id} className={selected===s.id?'active':''} onClick={()=>select(s.id)}>
          <span>{s.name}</span><small>{s.content.trim()?'Filled':'Empty'}</small></button>)}
        <button onClick={add}>＋ Add section</button>
      </nav>
      <main className="profile-main">
        <div className="profile-status"><span role="status">{status}</span><button className="primary" disabled={!dirty} onClick={()=>void save()}>Save changes</button></div>
        {error && <p role="alert">{error}</p>}
        {!section ? <>
          <h1>Profile overview</h1><button disabled={dirty} onClick={onInterview}>Update through interview</button><p className="muted">Manage the sections you want to make available to workflows.</p>
          <label>Profile name<input value={draft.name} maxLength={160} onChange={e=>update({...draft,name:e.target.value})}/></label>
          <div className="profile-summary"><strong>{draft.sections.filter(s=>s.content.trim()).length} of {draft.sections.length} sections filled</strong>
            <small>Optional. Empty sections are welcome.</small></div>
          <div className="profile-section-cards">{draft.sections.map(s=><button key={s.id} onClick={()=>select(s.id)}>
            <strong>{s.name}</strong><span>{description(s)}</span><small>{s.content.trim()?'Filled':'Empty'} · {s.sensitivity==='private'?'Private':'Normal'}</small>
          </button>)}</div>
          <h2>Workflow references</h2>
          {references.length ? references.map(w=><p key={w.id}>{onOpenWorkflow?<button onClick={()=>{if(!dirty || window.confirm('Discard unsaved profile changes?')) {onClose();onOpenWorkflow(w);}}}>Open {w.definition.name}</button>:w.definition.name}</p>) :
            <p className="muted">No saved workflows reference this profile.</p>}
        </> : <>
          <button className="back-link" onClick={()=>select()}>← Profile overview</button>
          <h1>{section.name}</h1><p className="muted">{description(section)}</p>
          <div className="profile-fields"><label>Section name<input maxLength={160} value={section.name} onChange={e=>updateSection({name:e.target.value})}/></label>
            <label>Sensitivity<select value={section.sensitivity} onChange={e=>updateSection({sensitivity:e.target.value as ProfileSection['sensitivity']})}>
              <option value="private">Private</option><option value="normal">Normal</option></select></label>
            <Menu label="Section actions"><button onClick={()=>move(-1)}>Move up</button><button onClick={()=>move(1)}>Move down</button>
              <button onClick={()=>{if(window.confirm('Delete this section? Connected sources will become unavailable after saving.')) {
                update({...draft,sections:draft.sections.filter(s=>s.id!==selected)});select();
              }}}>Delete section</button></Menu></div>
          {section.sensitivity==='private' && !revealed ? <div className="private-reveal"><p>Private section content is hidden.</p>
            <button onClick={()=>setRevealed(true)}>Reveal to edit</button></div> : <>
            <div className="reading-toolbar"><strong>Content</strong><div><button aria-pressed={!preview} onClick={()=>setPreview(false)}>Write</button>
              <button aria-pressed={preview} onClick={()=>setPreview(true)}>Markdown preview</button></div></div>
            {preview ? <div className="knowledge-reading"><Markdown text={section.content || 'Nothing written yet.'}/></div> :
              <textarea className="profile-writing" aria-label="Section content" placeholder="Write in Markdown…" value={section.content}
                maxLength={200000} onChange={e=>updateSection({content:e.target.value})}/>}
          </>}
          <Technical id={base.id+'/'+section.id} revision={base.revision} hash={contentHash}/>
        </>}
      </main>
    </div>
  </SurfaceDialog>;
}
function DocumentReader({file,onClose,onSaved}:{file:LocalTextFile;onClose:()=>void;onSaved:(f:LocalTextFile)=>void}) {
  const [revealed,setRevealed]=useState(false),[editing,setEditing]=useState(false);
  const [content,setContent]=useState(file.content),[sensitivity,setSensitivity]=useState(file.sensitivity);
  const [error,setError]=useState('');
  const picker=useRef<HTMLInputElement>(null);
  async function save(body:{name:string;content:string;sensitivity:'private'|'normal'}) {
    try {
      const f=await api<LocalTextFile>('/knowledge/files/'+file.id,'PUT',{revision:file.revision,file:body});
      setContent(f.content);setSensitivity(f.sensitivity);setEditing(false);setError('');onSaved(f);
    } catch(e) {setError(message(e));}
  }
  function close() {if(!editing || window.confirm('Discard document edits?')) onClose();}
  return <SurfaceDialog title={'Document · '+file.name} fullScreen onClose={close}>
    <div className="document-reader">
      <div className="reading-toolbar"><div><strong>Document reader</strong><small>Local copy · {file.sensitivity==='private'?'Private':'Normal'}</small></div>
        <div>{!editing && <><button onClick={()=>picker.current?.click()}>Refresh from file</button>
          <button disabled={file.sensitivity==='private' && !revealed} onClick={()=>setEditing(true)}>Edit document</button></>}</div></div>
      <input hidden ref={picker} type="file" accept=".txt,.md,.markdown" onChange={e=>{
        const f=e.target.files?.[0];e.target.value='';if(f) void readFile(f).then(data=>save({...data,name:file.name,sensitivity:file.sensitivity})).catch(e=>setError(message(e)));
      }}/>
      {error && <p role="alert">{error}</p>}
      {file.sensitivity==='private' && !revealed ? <div className="private-reveal"><p>Private document content is hidden.</p>
        <button onClick={()=>setRevealed(true)}>Reveal private document</button></div> : editing ? <>
        <label>Sensitivity<select value={sensitivity} onChange={e=>setSensitivity(e.target.value as 'private'|'normal')}><option value="private">Private</option><option value="normal">Normal</option></select></label>
        <textarea className="profile-writing" aria-label="Document content" value={content} onChange={e=>setContent(e.target.value)}/>
        <footer><button onClick={()=>{setEditing(false);setContent(file.content);setSensitivity(file.sensitivity);}}>Cancel</button>
          <button className="primary" onClick={()=>void save({name:file.name,content,sensitivity})}>Save document</button></footer>
      </> : <div className="knowledge-reading"><Markdown text={file.content || 'This document is empty.'}/></div>}
      <Technical id={file.id} revision={file.revision} hash={file.contentHash}/>
    </div>
  </SurfaceDialog>;
}
