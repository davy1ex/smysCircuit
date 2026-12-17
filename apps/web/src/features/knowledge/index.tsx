import {useEffect,useRef,useState} from 'react';
import {FILE_MAX_BYTES,fileDataSchema,profileExportSchema} from '@circuits/contracts';
import type {HumanProfile,LocalTextFile,ProfileData,ProfileSection,WorkflowRecord} from '@circuits/contracts';
import {api,message} from '../../shared/api.ts';
import {SurfaceDialog,TextAreaField} from '../../shared/text-editor/index.tsx';

const newId=()=>crypto.randomUUID();
function downloadJson(name:string,data:unknown) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();URL.revokeObjectURL(url);
}
async function readFile(file:File) {
  if(file.size>FILE_MAX_BYTES) throw new Error('File exceeds 128 KiB');
  const bytes=await file.arrayBuffer();
  const content=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  return fileDataSchema.parse({name:file.name,content,sensitivity:'private'});
}
export function KnowledgeWorkspace({onClose}:{onClose:()=>void}) {
  const [profiles,setProfiles]=useState<HumanProfile[]>([]);
  const [files,setFiles]=useState<LocalTextFile[]>([]);
  const [workflows,setWorkflows]=useState<WorkflowRecord[]>([]);
  const [selected,setSelected]=useState('');
  const [sectionId,setSectionId]=useState('');
  const [fileId,setFileId]=useState('');
  const [draft,setDraft]=useState<ProfileData>();
  const [dirty,setDirty]=useState(false);
  const [name,setName]=useState('');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const importProfile=useRef<HTMLInputElement>(null);
  const filePicker=useRef<HTMLInputElement>(null);
  const refreshPicker=useRef<HTMLInputElement>(null);
  const current=profiles.find(p=>p.id===selected);
  const file=files.find(f=>f.id===fileId);
  const section=draft?.sections.find(s=>s.id===sectionId);
  const references=workflows.flatMap(w=>w.definition.nodes.filter(n=>
    selected && n.config.profileId===selected || fileId && n.config.fileId===fileId
  ).map(n=>w.definition.name+' / '+n.label));
  async function reload() {
    const [ps,fs,ws]=await Promise.all([api<HumanProfile[]>('/knowledge/profiles'),api<LocalTextFile[]>('/knowledge/files'),api<WorkflowRecord[]>('/workflows')]);
    setProfiles(ps);setFiles(fs);setWorkflows(ws);return {ps,fs};
  }
  useEffect(()=>{void reload().catch(e=>setError(message(e)));},[]);
  function canLeave() {return !dirty || window.confirm('Discard unsaved profile changes?');}
  function choose(p?:HumanProfile) {
    setSelected(p?.id ?? '');setDraft(p?{name:p.name,sections:structuredClone(p.sections)}:undefined);
    setSectionId(p?.sections[0]?.id ?? '');setFileId('');setDirty(false);setError('');
  }
  async function perform(fn:()=>Promise<void>) {
    setBusy(true);setError('');try {await fn();} catch(e) {setError(message(e));} finally {setBusy(false);}
  }
  function changeDraft(next:ProfileData) {setDraft(next);setDirty(true);}
  function changeSection(patch:Partial<ProfileSection>) {
    if(draft) changeDraft({...draft,sections:draft.sections.map(s=>s.id===sectionId?{...s,...patch}:s)});
  }
  function move(offset:number) {
    if(!draft) return;
    const sections=[...draft.sections],i=sections.findIndex(s=>s.id===sectionId),j=i+offset;
    if(i<0 || j<0 || j>=sections.length) return;
    [sections[i],sections[j]]=[sections[j]!,sections[i]!];changeDraft({...draft,sections});
  }
  function addSection() {
    if(!draft || draft.sections.length>=100) return;
    const s:ProfileSection={id:newId(),name:'New section',content:'',sensitivity:'private'};
    changeDraft({...draft,sections:[...draft.sections,s]});setSectionId(s.id);
  }
  async function save() {
    if(!current || !draft) return;
    const p=await api<HumanProfile>('/knowledge/profiles/'+current.id,'PUT',{revision:current.revision,profile:draft});
    await reload();choose(p);setSectionId(sectionId);
  }
  async function create() {
    if(!canLeave()) return;
    const p=await api<HumanProfile>('/knowledge/profiles','POST',{name});await reload();choose(p);setName('');
  }
  async function removeProfile() {
    if(!current || !window.confirm('Delete this profile? Connected sections will become unavailable. Historical runs remain.')) return;
    await api('/knowledge/profiles/'+current.id,'DELETE',{revision:current.revision});await reload();choose();
  }
  async function importFile(selectedFile:File,refresh=false) {
    const data=await readFile(selectedFile);
    if(refresh && file) {
      const updated=await api<LocalTextFile>('/knowledge/files/'+file.id,'PUT',{revision:file.revision,file:{...data,sensitivity:file.sensitivity}});
      await reload();setFileId(updated.id);
    } else {
      const added=await api<LocalTextFile>('/knowledge/files','POST',data);await reload();
      setSelected('');setDraft(undefined);setDirty(false);setFileId(added.id);
    }
  }
  return <SurfaceDialog title="Personal Knowledge" fullScreen onClose={()=>{if(canLeave()) onClose();}}>
    <p>Manage local profiles and explicitly imported text files. Nothing is connected automatically.</p>
    <div className="knowledge-layout">
      <nav className="knowledge-nav" aria-label="Knowledge resources">
        <h3>Profiles</h3>
        {profiles.map(p=><button key={p.id} className={p.id===selected?'active':''} onClick={()=>{if(canLeave()) choose(p);}}>{p.name} · r{p.revision}</button>)}
        <label>New profile name<input value={name} onChange={e=>setName(e.target.value)}/></label>
        <button disabled={busy || !name.trim()} onClick={()=>void perform(create)}>Create profile</button>
        <button onClick={()=>{if(canLeave()) importProfile.current?.click();}}>Import profile</button>
        <input hidden ref={importProfile} type="file" accept=".json,application/json" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';if(f) void perform(async()=>{
            if(f.size>900000) throw new Error('Profile exceeds import limit');
            const data=profileExportSchema.parse(JSON.parse(await f.text()));
            const p=await api<HumanProfile>('/knowledge/import','POST',data);await reload();choose(p);
          });
        }}/>
        <h3>Local files</h3>
        {files.map(f=><button key={f.id} className={f.id===fileId?'active':''} onClick={()=>{
          if(canLeave()) {choose();setFileId(f.id);}
        }}>{f.name} · r{f.revision}</button>)}
        <button onClick={()=>{if(canLeave()) filePicker.current?.click();}}>Import text or Markdown</button>
        <input hidden ref={filePicker} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" onChange={e=>{
          const f=e.target.files?.[0];e.target.value='';if(f) void perform(()=>importFile(f));
        }}/>
      </nav>
      <main className="knowledge-content">
        {(current || file) && <details><summary>Saved workflow references · {references.length}</summary>
          {references.length ? references.map((r,i)=><p key={i}>{r}</p>) : <p>No saved references.</p>}
        </details>}
        {current && draft ? <>
          <div className="knowledge-actions">
            <label>Profile name<input value={draft.name} onChange={e=>changeDraft({...draft,name:e.target.value})}/></label>
            <button disabled={!dirty || busy} className="primary" onClick={()=>void perform(save)}>Save changes</button>
            <button disabled={dirty || busy} onClick={()=>void perform(async()=>downloadJson('human-profile.json',await api('/knowledge/profiles/'+current.id+'/export')))}>Export profile</button>
            <button disabled={busy} onClick={()=>void perform(removeProfile)}>Delete profile</button>
            <span role="status">{dirty?'Unsaved changes':'Saved · r'+current.revision}</span>
          </div>
          <div className="knowledge-sections">
            <nav aria-label="Profile sections">
              {draft.sections.map(s=><button key={s.id} className={s.id===sectionId?'active':''} onClick={()=>setSectionId(s.id)}>{s.name}</button>)}
              <button onClick={addSection}>Add section</button>
            </nav>
            <section>{section ? <>
              <div className="knowledge-actions">
                <label>Section name<input value={section.name} onChange={e=>changeSection({name:e.target.value})}/></label>
                <label>Sensitivity<select value={section.sensitivity} onChange={e=>changeSection({sensitivity:e.target.value as ProfileSection['sensitivity']})}>
                  <option value="private">Private</option><option value="normal">Normal</option>
                </select></label>
                <button onClick={()=>move(-1)}>Move up</button><button onClick={()=>move(1)}>Move down</button>
                <button onClick={()=>{if(window.confirm('Delete this section? Existing references will become unavailable after saving.')) {
                  const sections=draft.sections.filter(s=>s.id!==sectionId);changeDraft({...draft,sections});setSectionId(sections[0]?.id ?? '');
                }}}>Delete section</button>
              </div>
              <TextAreaField label="Section content" value={section.content} onChange={content=>changeSection({content})} rows={18}/>
            </>:<p>Add a section to begin.</p>}</section>
          </div>
        </> : file ? <>
          <h3>{file.name}</h3><p>Local copy · available · revision {file.revision} · SHA-256 {file.contentHash}</p>
          <div className="knowledge-actions">
            <label>Sensitivity<select value={file.sensitivity} onChange={e=>void perform(async()=>{
              await api('/knowledge/files/'+file.id,'PUT',{revision:file.revision,file:{name:file.name,content:file.content,sensitivity:e.target.value}});await reload();
            })}><option value="private">Private</option><option value="normal">Normal</option></select></label>
            <button onClick={()=>refreshPicker.current?.click()}>Refresh by selecting file</button>
            <input hidden ref={refreshPicker} type="file" accept=".txt,.md,.markdown" onChange={e=>{
              const f=e.target.files?.[0];e.target.value='';if(f) void perform(()=>importFile(f,true));
            }}/>
            <button onClick={()=>void perform(async()=>{
              if(!window.confirm('Delete this local file resource? Connected sources will become unavailable.')) return;
              await api('/knowledge/files/'+file.id,'DELETE',{revision:file.revision});await reload();setFileId('');
            })}>Delete file resource</button>
          </div>
          <pre className="knowledge-preview">{file.content}</pre>
        </>:<p>Select a resource or create a profile to begin.</p>}
      </main>
    </div>
    {error && <p role="alert">{error}</p>}
  </SurfaceDialog>;
}
