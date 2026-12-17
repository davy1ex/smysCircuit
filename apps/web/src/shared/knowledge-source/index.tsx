import {useEffect,useState} from 'react';
import type {HumanProfile,LocalTextFile} from '@circuits/contracts';
import {api,message} from '../api.ts';
export function KnowledgeSourceField({kind,config,onChange}:{kind:'profile'|'file'|'target';config:Record<string,unknown>;onChange:(patch:Record<string,unknown>)=>void}) {
  const [profiles,setProfiles]=useState<HumanProfile[]>([]);
  const [files,setFiles]=useState<LocalTextFile[]>([]);
  const [error,setError]=useState('');
  useEffect(()=>{
    let alive=true;
    function load() {
    const request=kind!=='file'?api<HumanProfile[]>('/knowledge/profiles').then(v=>{if(alive) setProfiles(v);}):
      api<LocalTextFile[]>('/knowledge/files').then(v=>{if(alive) setFiles(v);});
    void request.catch(e=>{if(alive) setError(message(e));});
    }
    load();window.addEventListener('knowledge-changed',load);return ()=>{alive=false;window.removeEventListener('knowledge-changed',load);};
  },[kind]);
  const profile=profiles.find(p=>p.id===config.profileId);
  const section=profile?.sections.find(s=>s.id===config.sectionId);
  const file=files.find(f=>f.id===config.fileId);
  const selected=kind==='profile'?section:file;
  const privateSource=selected?.sensitivity==='private';
  if(kind==='target') return <div className="knowledge-source-field">
    <label>Target profile<select value={String(config.profileId ?? '')} onChange={e=>onChange({profileId:e.target.value,allowPrivate:false})}>
      <option value="">Select local profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
    </select></label>
    {profile?.sections.some(s=>s.sensitivity==='private' && !!s.content.trim()) && <label><input type="checkbox" checked={config.allowPrivate===true}
      onChange={e=>onChange({allowPrivate:e.target.checked})}/> Include private sections in the interview</label>}
    {error && <p role="alert">{error}</p>}
  </div>;
  return <div className="knowledge-source-field">
    {kind==='profile'?<>
      <label>Profile<select value={String(config.profileId ?? '')} onChange={e=>onChange({profileId:e.target.value,sectionId:'',allowPrivate:false})}>
        <option value="">Select local profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select></label>
      <label>Section<select value={String(config.sectionId ?? '')} onChange={e=>onChange({sectionId:e.target.value,allowPrivate:false})}>
        <option value="">Select section</option>{profile?.sections.map(s=><option key={s.id} value={s.id}>{s.name} · {s.sensitivity}</option>)}
      </select></label>
    </>:<label>File<select value={String(config.fileId ?? '')} onChange={e=>onChange({fileId:e.target.value,allowPrivate:false})}>
      <option value="">Select local file</option>{files.map(f=><option key={f.id} value={f.id}>{f.name} · {f.sensitivity}</option>)}
    </select></label>}
    {Boolean(config.profileId && !profile || profile && config.sectionId && !section || config.fileId && !file) && <p role="status">Resource unavailable. Select a local resource.</p>}
    {privateSource && <label><input type="checkbox" checked={config.allowPrivate===true} onChange={e=>onChange({allowPrivate:e.target.checked})}/> Include this private source</label>}
    {selected && <details className="knowledge-source-preview"><summary>Preview selected content · r{kind==='profile'?profile?.revision:file?.revision}{privateSource?' · private':''}</summary>
      <pre>{selected.content || '(Empty section)'}</pre></details>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
