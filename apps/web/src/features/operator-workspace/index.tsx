import type {CircuitNode,HumanAction,Interaction,Manifest,Run,Workflow} from '@circuits/contracts';
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {MarkdownViewer} from '../../entities/markdown/index.tsx';
import {TextAreaField} from '../../shared/text-editor/index.tsx';
import {DocumentsEditor,MessagesEditor} from '../../shared/config-editors/index.tsx';

type Props={
  graph:Workflow; catalog:Manifest[]; run?:Run; pending?:Interaction; stale:boolean; historical:boolean;
  update:(id:string,config:Record<string,unknown>)=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  editor:()=>void;
};
export function OperatorWorkspace({graph,catalog,run,pending,stale,historical,update,respond,editor}:Props) {
  const entries=graph.nodes.flatMap(node=>{
    const manifest=catalog.find(m=>m.typeId===node.type && m.version===node.version);
    return (node.operator ?? []).flatMap(exposure=>{
      const control=manifest?.operator?.find(c=>c.id===exposure.controlId);
      return control ? [{node,manifest:manifest!,control,...exposure}] : [];
    });
  }).sort((a,b)=>a.order-b.order || a.node.id.localeCompare(b.node.id) || a.controlId.localeCompare(b.controlId));
  const attemptFor=(node:CircuitNode)=>run?.attempts.find(a=>a.nodeId===node.id && a.component?.type===node.type && a.component.version===node.version);
  function result({node,control,label}:typeof entries[number]) {
        if(control.kind!=='result') return null;
        const attempt=attemptFor(node);
        const value=attempt?.status==='succeeded' ? (control.direction==='output' ? attempt.outputs?.[control.port]?.value : attempt.inputs[control.port]?.[0]?.value) : undefined;
        const edge=control.direction==='input' ? graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort===control.port) : undefined;
        const upstream=edge && run?.attempts.find(a=>a.nodeId===edge.source);
        const previewAttempt=attempt?.partial!==undefined ? attempt : !stale ? upstream : undefined;
        const partial=previewAttempt && ['running','failed','cancelled','interrupted'].includes(previewAttempt.status) ? previewAttempt.partial : undefined;
        const partialStatus=previewAttempt?.status;
        const text=typeof value==='string' ? value : partial;
        const state=partial!==undefined && typeof value!=='string' ?
          (partialStatus==='running'?'Streaming · uncommitted':String(partialStatus)+' · uncommitted') :
          typeof value==='string' ? (historical?(stale?'Historical · stale · committed':'Historical · committed'):stale?'Stale · committed':'Committed artifact') :
          attempt?.status==='failed' || attempt?.status==='cancelled' || attempt?.status==='interrupted' ? attempt.status+' · no committed result' : 'No committed result';
        return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2>
          {text!==undefined ? <MarkdownViewer text={text} label={label} state={state}/> : <p className="result-state">{state}</p>}
      </section>;
  }
  const results=entries.filter(e=>e.control.kind==='result');
  return <main className="operator-workspace" aria-label="Operator workspace">
    <div className="operator-content">
      <header className="operator-heading"><div><span className="eyebrow">Operator workspace</span><h1>{graph.name}</h1></div>
        <button onClick={editor}>Return to Editor</button></header>
      <p className="operator-status" role="status">{run ? run.status.replaceAll('_',' ')+' · '+run.calls+' model call'+(run.calls===1?'':'s') : 'Ready to run'}</p>
      {entries.filter(e=>e.control.kind==='input').map(({node,manifest,control,label})=>{
        if(control.kind!=='input') return null;
        const field=manifest.fields.find(f=>f.key===control.field);
        const connected=field?.overriddenBy && graph.edges.some(e=>e.enabled && e.target===node.id && e.targetPort===field.overriddenBy);
        return <section className="operator-section" key={node.id+control.id}><h2>{label}</h2>
          {connected ? <p>Connected in the circuit editor.</p> : control.editor==='documents' ?
            <DocumentsEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
            control.editor==='messages' ? <MessagesEditor value={node.config[control.field]} onChange={value=>update(node.id,{[control.field]:value})}/> :
            <TextAreaField label={label} maxLength={field?.maxLength} value={String(node.config[control.field] ?? '')}
              onChange={value=>update(node.id,{[control.field]:value})} rows={5}/>}
        </section>;
      })}
      {pending && <section className="operator-section"><h2>Human interaction</h2>
        <HumanInteraction key={pending.id} interaction={pending} onAction={a=>respond(pending,a)}/></section>}
      {results.filter(e=>!e.collapsed).map(result)}
      {results.some(e=>e.collapsed) && <details className="operator-section"><summary>Additional results</summary>
        {results.filter(e=>e.collapsed).map(result)}</details>}
      {entries.filter(e=>e.control.kind==='status').map(({node,label})=><section className="operator-section" key={node.id+'status'}>
        <h2>{label}</h2><p>{attemptFor(node)?.status.replaceAll('_',' ') ?? 'Not executed'}</p>
      </section>)}
      {!entries.length && !pending && <p className="operator-empty">No controls are exposed. Select a component in the editor and configure its Operator controls.</p>}
    </div>
  </main>;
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
