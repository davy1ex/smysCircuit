import {ConversationView} from '../../entities/conversation/index.tsx';
import {useEffect,useId,useState} from 'react';
import type {ArtifactValue,Attempt,CircuitNode,HumanAction,Interaction,Manifest,Provider,Run,Workflow} from '@circuits/contracts';
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {Markdown,MarkdownViewer} from '../../entities/markdown/index.tsx';
import {TextAreaField} from '../../shared/text-editor/index.tsx';
import {GenerationEditor} from '../../shared/config-editors/generation.tsx';
import {TypedField} from '../../shared/config-editors/typed.tsx';
import {DocumentsEditor,MessagesEditor} from '../../shared/config-editors/index.tsx';

export type DockPreference={open:boolean;width:number;maximized:boolean;mode:'operate'|'results'|'node';followRun?:boolean;resultNodeId?:string};
type Props={
  guide?:React.ReactNode;
  openFocus:(id:string)=>void;
  readOnly?:boolean; graph:Workflow; catalog:Manifest[]; run?:Run; runs:Run[]; pending?:Interaction; stale:boolean; historical:boolean;
  selected?:string; dock:DockPreference; change:(patch:Partial<DockPreference>)=>void;
  update:(id:string,config:Record<string,unknown>)=>void;
  providers:Provider[];bindings:Record<string,string>;selectProvider:(id:string,field:string,providerId:string)=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  locate:(id:string)=>void; evidence:(id:string)=>void;selectRun:(id:string)=>void;
  start:()=>void;stop:()=>void;canRun:boolean;canStop:boolean;probing:boolean;
};
const readable=(v:unknown)=>typeof v==='string'?v:JSON.stringify(v,null,2) ?? '';
const statusLabel=(a:Attempt)=>a.pinnedFrom?'Reused':a.status==='succeeded'?'Completed':
  a.status==='running' && a.partial!==undefined?'Streaming':a.status.replaceAll('_',' ');
const labelFor=(a:Attempt,g:Workflow)=>a.label ?? g.nodes.find(n=>n.id===a.nodeId)?.label ?? a.nodeId;
const resultState=(historical:boolean,stale:boolean)=>historical || stale
  ? [historical?'Historical':'',stale?'stale':'','committed'].filter(Boolean).join(' · ') : 'Committed artifact';
function Values({values,state,label}:{values:Record<string,ArtifactValue[]>;state:string;label:string}) {
  const entries=Object.entries(values);
  if(!entries.length) return <p className="result-state">No recorded values.</p>;
  return <div className="dock-values">{entries.map(([port,items])=><div key={port} className="dock-value">
    <h3>{port}</h3>{items.map((v,i)=>v.metadata?.sensitivity==='private' ?
      <details key={i}><summary>Private {v.type} · reveal</summary><pre>{readable(v.value)}</pre></details> :
      v.type==='text' && typeof v.value==='string' ? <MarkdownViewer key={i} text={v.value} label={label+' '+port} state={state}/> :
      <details key={i}><summary>{v.type} value · {state}</summary><pre>{readable(v.value)}</pre></details>)}</div>)}
  </div>;
}
function Output({attempt,state,label}:{attempt?:Attempt;state:string;label:string}) {
  if(!attempt) return <p className="result-state">No execution recorded for this component.</p>;
  const committed:[string,ArtifactValue[]][]=Object.entries(attempt.outputs ?? {}).map(([k,v])=>[k,[v]]);
  // Sinks display their recorded inputs, including Markdown Viewer.
  const values=committed.length ? Object.fromEntries(committed) :
    attempt.status==='succeeded' ? attempt.inputs : {};
  return <>
    {attempt.partial!==undefined && <MarkdownViewer text={attempt.partial} label={label} state={attempt.status==='running'?'Streaming · uncommitted':attempt.status+' · uncommitted'}/>}
    {Object.keys(values).length>0 && <Values values={values} state={state} label={label}/>}
    {!Object.keys(values).length && attempt.partial===undefined && <p className="result-state">No committed output · {statusLabel(attempt)}</p>}
    {attempt.error && <p className="status-error">{attempt.error}</p>}
    {attempt.diagnostic && <details><summary>Failure diagnostics</summary><pre>{readable(attempt.diagnostic)}</pre></details>}
    {attempt.requestRuntime && <details><summary>Effective request limits</summary><pre>{readable(attempt.requestRuntime)}</pre></details>}
  </>;
}

