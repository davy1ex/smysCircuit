import {useEffect,useState} from 'react';
import {SurfaceDialog} from '../text-editor/index.tsx';
import {Markdown} from '../markdown/index.tsx';
import {api,message} from '../api.ts';
import type {ChatKnowledgeSource} from '@circuits/contracts';
type ChatPreferences={excluded:string[];knowledge:ChatKnowledgeSource[];partial?:string};

export type DocumentVersion={id:string;name:string;revision:number;content:string;createdAt:string;updatedAt:string;sensitivity:'normal'|'private';
  origin?:{chatId?:string;runId?:string;eventId?:string};restoredFrom?:number|null};
type Origin=NonNullable<DocumentVersion['origin']>;
export type ArtifactSurface={kind:'library'}|{kind:'save';text:string;origin:Origin}|{kind:'update';text:string;origin:Origin}|{kind:'view';id:string}|{kind:'proposal';id:string;revision:number;text:string;origin:Origin};
export type Pin={artifactId:string;revision:number};

// A bounded line comparison retains the common prefix and suffix and shows the changed block.
export function MarkdownDiff({before,after}:{before:string;after:string}) {
  const a=before.split('\n'),b=after.split('\n');
  let start=0,end=0;
  while(start<a.length && start<b.length && a[start]===b[start]) start++;
  while(end<a.length-start && end<b.length-start && a[a.length-1-end]===b[b.length-1-end]) end++;
  const removed=a.slice(start,a.length-end),added=b.slice(start,b.length-end);
  return <section aria-label="Markdown diff" className="artifact-diff">
    {!removed.length && !added.length?<p>No content changes.</p>:<>
      <pre className="removed">{removed.map((l)=>'- '+l+'\n').join('')}</pre>
      <pre className="added">{added.map((l)=>'+ '+l+'\n').join('')}</pre></>}
  </section>;
}

