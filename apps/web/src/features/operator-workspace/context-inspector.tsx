import {useState} from 'react';
import type {Attempt,CircuitNode,GroupFrame,Manifest,Provider,Run,Workflow} from '@circuits/contracts';
import type {FocusTarget} from '../../shared/focus-target.ts';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {PresentedFields,ProviderLimits} from '../../shared/config-editors/presentation.tsx';
import {ExposureEditor} from './exposure-editor.tsx';
import {MarkdownViewer} from '../../entities/markdown/index.tsx';

export type InspectorTab='Settings'|'Inputs'|'Execution'|'Outputs'|'Raw'|'Circuit';
const json=(v:unknown)=>JSON.stringify(v,null,2) ?? 'No recorded data.';
export function ContextInspector({graph,catalog,ids,groups,run,stale,historical,providers,bindings,readOnly,
  update,selectProvider,expose,openFocus,locate,focusGroup,editGroup,operate,tab,setTab,circuit}:{
  graph:Workflow;catalog:Manifest[];ids:string[];groups:string[];run?:Run;stale:boolean;historical:boolean;
  providers:Provider[];bindings:Record<string,string>;readOnly:boolean;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void;
  expose:(node:CircuitNode)=>void;openFocus:(id:string,target?:FocusTarget)=>void;locate:(id:string)=>void;
  focusGroup:(id:string)=>void;editGroup:()=>void;operate:()=>void;tab:InspectorTab;setTab:(t:InspectorTab)=>void;circuit:React.ReactNode;
}) {
  const [reveal,setReveal]=useState(false);
  const nodes=graph.nodes.filter(n=>ids.includes(n.id));
  const frame:GroupFrame|undefined=graph.groups?.find(g=>groups.includes(g.id));
  const node=nodes.length===1 && !groups.length ? nodes[0] : undefined;
  const manifest=node && catalog.find(m=>m.typeId===node.type && m.version===node.version);
  const attempts=run?.attempts.filter(a=>a.nodeId===node?.id && a.component?.type===node?.type && a.component?.version===node?.version) ?? [];
  const attempt=attempts.at(-1);
  const status=(a?:Attempt)=>a?.status.replaceAll('_',' ') ?? 'Not run';
  const privateData=!!attempt && (Object.values(attempt.inputs).flat().some(v=>v.metadata?.sensitivity==='private') ||
    Object.values(attempt.outputs ?? {}).some(v=>v.metadata?.sensitivity==='private'));
  if(nodes.length+groups.length>1) return <div className="inspector-content context-inspector">
    <ul>{nodes.map(n=><li key={n.id}>{n.label}</li>)}{(graph.groups ?? []).filter(g=>groups.includes(g.id)).map(g=><li key={g.id}>{g.title}</li>)}</ul>
    <p>Use canvas group actions to organize the selection.</p>
    <button onClick={editGroup}>Create group</button>
  </div>;
  if(frame && !node) {
    const members=new Set(frame.members);
    const recorded=run?.attempts.filter(a=>members.has(a.nodeId)) ?? [];
    return <div className="inspector-content context-inspector"><p>{frame.description || 'Group frame'}</p>
      <p>{frame.members.length} components · {recorded.filter(a=>a.status==='succeeded').length} completed · {recorded.filter(a=>a.status==='failed').length} failed</p>
      <button onClick={()=>focusGroup(frame.id)}>Focus group</button> <button onClick={editGroup}>Edit group</button>
    </div>;
  }
  if(!node || !manifest) {
    const models=graph.nodes.flatMap(n=>{
      const m=catalog.find(c=>c.typeId===n.type && c.version===n.version);
      return (m?.fields ?? []).filter(f=>f.kind==='provider' &&
        !graph.edges.some(e=>e.enabled && e.target===n.id && e.targetPort===f.overriddenBy) &&
        !providers.some(p=>p.id===bindings[String(n.config[f.key] ?? '')] && p.trusted)).map(()=>n.label);
    });
    const legacy=graph.nodes.every(n=>n.operator===undefined);
    const inputs=graph.nodes.flatMap(n=>{
      const m=catalog.find(c=>c.typeId===n.type && c.version===n.version);
      const controls=n.operator?.map(e=>({id:e.controlId,label:e.label})) ??
        (legacy ? (m?.operator ?? []).filter(c=>c.kind==='input' && c.defaultExposure).map(c=>({id:c.id,label:n.label})) : []);
      return controls.filter(e=>m?.operator?.some(c=>c.id===e.id && c.kind==='input')).map(e=>e.label);
    });
    return <div className="inspector-content context-inspector">
      <p>{graph.description?.summary || 'Workflow overview'}</p>
      <p>{run ? run.status.replaceAll('_',' ') : 'Not run yet'} · {graph.nodes.length} components</p>
      {!!models.length && <p className="status-error">Model provider needs selection · {models.join(', ')}</p>}
      {!!inputs.length && <p>Operator inputs · {inputs.join(', ')}</p>}
      <button className="primary" onClick={operate}>Operate workflow</button>
    </div>;
  }

  const connected=(port?:string)=>graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort===port);
  const provider=node && providers.find(p=>p.id===bindings[String(node.config.profileAlias ?? '')]);
  const source=(id:string)=>graph.nodes.find(n=>n.id===id)?.label ?? id;
  const showData=(value:unknown)=>privateData && !reveal ? <button onClick={()=>setReveal(true)}>Reveal private execution data</button> : <pre>{json(value)}</pre>;
  return <div className="inspector-content context-inspector" key={node.id}>
    <div className="context-title"><small>{manifest.label===node.label?manifest.category:manifest.label} · {historical?'Historical · ':''}{status(attempt)}{stale?' · stale':''}</small></div>
    {attempt?.status==='failed' && <section className="context-failure" role="alert">
      <strong>Failed</strong><p>{attempt.error ?? 'The component failed. No detailed explanation was recorded.'}</p>
      <button onClick={()=>locate(node.id)}>Locate component</button> <button onClick={()=>setTab('Raw')}>Inspect error details</button>
      {attempt.partial!==undefined && <details><summary>Partial output · uncommitted</summary><MarkdownViewer text={attempt.partial} label={node.label} state="Failed · uncommitted"/></details>}
    </section>}
    {attempt?.status==='skipped' && <p className="result-state">Skipped after execution stopped.</p>}
    {attempt && <p className="result-state">
      {Object.keys(attempt.inputs).length} recorded input ports · {attempt.partial!==undefined ?
        attempt.status==='running'?'Streaming · uncommitted':'Partial · uncommitted' :
        attempt.outputs ? 'Committed output' : 'No committed output'}
    </p>}
    <div className="inspector-actions"><button onClick={()=>openFocus(node.id,'editor')}>Open Node Focus</button></div>
    <div className="context-tabs" aria-label="Component inspection">
      {(['Settings','Inputs','Execution','Outputs','Raw','Circuit'] as const).map(t=><button key={t} className={tab===t?'active':undefined} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}
    </div>
    {tab==='Settings' && <>
      <PresentedFields node={node} manifest={manifest} provider={connected('model')?undefined:provider} connected={Object.fromEntries(graph.edges.filter(e=>e.enabled && e.target===node.id).map(e=>[e.targetPort,source(e.source)]))}
        render={f=><ConfigField node={node} field={f} connected={connected(f.overriddenBy)?source(connected(f.overriddenBy)!.source):undefined}
          parameterConnections={Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected(p.id)).map(p=>[p.key,source(connected(p.id)!.source)]))}
          readOnly={readOnly} providers={providers} bindings={bindings} update={update} selectProvider={selectProvider}/>}/>
      {manifest.capabilities.includes('llm') && <ProviderLimits provider={provider} connected={!!connected('model')}/>}
      <details><summary>Connections</summary>
        {manifest.inputs.map(p=><p key={p.id}>{p.id} · {connected(p.id)?source(connected(p.id)!.source):'Unconnected'}</p>)}
        {manifest.outputs.map(p=><p key={p.id}>{p.id} · {graph.edges.filter(e=>e.enabled && e.source===node.id && e.sourcePort===p.id).length} connections</p>)}
      </details>
      {!readOnly && <details><summary>Operator controls</summary><ExposureEditor node={node} manifest={manifest} onChange={expose}/></details>}
    </>}
    {tab==='Inputs' && (attempt ? showData({inputs:attempt.inputs,pinnedFrom:attempt.pinnedFrom}) : <p>No recorded inputs.</p>)}
    {tab==='Outputs' && (attempt ? showData({outputs:attempt.outputs,partial:attempt.partial,status:attempt.status}) : <p>No recorded output.</p>)}
    {tab==='Execution' && (attempt ? showData(attempts.map(a=>({id:a.id,status:a.status,startedAt:a.startedAt,endedAt:a.endedAt,usage:a.usage ?? 'Unknown',requestRuntime:a.requestRuntime,provider:a.provider && {alias:a.provider.alias,model:a.provider.model,endpoint:a.provider.endpoint,runtimeLimits:a.provider.runtimeLimits},error:a.error,diagnostic:a.diagnostic,pinnedFrom:a.pinnedFrom}))) : <p>No recorded execution.</p>)}
    {tab==='Raw' && (attempt ? showData({generation:attempt.generation,request:attempt.request ?? 'No provider request recorded.',requestRuntime:attempt.requestRuntime,status:attempt.status,error:attempt.error,diagnostic:attempt.diagnostic}) : <p>No recorded execution.</p>)}
    {tab==='Circuit' && circuit}
  </div>;
}
