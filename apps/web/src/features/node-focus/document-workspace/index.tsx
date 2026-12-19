import {useEffect,useState} from 'react';
import type {ChatKnowledgeSource} from '@circuits/contracts';
import {api,message} from '../../../shared/api.ts';
import {Markdown} from '../../../shared/markdown/index.tsx';
import {MarkdownDiff} from '../../../shared/markdown-artifacts/index.tsx';
import type {DocumentVersion} from '../../../shared/markdown-artifacts/index.tsx';
import {SurfaceDialog} from '../../../shared/text-editor/index.tsx';
import {markdownSections,replaceSection} from './sections.ts';
import './workspace.css';

type Copy={id:string;path:string;baseRevision:number};
type Inspection=Copy & {currentRevision:number;content:string;hash:string;changed:boolean;conflict:boolean};
export type WorkspaceResponse={id:string;text:string};
export function DocumentWorkspace({id,chatId,runId,open,close,select,knowledge,change,responses,readOnly}:{
  id?:string;chatId:string;runId?:string;open:boolean;close:()=>void;select:(id?:string)=>void;
  knowledge:ChatKnowledgeSource[];change:(s:ChatKnowledgeSource[])=>void;responses:WorkspaceResponse[];readOnly:boolean
}) {
  const [list,setList]=useState<DocumentVersion[]>([]),[doc,setDoc]=useState<DocumentVersion>(),[history,setHistory]=useState<DocumentVersion[]>([]);
  const [name,setName]=useState(''),[text,setText]=useState(''),[mode,setMode]=useState<'read'|'edit'|'proposal'|'file'>('read');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[full,setFull]=useState(false);
  const [latest,setLatest]=useState<DocumentVersion>(),[selectedSection,setSelectedSection]=useState(''),[responseId,setResponseId]=useState('');
  const [copies,setCopies]=useState<Copy[]>([]),[file,setFile]=useState<Inspection>();
  const [reload,setReload]=useState(0),[restoreRevision,setRestoreRevision]=useState<number>(),[proposalSource,setProposalSource]=useState<string>();
  useEffect(()=>{
    if(!open || !id) return;
    let live=true;setDoc(undefined);setMode('read');setError('');setLatest(undefined);setFile(undefined);setFull(false);
    void Promise.all([api<DocumentVersion>('/markdown-artifacts/'+id),api<DocumentVersion[]>('/markdown-artifacts/'+id+'/versions'),
      api<Copy[]>('/markdown-artifacts/'+id+'/working-copies')]).then(([d,h,c])=>{
        if(live){setDoc(d);setName(d.name);setText(d.content);setHistory(h);setCopies(c);}
      }).catch(e=>{if(live)setError(message(e));});
    return ()=>{live=false;};
  },[id,open,reload]);
  useEffect(()=>{
    if(!open || id) return;
    let live=true;setError('');
    void api<DocumentVersion[]>('/markdown-artifacts').then(d=>{if(live)setList(d);}).catch(e=>{if(live)setError(message(e));});
    return ()=>{live=false;};
  },[open,id,reload]);
  const dirty=!!doc && (name!==doc.name || text!==doc.content) && mode!=='read';
  function discard() {return !dirty || window.confirm('Discard the unsaved document draft?');}
  function reset() {if(doc){setName(doc.name);setText(doc.content);}setMode('read');setLatest(undefined);setFile(undefined);setRestoreRevision(undefined);setProposalSource(undefined);setError('');}
  function refresh() {setReload(n=>n+1);}
  async function save() {
    if(!doc || busy) return;
    setBusy(true);setError('');
    try {
      if(restoreRevision && history.find(v=>v.revision===restoreRevision)?.content===text && name===doc.name)
        await api('/markdown-artifacts/'+doc.id+'/restore','POST',{revision:restoreRevision,expectedRevision:doc.revision});
      else await api('/markdown-artifacts/'+doc.id,'PUT',{name,content:text,expectedRevision:doc.revision,
        ...(mode==='proposal' && proposalSource?{origin:{chatId,runId,eventId:proposalSource}}:{})});
      setRestoreRevision(undefined);refresh();
    } catch(e) {
      setError(message(e));
      try {const current=await api<DocumentVersion>('/markdown-artifacts/'+doc.id);if(current.revision!==doc.revision)setLatest(current);} catch {/* Keep draft. */}
    } finally {setBusy(false);}
  }
  async function attach() {
    if(!doc) return;
    setBusy(true);setError('');
    try {
      const rest=knowledge.filter(s=>s.kind!=='artifact'||s.artifactId!==doc.id);
      if(rest.length>=10) throw new Error('Remove a context source before attaching another document.');
      await api('/chats/'+chatId+'/markdown/'+doc.id,'PUT',{revision:doc.revision});
      change([...rest,{kind:'artifact',artifactId:doc.id,revision:doc.revision,allowPrivate:true}]);
    } catch(e){setError(message(e));}finally{setBusy(false);}
  }
  async function checkout() {
    if(!doc) return;
    setBusy(true);setError('');
    try {
      const c=await api<Copy>('/markdown-artifacts/'+doc.id+'/working-copies','POST',{});
      setCopies(old=>[c,...old]);
      setFile(await api<Inspection>('/markdown-artifacts/'+doc.id+'/working-copies/'+c.id));setMode('file');
    } catch(e){setError(message(e));}finally{setBusy(false);}
  }
  async function inspect(copy:Copy) {
    if(!doc) return;
    setBusy(true);setError('');
    try {
      const [f,current,h]=await Promise.all([api<Inspection>('/markdown-artifacts/'+doc.id+'/working-copies/'+copy.id),
        api<DocumentVersion>('/markdown-artifacts/'+doc.id),api<DocumentVersion[]>('/markdown-artifacts/'+doc.id+'/versions')]);
      setDoc(current);setHistory(h);setFile(f);setMode('file');
    }
    catch(e){setError(message(e));}finally{setBusy(false);}
  }
  async function importFile() {
    if(!doc || !file) return;
    setBusy(true);setError('');
    try {
      await api('/markdown-artifacts/'+doc.id+'/working-copies/'+file.id+'/import','POST',
        {expectedRevision:file.currentRevision,hash:file.hash,reviewedConflict:file.conflict});refresh();
    } catch(e){setError(message(e));}finally{setBusy(false);}
  }
  const sections=markdownSections(doc?.content ?? '');
  function propose() {
    if(!doc) return;
    const section=sections[Number(selectedSection)],response=responses.find(r=>r.id===responseId);
    if(!section || !response) return;
    setName(doc.name);setText(replaceSection(doc.content,section,response.text));setMode('proposal');setRestoreRevision(undefined);setProposalSource(response.id);setLatest(undefined);setError('');
  }
  const pinned=doc && knowledge.find(s=>s.kind==='artifact' && s.artifactId===doc.id);
  const body=<div className="document-workspace-body">
    {error && <p role="alert">{error}</p>}
    {!id && <><h3>Choose a document</h3>{!list.length && <p>No documents yet. Save a chat response as an artifact.</p>}
      <ul>{list.map(d=><li key={d.id}><button onClick={()=>select(d.id)}>{d.name} · v{d.revision}</button></li>)}</ul></>}
    {id && !doc && !error && <p>Loading document…</p>}
    {doc && <>
      <div className="document-heading"><h3>{doc.name} · v{doc.revision}</h3><button onClick={()=>{if(discard()) {reset();select(undefined);}}}>Choose document</button></div>
      {mode==='read' && <>
        <div className="document-actions">
          <button disabled={readOnly} onClick={()=>{setMode('edit');setError('');}}>Edit document</button>
          <button disabled={busy} onClick={refresh}>Refresh document</button>
          <button disabled={readOnly || busy} onClick={()=>void attach()}>{pinned?.kind==='artifact' && pinned.revision===doc.revision?'Refresh pinned version':'Attach version '+doc.revision}</button>
        </div>
        <div className="document-preview"><Markdown text={doc.content}/></div>
        <details><summary>Version history</summary>{history.map(v=><div key={v.revision}>v{v.revision} · {v.updatedAt}{v.revision!==doc.revision &&
          <button disabled={readOnly || busy} onClick={()=>{setName(doc.name);setText(v.content);setRestoreRevision(v.revision);setProposalSource(undefined);setMode('proposal');}}>Review restoration of v{v.revision}</button>}</div>)}</details>
        <details><summary>Markdown files</summary>
          <p>Working copies are editable outside SMYS. Import changes explicitly.</p>
          <button disabled={busy || readOnly} onClick={()=>void checkout()}>Create working .md</button>
          {copies.map(c=><button key={c.id} disabled={busy} onClick={()=>void inspect(c)}>Inspect {c.path.split(/[\\/]/).at(-1)}</button>)}
        </details>
        <details><summary>Review a section from this chat</summary>
          <p>Select a completed model response containing the replacement section.</p>
          <label>Section <select aria-label="Document section" value={selectedSection} onChange={e=>setSelectedSection(e.target.value)}>
            <option value="">Choose section</option>{sections.map((s,i)=><option key={i} value={String(i)}>{'#'.repeat(s.level)} {s.title}</option>)}
          </select></label>
          <label>Response <select aria-label="Model response" value={responseId} onChange={e=>setResponseId(e.target.value)}>
            <option value="">Choose response</option>{responses.map(r=><option key={r.id} value={r.id}>{r.text.slice(0,90)}</option>)}
          </select></label>
          <button disabled={readOnly || selectedSection==='' || !responseId || !responses.some(r=>r.id===responseId)} onClick={propose}>Review section change</button>
        </details>
      </>}
      {(mode==='edit'||mode==='proposal') && <>
        <label>Title <input aria-label="Document title" value={name} maxLength={160} onChange={e=>setName(e.target.value)}/></label>
        <label>Markdown <textarea aria-label="Document Markdown" value={text} maxLength={200000} onChange={e=>setText(e.target.value)}/></label>
        {mode==='proposal' && <><h4>Changes from v{doc.revision}</h4><MarkdownDiff before={doc.content} after={text}/></>}
        {latest && <section role="alert"><h4>Conflict with v{latest.revision}</h4><MarkdownDiff before={latest.content} after={text}/>
          <button onClick={()=>{setDoc(latest);setLatest(undefined);setError('');}}>Use latest as review base</button></section>}
        <div className="document-actions"><button onClick={reset}>Discard</button>
          <button disabled={busy || !!latest || !name.trim()} onClick={()=>void save()}>{mode==='proposal'?'Apply changes':'Save new version'}</button></div>
      </>}
      {mode==='file' && file && <>
        <p>Working file · base v{file.baseRevision} · current v{file.currentRevision}</p>
        <code className="document-path">{file.path}</code>
        <button onClick={()=>void navigator.clipboard.writeText(file.path).catch(()=>setError('Could not copy the path.'))}>Copy file path</button>
        <p>Open this file in an external editor, save it, then refresh the preview.</p>
        <button disabled={busy} onClick={()=>void inspect(file)}>Refresh file</button>
        {file.conflict && <p role="alert">The document changed since checkout. Review the file against the current version before importing.</p>}
        {file.changed ? <><h4>File changes against current version</h4>
          <MarkdownDiff before={file.currentRevision===doc.revision?doc.content:history.find(v=>v.revision===file.currentRevision)?.content ?? ''} after={file.content}/></> : <p>No external changes to import.</p>}
        <div className="document-actions"><button onClick={()=>{setMode('read');setFile(undefined);}}>Back to document</button>
          <button disabled={busy || readOnly || !file.changed} onClick={()=>void importFile()}>{file.conflict?'Import reviewed file as new version':'Import file as new version'}</button></div>
      </>}
    </>}
  </div>;
  if(!open) return null;
  if(full) return <SurfaceDialog title="Document workspace" fullScreen onClose={()=>setFull(false)}>{body}</SurfaceDialog>;
  return <aside className="document-workspace" aria-label="Document workspace"><header>
    <strong>Document workspace</strong><div><button onClick={()=>setFull(true)}>Full screen</button><button onClick={()=>{if(discard()){reset();close();}}}>Collapse</button></div>
  </header>{body}</aside>;
}