export function OperatorDock({guide,openFocus,readOnly,graph,catalog,run,runs,pending,stale,historical,selected,dock,change,update,respond,locate,evidence,
  selectRun,start,stop,canRun,canStop,probing,providers,bindings,selectProvider}:Props) {
  const tabPrefix=useId();
  const [filter,setFilter]=useState<'all'|'inference'>('all');
  const manifestFor=(n:CircuitNode)=>catalog.find(m=>m.typeId===n.type && m.version===n.version);
  const legacy=graph.nodes.every(n=>n.operator===undefined);
  const entries=graph.nodes.flatMap(node=>{
    const manifest=manifestFor(node);if(!manifest) return [];
    const exposures=node.operator ?? (legacy ? (manifest.operator ?? []).filter(c=>
      (c.kind==='input' || c.kind==='result' || c.kind==='conversation') && c.defaultExposure).map((c,i)=>({controlId:c.id,label:node.label,order:i*10})) : []);
    return exposures.flatMap(e=>{
      const control=manifest.operator?.find(c=>c.id===e.controlId);
      return control ? [{node,manifest,control,label:e.label,order:e.order,collapsed:'collapsed' in e && e.collapsed===true}] : [];
    });
  }).sort((a,b)=>a.order-b.order || a.node.id.localeCompare(b.node.id));
  const attempts=run?.attempts ?? [];
  const isInference=(a:Attempt)=>catalog.some(m=>m.typeId===a.component?.type && m.version===a.component?.version && m.capabilities.includes('llm'));
  const candidates=[...new Map(attempts.filter(a=>filter==='all' || isInference(a)).map(a=>[a.nodeId,a])).values()];
  const active=candidates.find(a=>a.status==='running' || a.status==='waiting_for_human');
  const failure=attempts.find(a=>a.status==='failed');
  const latest=[...candidates].filter(a=>a.status==='succeeded' || a.pinnedFrom).sort((a,b)=>(b.endedAt ?? '').localeCompare(a.endedAt ?? ''))[0];
  const fallback=active ?? candidates.find(a=>a.status==='failed') ?? latest ?? candidates[0];
  const chosen=dock.followRun ? fallback : candidates.find(a=>a.nodeId===dock.resultNodeId) ?? fallback;
  useEffect(()=>{
    if(run && chosen && !dock.followRun && !attempts.some(a=>a.nodeId===dock.resultNodeId))
      change({resultNodeId:chosen.nodeId});
  },[run?.id,chosen?.nodeId,dock.resultNodeId,dock.followRun,change,attempts]);
  const focus=graph.nodes.find(n=>n.id===selected);
  const focusManifest=focus && manifestFor(focus);
  const focusAttempt=focus && attempts.filter(a=>a.nodeId===focus.id && a.component?.type===focus.type && a.component?.version===focus.version).at(-1);
  const state=resultState(historical,stale);
  function input(entry:typeof entries[number]) {
    const {node,manifest,control,label}=entry;
    if(control.kind!=='input') return null;
    const field=manifest.fields.find(f=>f.key===control.field);
    const connected=field?.overriddenBy && graph.edges.some(e=>e.enabled && e.target===node.id && e.targetPort===field.overriddenBy);
    const editor=connected ? <p>Connected in the circuit editor.</p> : control.editor==='documents' ?
      <DocumentsEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
      (control.editor==='sampling' || control.editor==='inference') ? <GenerationEditor kind={control.editor} value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
      (control.editor==='number' || control.editor==='boolean') && field ? <TypedField node={node} field={field} value={node.config[control.field]} change={value=>update(node.id,{[control.field]:value})}/> :
      control.editor==='messages' ? <MessagesEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
      <TextAreaField label={label} maxLength={field?.maxLength} value={String(node.config[control.field] ?? '')}
        onChange={value=>update(node.id,{[control.field]:value})} rows={5}/>;
    const sensitive=control.editor==='documents' || control.editor==='messages' || field?.overriddenBy==='system' || node.type==='core.prompt';
    return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2>
      {readOnly ? <p>{sensitive ? "Editing available in Editor Mode" : String(node.config[control.field] ?? "")}</p> : sensitive ? <details><summary>Show {field?.label ?? label}</summary>{editor}</details> : editor}</section>;
  }
  const finals=entries.filter(e=>(e.control.kind==='result' || e.control.kind==='conversation') && !graph.edges.some(edge=>edge.enabled && edge.source===e.node.id));
  function finalResult(entry:typeof entries[number]) {
    const {node,control,label}=entry;
    if(control.kind==='conversation') return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2><ConversationView graph={graph} run={run} viewer={node.id} locate={locate}/><button onClick={()=>openFocus(node.id)}>Expand conversation</button></section>;
    if(control.kind!=='result') return null;
    const a=attempts.find(x=>x.nodeId===node.id && x.component?.type===node.type && x.component?.version===node.version);
    const v=a?.status==='succeeded' ? (control.direction==='output'?a.outputs?.[control.port]:a.inputs[control.port]?.[0]) : undefined;
    const body=v?.type==='text' && typeof v.value==='string' ?
      v.metadata?.sensitivity==='private' ? <details><summary>Private result · reveal</summary><MarkdownViewer text={v.value} label={label} state={state}/></details> :
      <MarkdownViewer text={v.value} label={label} state={state}/> : <p className="result-state">No committed result</p>;
    return <section className="operator-section" key={node.id+control.id}>
      {entry.collapsed ? <details><summary>{label}</summary>{body}</details> : <><h2>{label}</h2>{body}</>}</section>;
  }
  function configField(n:CircuitNode,m:Manifest,f:Manifest['fields'][number]) {
    if(f.overriddenBy && graph.edges.some(e=>e.enabled && e.target===n.id && e.targetPort===f.overriddenBy))
      return <p key={f.key} className="result-state">{f.label} · connected on canvas</p>;
    if(f.kind==='sampling' || f.kind==='inference') return <GenerationEditor key={f.key} kind={f.kind} value={n.config[f.key]} onChange={v=>update(n.id,{[f.key]:v})}/>;
    if(f.kind==='number' || f.kind==='boolean') return <TypedField key={f.key} node={n} field={f} value={n.config[f.key]} change={v=>update(n.id,{[f.key]:v})}/>;
    if(f.kind==='provider') return <label key={f.key}>{f.label}
      <select aria-label={f.label} value={bindings[String(n.config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(n.id,f.key,e.target.value)}>
        <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}</select></label>;
    if(f.kind==='documents') return <DocumentsEditor key={f.key} value={n.config[f.key]} onChange={v=>update(n.id,{[f.key]:v})}/>;
    if(f.kind==='json') return <MessagesEditor key={f.key} value={n.config[f.key]} onChange={v=>update(n.id,{[f.key]:v})}/>;
    if(f.kind==='mode' || f.kind==='sensitivity') return <label key={f.key}>{f.label}
      <select value={String(n.config[f.key] ?? '')} onChange={e=>update(n.id,{[f.key]:e.target.value})}>
        {(f.options ?? ['normal','private']).map(v=><option key={v}>{v}</option>)}</select></label>;
    const connected=f.overriddenBy && graph.edges.some(e=>e.enabled && e.target===n.id && e.targetPort===f.overriddenBy);
    return <div key={f.key}>{connected ? <p>{f.label} · connected</p> :
      <TextAreaField label={f.label} maxLength={f.maxLength} value={String(n.config[f.key] ?? '')} onChange={v=>update(n.id,{[f.key]:v})}/>}</div>;
  }
  return <aside className="operator-dock" aria-label="Operator dock">
    <header className="operator-heading"><div><span className="eyebrow">Operator dock</span><strong>{graph.name}</strong></div>
      <div className="operator-row"><button onClick={()=>change({maximized:!dock.maximized})}>{dock.maximized?'Restore':'Maximize'}</button>
        <button aria-label="Close operator dock" onClick={()=>change({open:false,maximized:false})}>×</button></div></header>
    <div className="operator-modes" role="tablist" aria-label="Operator dock tabs" onKeyDown={e=>{
      const modes=['operate','results','node'] as const;
      const i=modes.indexOf(dock.mode);
      const next=e.key==='ArrowRight' ? (i+1)%3 : e.key==='ArrowLeft' ? (i+2)%3 : e.key==='Home' ? 0 : e.key==='End' ? 2 : -1;
      if(next<0) return;
      e.preventDefault();const mode=modes[next]!;change({mode});
      document.getElementById(tabPrefix+'-tab-'+mode)?.focus();
    }}>
      {(['operate','results','node'] as const).map(mode=><button key={mode} role="tab" id={tabPrefix+'-tab-'+mode}
        tabIndex={dock.mode===mode?0:-1} aria-controls={tabPrefix+'-panel-'+mode} aria-selected={dock.mode===mode} onClick={()=>change({mode})}>
        {mode[0]!.toUpperCase()+mode.slice(1)}</button>)}
    </div>
    {pending && <section key={pending.id} className="operator-pending"><h2>Action required</h2>
      <div className="operator-row"><span>{graph.nodes.find(n=>n.id===pending.nodeId)?.label ?? 'Saved execution snapshot'}</span>
        {graph.nodes.filter(n=>manifestFor(n)?.renderer==='conversation').map(n=><button key={n.id} onClick={()=>openFocus(n.id)}>Open conversation</button>)}
        <button onClick={()=>{change({mode:'node'});locate(pending.nodeId);}}>Go to waiting node</button></div>
      <HumanInteraction history={attempts.filter(a=>a.nodeId===pending.nodeId && a.interaction?.id!==pending.id && !!a.interaction?.action)
        .flatMap(a=>a.interaction?[a.interaction]:[])} renderOriginal={text=><Markdown text={text}/>} key={pending.id} interaction={pending} onAction={a=>respond(pending,a)}/></section>}
    <div className="operator-scroll" role="tabpanel" id={tabPrefix+'-panel-'+dock.mode} aria-labelledby={tabPrefix+'-tab-'+dock.mode} key={dock.mode}>
      <div className="operator-content">
      {dock.mode==='operate' && <>
        <div className="operator-row"><p className="operator-status" role="status">{run ? run.status.replaceAll('_',' ')+' · '+run.calls+' model calls' : 'Not run yet'}</p>
          <div className="operator-row"><button className="primary" disabled={!canRun} onClick={start}>Run workflow</button>
            <button disabled={!canStop} onClick={stop}>Stop</button></div></div>
        {probing && <p className="result-state">Provider probe in progress.</p>}
        {active && <div className="operator-row"><span>{labelFor(active,graph)} · {statusLabel(active)}</span>
          <button onClick={()=>locate(active.nodeId)}>Locate active component</button></div>}
        {guide}
        {failure && <section className="operator-failure" role="alert">
          <h2>Execution failed</h2><strong>{labelFor(failure,graph)}</strong><p>{failure.error ?? run?.error ?? 'Component failed'}</p>
          <button onClick={()=>locate(failure.nodeId)}>Locate failure on canvas</button>
          {failure.diagnostic && <details><summary>Failure diagnostics</summary><pre>{readable(failure.diagnostic)}</pre></details>}
          {failure.partial!==undefined && <MarkdownViewer text={failure.partial} label="Failed output" state="Failed · uncommitted"/>}
          <button onClick={()=>evidence(failure.nodeId)}>Provider evidence</button>
          {attempts.some(a=>a.status==='skipped') && <p>Downstream nodes were skipped.</p>}
        </section>}
        {entries.filter(e=>e.control.kind==='input').map(input)}
        {finals.map(finalResult)}
        {!entries.length && <p>No operator controls exposed. Configure them in Inspector Settings.</p>}
      </>}
      {dock.mode==='results' && <>
        <label className="dock-label">Execution
          <select aria-label="Dock run history" value={run?.id ?? ''} onChange={e=>selectRun(e.target.value)}>
            <option value="" disabled>No execution selected</option>
            {runs.map((r,i)=><option key={r.id} value={r.id}>{i===0?'Latest · ':''}{new Date(r.startedAt).toLocaleString()} · {r.status.replaceAll('_',' ')}</option>)}
          </select></label>
        {run && <>
          <div className="operator-row"><span className="operator-status">{historical?'Historical · ':''}{run.status.replaceAll('_',' ')} · {new Set(attempts.map(a=>a.nodeId)).size} components</span>
            <label className="dock-follow"><input type="checkbox" checked={!!dock.followRun} onChange={e=>change({followRun:e.target.checked,resultNodeId:chosen?.nodeId})}/> Follow Run</label></div>
          <label className="dock-label">Components
            <select aria-label="Component filter" value={filter} onChange={e=>{
              const next=e.target.value as 'all'|'inference';setFilter(next);
              if(next==='inference' && chosen && !isInference(chosen)) change({followRun:false,resultNodeId:attempts.find(isInference)?.nodeId});
            }}><option value="all">All components</option><option value="inference">Model inference</option></select></label>
          <div className="dock-result-list" aria-label="Execution components">
            {candidates.map(a=><button key={a.nodeId} aria-pressed={chosen?.nodeId===a.nodeId}
              onClick={()=>change({resultNodeId:a.nodeId,followRun:false})}>
              <span>{labelFor(a,graph)}{a.iteration?' · Attempt '+a.iteration:''}</span><small className={'attempt-status '+a.status}>{statusLabel(a)}</small></button>)}
          </div>
          {chosen && <section className="operator-section" aria-label="Selected result">
            <h2>{labelFor(chosen,graph)}</h2><Output attempt={chosen} state={state} label={labelFor(chosen,graph)}/>
            <button onClick={()=>locate(chosen.nodeId)}>Locate on canvas</button>
            <button onClick={()=>openFocus(chosen.nodeId)}>Open Node Focus</button>
            <button onClick={()=>evidence(chosen.nodeId)}>Inspect execution evidence</button></section>}
        </>}
        {!run && <p>Run the workflow to browse component results.</p>}
      </>}
      {dock.mode==='node' && (focus && focusManifest ? <>
        <div className="operator-row"><h2>{focus.label}</h2><button onClick={()=>openFocus(focus.id)}>Open Node Focus</button><button onClick={()=>locate(focus.id)}>Locate on canvas</button></div>
        <section className="operator-section"><h2>Output</h2><Output attempt={focusAttempt} state={state} label={focus.label}/></section>
        <section className="operator-section"><h2>Configuration · current workflow</h2>
          {readOnly ? <p>Configuration is read-only in Monitor Mode.</p> : focusManifest.fields.map(f=>configField(focus,focusManifest,f))}
          {!focusManifest.fields.length && <p>No editable fields.</p>}</section>
        <section className="operator-section"><h2>Recorded inputs</h2>
          {focusAttempt ? <Values values={focusAttempt.inputs} state={state} label={focus.label+' input'}/> : <p>No recorded inputs.</p>}</section>
        {focusAttempt?.diagnostic && <details><summary>Failure diagnostics</summary><pre>{readable(focusAttempt.diagnostic)}</pre></details>}
        {focusAttempt?.request && <details><summary>Actual provider request</summary><pre>{readable(focusAttempt.request)}</pre></details>}
        {focusAttempt && <button onClick={()=>evidence(focus.id)}>Inspect execution evidence</button>}
      </> : <p>Select a component on the canvas to inspect its configuration and output.</p>)}
      </div>
    </div>
  </aside>;
}

export function ExposureEditor({node,manifest,onChange}:{node:CircuitNode;manifest?:Manifest;onChange:(node:CircuitNode)=>void}) {
  const controls=manifest?.operator ?? [];
  function change(id:string,patch:{label?:string;order?:number;collapsed?:boolean}|null) {
    const entries=node.operator ?? [];
    const current=entries.find(e=>e.controlId===id);
    const next=patch===null ? entries.filter(e=>e.controlId!==id) : current
      ? entries.map(e=>e.controlId===id ? {...e,...patch} : e)
      : [...entries,{controlId:id,label:node.label,order:entries.length*10,...patch}];
    onChange({...node,operator:next});
  }
  if(!controls.length) return <p>No operator controls declared.</p>;
  return <div className="exposure-editor">{controls.map(c=>{
    const entry=node.operator?.find(e=>e.controlId===c.id);
    return <div key={c.id}>{c.kind==='human' ? <p>Human interaction · always available when waiting</p> :
      <label><input type="checkbox" checked={!!entry}
      onChange={e=>change(c.id,e.target.checked?{}:null)}/> {c.id} · {c.kind}</label>}
      {entry && <><label>Display label<input aria-label={c.id+' display label'} value={entry.label} maxLength={200}
        onChange={e=>{if(e.target.value) change(c.id,{label:e.target.value});}}/></label>
        <label>Order<input aria-label={c.id+' order'} type="number" min={0} max={9999} value={entry.order}
          onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n) && n>=0 && n<=9999) change(c.id,{order:n});}}/></label>
        {c.kind==='result' && <label><input type="checkbox" checked={!!entry.collapsed}
          onChange={e=>change(c.id,{collapsed:e.target.checked})}/> Initially collapsed</label>}</>}
    </div>;
  })}</div>;
}
