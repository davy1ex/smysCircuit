import {useEffect,useRef} from 'react';
import type {Attempt,CircuitNode,HumanAction,Interaction,Manifest,OperatorControl,Run,Workflow} from '@circuits/contracts';
export type DockPreference={open:boolean;width:number;maximized:boolean;mode:'follow'|'selected'};
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {Markdown,MarkdownViewer} from '../../entities/markdown/index.tsx';
import {TextAreaField} from '../../shared/text-editor/index.tsx';
import {DocumentsEditor,MessagesEditor} from '../../shared/config-editors/index.tsx';

type Props={
  graph:Workflow; catalog:Manifest[]; run?:Run; pending?:Interaction; stale:boolean; historical:boolean;
  selected?:string; dock:DockPreference; change:(patch:Partial<DockPreference>)=>void;
  update:(id:string,config:Record<string,unknown>)=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  locate:(id:string)=>void; evidence:(id:string)=>void;
};
type Entry={node:CircuitNode;manifest:Manifest;control:OperatorControl;label:string;order:number;collapsed?:boolean};
const readable=(value:unknown)=>typeof value==='string'?value:JSON.stringify(value,null,2) ?? '';
export function OperatorDock({graph,catalog,run,pending,stale,historical,selected,dock,change,update,respond,locate,evidence}:Props) {
  const scroll=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(pending?.id && scroll.current) scroll.current.scrollTop=0;
  },[pending?.id]);
  const manifestFor=(n:CircuitNode)=>catalog.find(m=>m.typeId===n.type && m.version===n.version);
  const legacy=graph.nodes.every(n=>n.operator===undefined);
  const entries:Entry[]=graph.nodes.flatMap(node=>{
    const manifest=manifestFor(node);
    if(!manifest) return [];
    const exposures=node.operator ?? (legacy ? (manifest.operator ?? []).filter(c=>
      (c.kind==='input' || c.kind==='result') && c.defaultExposure).map((c,i)=>({controlId:c.id,label:node.label,order:i*10})) : []);
    return exposures.flatMap(e=>{
      const control=manifest.operator?.find(c=>c.id===e.controlId);
      return control ? [{node,manifest,control,label:e.label,order:e.order,collapsed:'collapsed' in e && typeof e.collapsed==='boolean'?e.collapsed:undefined}] : [];
    });
  }).sort((a,b)=>a.order-b.order || a.node.id.localeCompare(b.node.id));
  const attemptFor=(n:CircuitNode)=>run?.attempts.find(a=>a.nodeId===n.id && a.component?.type===n.type && a.component?.version===n.version);
  const failure=run?.attempts.find(a=>a.status==='failed');
  const current=run?.attempts.find(a=>a.status==='running' || a.status==='waiting_for_human')
    ?? failure ?? run?.attempts.filter(a=>a.status==='succeeded').sort((a,b)=>(b.endedAt ?? '').localeCompare(a.endedAt ?? ''))[0];
  const focus=dock.mode==='selected' ? graph.nodes.find(n=>n.id===selected) : graph.nodes.find(n=>n.id===current?.nodeId);
  const focusAttempt=focus && attemptFor(focus);
  const focusManifest=focus && manifestFor(focus);
  const selectedControls=focusManifest?.operator ?? [];
  function input({node,manifest,control,label}:Entry) {
    if(control.kind!=='input') return null;
    const field=manifest.fields.find(f=>f.key===control.field);
    const connected=field?.overriddenBy && graph.edges.some(e=>e.enabled && e.target===node.id && e.targetPort===field.overriddenBy);
    const editor=connected ? <p>Connected in the circuit editor.</p> : control.editor==='documents' ?
      <DocumentsEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
      control.editor==='messages' ? <MessagesEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
      <TextAreaField label={label} maxLength={field?.maxLength} value={String(node.config[control.field] ?? '')}
        onChange={value=>update(node.id,{[control.field]:value})} rows={5}/>;
    const sensitive=control.editor==='documents' || control.editor==='messages' || field?.overriddenBy==='system' || control.field==='text' && node.type==='core.prompt';
    return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2>
      {sensitive ? <details><summary>Show {field?.label ?? label}</summary>{editor}</details> : editor}</section>;
  }
  function result({node,control,label}:Entry) {
    if(control.kind!=='result') return null;
    const a=attemptFor(node);
    const edge=control.direction==='input' ? graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort===control.port) : undefined;
    const upstream=edge && run?.attempts.find(x=>x.nodeId===edge.source);
    const artifact=a?.status==='succeeded' ? (control.direction==='output'?a.outputs?.[control.port]:a.inputs[control.port]?.[0]) : undefined;
    const preview=a?.partial!==undefined ? a : !stale ? upstream : undefined;
    const partial=preview && ['running','failed','cancelled','interrupted'].includes(preview.status) ? preview.partial : undefined;
    const value=typeof artifact?.value==='string' && artifact.metadata?.sensitivity!=='private' ? artifact.value : partial;
    const state=partial!==undefined && !artifact ? (preview?.status==='running'?'Streaming · uncommitted':preview?.status+' · uncommitted') :
      artifact ? historical?(stale?'Historical · stale · committed':'Historical · committed'):stale?'Stale · committed':'Committed artifact' : 'No committed result';
    return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2>
      {value!==undefined ? <MarkdownViewer text={value} label={label} state={state}/> : <p className="result-state">{state}</p>}</section>;
  }
  function runtimeInputs(a:Attempt) {
    return Object.entries(a.inputs).map(([port,values])=><div key={port}>
      {['input','text'].includes(port) && values.every(v=>v.type==='text' && v.metadata?.sensitivity!=='private') ?
        <section className="operator-section"><h3>Input · {port}</h3>{values.map((v,i)=><div className="operator-readable" key={i}>{readable(v.value)}</div>)}</section> :
        <details><summary>Inspect {port} input</summary><pre>{readable(values.map(v=>v.value))}</pre></details>}
    </div>);
  }
  function runtime(a:Attempt,n:CircuitNode) {
    return <section className="operator-section runtime-section" aria-label="Runtime component">
      <div className="operator-row"><span className="eyebrow">{dock.mode==='follow'?'Runtime component':'Selected component'}</span>
        <button onClick={()=>locate(n.id)}>Locate on canvas</button></div>
      <h2>{n.label}</h2><p className="result-state">{a.status.replaceAll('_',' ')}</p>
      {runtimeInputs(a)}
      {a.partial!==undefined && <MarkdownViewer text={a.partial} label={n.label} state={a.status==='running'?'Streaming · uncommitted':a.status+' · uncommitted'}/>}
      {a.status==='succeeded' && Object.entries(a.outputs ?? {}).filter(([,v])=>v.type==='text' && v.metadata?.sensitivity!=='private').map(([port,v])=>
        <div key={port}><h3>Result · {port}</h3><MarkdownViewer text={readable(v.value)} label={n.label} state={stale?'Stale · committed':'Committed artifact'}/></div>)}
      {a.status==='failed' && <p className="status-error">{a.error ?? 'Component failed'}</p>}
      <button onClick={()=>evidence(n.id)}>Inspect execution evidence</button>
    </section>;
  }
  const results=entries.filter(e=>e.control.kind==='result');
  const final=run?.status==='succeeded' ? graph.nodes.filter(n=>!graph.edges.some(e=>e.enabled && e.source===n.id))
    .flatMap(n=>{
      const a=attemptFor(n);
      const manifest=manifestFor(n);
      const visibleResults=(manifest?.operator ?? []).filter(c=>c.kind==='result' &&
        (c.defaultExposure || c.direction==='input' || entries.some(e=>e.node.id===n.id && e.control.id===c.id)));
      const values: [string,import('@circuits/contracts').ArtifactValue[]][] = [];
      for(const c of visibleResults) if(c.kind==='result') {
        const value=c.direction==='output' ? a?.outputs?.[c.port] : undefined;
        if(value) values.push([c.port,[value]]);
        else if(c.direction==='input' && a?.inputs[c.port]) values.push([c.port,a.inputs[c.port]!]);
      }
      return a?.status==='succeeded' ? values.flatMap(([port,vs])=>vs.filter(v=>v.type==='text' && v.metadata?.sensitivity!=='private').map(v=>({n,port,value:readable(v.value)}))) : [];
    }) : [];
  return <aside className={'operator-dock'+(dock.maximized?' operator-maximized':'')} aria-label="Operator dock">
    <header className="operator-heading"><div><span className="eyebrow">Operator dock</span><strong>{graph.name}</strong></div>
      <div className="operator-row"><button onClick={()=>change({maximized:!dock.maximized})}>{dock.maximized?'Restore':'Maximize'}</button>
        <button aria-label="Close operator dock" onClick={()=>change({open:false,maximized:false})}>×</button></div></header>
    <div className="operator-modes" role="group" aria-label="Operator dock mode">
      <button aria-pressed={dock.mode==='follow'} onClick={()=>change({mode:'follow'})}>Follow Run</button>
      <button aria-pressed={dock.mode==='selected'} onClick={()=>change({mode:'selected'})}>Selected Node</button>
    </div>
    {pending && <button className="operator-pending-bar" onClick={()=>{if(scroll.current) scroll.current.scrollTop=0;}}>Action required · Show pending action</button>}
    <div className="operator-scroll" ref={scroll}><div className="operator-content">
      <p className="operator-status" role="status">{run ? run.status.replaceAll('_',' ')+' · '+run.calls+' model calls' : 'Ready to run'}</p>
      {pending && <section className="operator-pending"><h2>Action required</h2>
        <div className="operator-row"><span>{graph.nodes.find(n=>n.id===pending.nodeId)?.label ?? 'Saved execution snapshot'}</span>
          <button onClick={()=>{change({mode:'selected'});locate(pending.nodeId);}}>Go to waiting node</button></div>
        <HumanInteraction renderOriginal={text=><Markdown text={text}/>} key={pending.id} interaction={pending} onAction={a=>respond(pending,a)}/></section>}
      {failure && <section className="operator-failure" role="alert"><h2>Execution failed</h2>
        <strong>{graph.nodes.find(n=>n.id===failure.nodeId)?.label ?? failure.nodeId}</strong>
        <p>{failure.error ?? run?.error ?? 'Component failed'}</p>
        {failure.diagnostic?.timeoutMs!==undefined && <p>Limit {failure.diagnostic.timeoutMs/1000}s · {failure.diagnostic.phase?.replaceAll('-',' ') ?? failure.diagnostic.stage}{failure.diagnostic.elapsedMs!==undefined ? ' · elapsed '+(failure.diagnostic.elapsedMs/1000).toFixed(1)+'s' : ''}</p>}
        {failure.diagnostic && <details><summary>Sanitized error details</summary><pre>{readable(failure.diagnostic)}</pre></details>}
        <div className="operator-row"><button onClick={()=>locate(failure.nodeId)}>Locate failed node</button>
          <button onClick={()=>evidence(failure.nodeId)}>Provider evidence</button></div>
        {failure.partial!==undefined && <MarkdownViewer text={failure.partial} label="Failed output" state="Failed · uncommitted"/>}
        {run?.attempts.some(a=>a.status==='skipped') && <p>Downstream nodes were skipped.</p>}</section>}
      {dock.mode==='follow' && entries.filter(e=>e.control.kind==='input').map(input)}
      {focus && focusAttempt && (dock.mode==='selected' || !['succeeded','waiting_for_human'].includes(focusAttempt.status)) && runtime(focusAttempt,focus)}
      {dock.mode==='selected' && (focus && focusManifest ? selectedControls.filter(c=>c.kind==='input' || c.kind==='result').map((control,i)=>{
        const field=control.kind==='input' ? focusManifest.fields.find(f=>f.key===control.field) : undefined;
        const entry={node:focus,manifest:focusManifest,control,label:field?.label ?? control.id,order:i};
        return control.kind==='input'?input(entry):!focusAttempt?result(entry):null;
      }) : <p>Select a component on the canvas.</p>)}
      {dock.mode==='follow' && run?.status==='succeeded' && final.length>0 ? final.map(({n,port,value})=>
        <section className="operator-section" key={n.id+port}><h2>{n.label}</h2><MarkdownViewer text={value} label={n.label} state={historical?(stale?'Historical · stale · committed':'Historical · committed'):stale?'Stale · committed':'Committed artifact'}/></section>) :
        dock.mode==='follow' && results.filter(e=>!e.collapsed && !(focus && e.node.id===focus.id && focusAttempt?.status==='running')).map(result)}
      {dock.mode==='follow' && results.some(e=>e.collapsed) && <details className="operator-section"><summary>Additional results</summary>{results.filter(e=>e.collapsed).map(result)}</details>}
      {dock.mode==='follow' && !entries.length && !run && <p>Select a node to inspect its data.</p>}
    </div></div>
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