export function ArtifactDialog({surface,chatId,preferences,change,close,openSource,onSaved,openWorkspace}:{
  surface:ArtifactSurface;chatId:string;preferences:ChatPreferences;change:(p:ChatPreferences)=>void;close:()=>void;openSource:(id:string,runId?:string,eventId?:string)=>void;onSaved?:(id:string)=>void;openWorkspace?:(id:string)=>void
}) {
  const [mode,setMode]=useState(surface.kind);
  const [list,setList]=useState<DocumentVersion[]>([]);
  const [doc,setDoc]=useState<DocumentVersion>();
  const [history,setHistory]=useState<DocumentVersion[]>([]);
  const [selected,setSelected]=useState(1);
  const [name,setName]=useState(surface.kind==='save'?'Untitled artifact':'');
  const [text,setText]=useState(surface.kind==='save'||surface.kind==='update'||surface.kind==='proposal'?surface.text:'');
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState<DocumentVersion>();
  const [busy,setBusy]=useState(false);
  const [sourceRun,setSourceRun]=useState<{id:string;status:string;workflowId:string;startedAt:string}>();
  const [choice,setChoice]=useState('');
  const origin=surface.kind==='save'||surface.kind==='update'||surface.kind==='proposal'?surface.origin:undefined;
  useEffect(()=>{
    let active=true;
    void api<DocumentVersion[]>('/markdown-artifacts').then(async docs=>{
      if(!active)return;
      setList(docs);
      if(surface.kind==='proposal') {
        const d=await api<DocumentVersion>('/markdown-artifacts/'+surface.id+'/version?revision='+surface.revision);
        if(active){setDoc(d);setName(d.name);setMode('update');}
      }
      if(surface.kind==='view') {
        const d=await api<DocumentVersion>('/markdown-artifacts/'+surface.id);
        const versions=await api<DocumentVersion[]>('/markdown-artifacts/'+surface.id+'/versions');
        if(active){setDoc(d);setName(d.name);setText(d.content);setSelected(d.revision);setHistory(versions);}
      }
    }).catch(e=>{if(active)setError(message(e));});
    return ()=>{active=false;};
  },[surface]);
  async function load(id:string,edit=false) {
    setError('');setConflict(undefined);
    try {
      const d=await api<DocumentVersion>('/markdown-artifacts/'+id);
      const pin=preferences.knowledge.find(s=>s.kind==='artifact' && s.artifactId===id);
      const base=edit && pin?.kind==='artifact' ? await api<DocumentVersion>('/markdown-artifacts/'+id+'/version?revision='+pin.revision) : d;
      setDoc(base);setName(base.name);if(!edit)setText(d.content);
      setSelected(d.revision);setHistory(await api<DocumentVersion[]>('/markdown-artifacts/'+id+'/versions'));
      setMode(edit?'update':'view');
    } catch(e){setError(message(e));}
  }
  async function save() {
    setBusy(true);setError('');
    try {
      let saved:DocumentVersion|undefined;
      if(mode==='save') saved=await api<DocumentVersion>('/markdown-artifacts','POST',{name,content:text,origin,sensitivity:'normal'});
      else if(doc) saved=await api<DocumentVersion>('/markdown-artifacts/'+doc.id,'PUT',{name,content:text,expectedRevision:doc.revision,origin});
      if(saved && mode==='save') onSaved?.(saved.id);
      close();
    } catch(e) {
      setError(message(e));
      if(doc) try {const current=await api<DocumentVersion>('/markdown-artifacts/'+doc.id);
        if(current.revision!==doc.revision)setConflict(current);
      } catch {/* Keep the draft. */}
    } finally {setBusy(false);}
  }
  async function attach(d:DocumentVersion) {
    if(preferences.knowledge.length>=10 && !preferences.knowledge.some(s=>s.kind==='artifact' && s.artifactId===d.id)) {
      setError('Remove a context source before attaching another document.');return;
    }
    setBusy(true);setError('');
    try {
      await api('/chats/'+chatId+'/markdown/'+d.id,'PUT',{revision:d.revision});
      change({...preferences,knowledge:[...preferences.knowledge.filter(s=>s.kind!=='artifact'||s.artifactId!==d.id),
        {kind:'artifact',artifactId:d.id,revision:d.revision,allowPrivate:true}]});
      close();
    } catch(e){setError(message(e));} finally{setBusy(false);}
  }
  async function detach(id:string) {
    try {
      await api('/chats/'+chatId+'/markdown/'+id,'DELETE');
      change({...preferences,knowledge:preferences.knowledge.filter(s=>s.kind!=='artifact'||s.artifactId!==id)});
      close();
    } catch(e){setError(message(e));}
  }
  async function restore() {
    if(!doc)return;
    setBusy(true);setError('');
    try {await api('/markdown-artifacts/'+doc.id+'/restore','POST',{revision:selected,expectedRevision:doc.revision});await load(doc.id);}
    catch(e){
      await load(doc.id);
      setError(message(e));
    } finally{setBusy(false);}
  }
  const pinned=doc && preferences.knowledge.find(s=>s.kind==='artifact' && s.artifactId===doc.id);
  const version=history.find(v=>v.revision===selected);
  return <SurfaceDialog title={mode==='library'?'Markdown artifacts':mode==='save'?'Save as artifact':mode==='update'||mode==='proposal'?'Review artifact changes':'Markdown artifact'}
    onClose={close} fullScreen={mode==='view'||mode==='update'}>
    {error && <p role="alert">{error}</p>}
    {mode==='library' && <div className="artifact-body">
      <button onClick={()=>{setName('Untitled artifact');setText('');setMode('save');}}>New artifact</button>
      {!list.length && <p>No Markdown artifacts yet.</p>}
      <ul>{list.map(d=><li key={d.id}><button onClick={()=>void load(d.id)}>{d.name} · v{d.revision}</button>
        <button disabled={busy} onClick={()=>void attach(d)}>Attach version {d.revision}</button></li>)}</ul>
    </div>}
    {mode==='update' && !doc && <div className="artifact-body">
      <p>Choose the document to update.</p>
      <select aria-label="Existing artifact" value={choice} onChange={e=>setChoice(e.target.value)}>
        <option value="">Select document</option>{list.map(d=><option key={d.id} value={d.id}>{d.name} · v{d.revision}</option>)}
      </select><button disabled={!choice} onClick={()=>void load(choice,true)}>Review proposal</button>
    </div>}
    {(mode==='save'||mode==='update' && doc) && <div className="artifact-body">
      {mode==='save' && onSaved && <p>Saving creates a local Markdown file for this version.</p>}
      <label>Title <input aria-label="Artifact title" maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="artifact-columns"><label>Markdown <textarea aria-label="Artifact Markdown" maxLength={200000} value={text} onChange={e=>setText(e.target.value)}/></label>
        <section><h3>Preview</h3><Markdown text={text}/></section></div>
      {doc && <><h3>Changes from v{doc.revision}</h3><MarkdownDiff before={doc.content} after={text}/></>}
      {conflict && <section role="alert"><h3>Conflict with v{conflict.revision}</h3>
        <MarkdownDiff before={conflict.content} after={text}/>
        <button onClick={()=>{setDoc(conflict);setConflict(undefined);setError('');}}>Use latest as review base</button></section>}
      <footer><button onClick={close}>Discard</button>
        <button disabled={busy || !!conflict || !name.trim()} onClick={()=>void save()}>{mode==='save'?'Save artifact':'Apply changes'}</button></footer>
    </div>}
    {mode==='view' && doc && <div className="artifact-body">
      <h3>{doc.name} · current v{doc.revision}</h3>
      <div className="viewer-actions">{openWorkspace && <button onClick={()=>{openWorkspace(doc.id);close();}}>Open in document workspace</button>}<button onClick={()=>{setName(doc.name);setText(doc.content);setMode('update');}}>Edit document</button>
        <button onClick={()=>void attach(version ?? doc)}>Attach version {selected}</button>
        {pinned && <button onClick={()=>void detach(doc.id)}>Detach document</button>}</div>
      <label>Version <select aria-label="Document version" value={selected} onChange={e=>setSelected(Number(e.target.value))}>
        {history.map(v=><option key={v.revision} value={v.revision}>v{v.revision} · {v.updatedAt}</option>)}</select></label>
      <Markdown text={version?.content ?? doc.content}/>
      {version?.origin?.chatId && <button onClick={()=>{openSource(version.origin!.chatId!,version.origin?.runId,version.origin?.eventId);close();}}>Open source conversation</button>}
      {version?.origin?.runId && <button onClick={()=>void api<{id:string;status:string;workflowId:string;startedAt:string}>('/runs/'+version.origin!.runId)
        .then(setSourceRun).catch(e=>setError(message(e)))}>Inspect source run</button>}
      {sourceRun && <section><h3>Source run</h3><p>{sourceRun.id} · {sourceRun.status} · {sourceRun.startedAt}</p>
        <p>Workflow {sourceRun.workflowId}</p><button onClick={()=>setSourceRun(undefined)}>Close run details</button></section>}
      {selected!==doc.revision && <button disabled={busy} onClick={()=>void restore()}>Restore as new version</button>}
      <details><summary>Compare versions</summary>
        <select aria-label="Compare with version" value={choice||String(doc.revision)} onChange={e=>setChoice(e.target.value)}>
          {history.map(v=><option key={v.revision} value={v.revision}>v{v.revision}</option>)}</select>
        <MarkdownDiff before={history.find(v=>v.revision===Number(choice||doc.revision))?.content ?? ''} after={version?.content ?? ''}/>
      </details>
    </div>}
  </SurfaceDialog>;
}
