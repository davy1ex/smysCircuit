import {ContextPreview} from '../../shared/context-preview.tsx';
import type {CircuitNode,Manifest,Provider,Run,Workflow} from '@circuits/contracts';
import type {FocusTarget} from '../../shared/focus-target.ts';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {PresentedFields,ProviderLimits} from '../../shared/config-editors/presentation.tsx';
import {projectNode,effectiveExposures} from '../../shared/node-projection.ts';
import {NodeProvenance} from '../../shared/node-provenance.tsx';
import {ExposureEditor} from './exposure-editor.tsx';

export function ContextInspector({graph,catalog,ids,groups,edgeId,run,stale,historical,providers,bindings,readOnly,
  update,selectProvider,expose,openFocus,locate,focusGroup,editGroup,remove,toggleWire}:{
  graph:Workflow;catalog:Manifest[];ids:string[];groups:string[];edgeId?:string;run?:Run;stale:boolean;historical:boolean;
  providers:Provider[];bindings:Record<string,string>;readOnly:boolean;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void;
  expose:(node:CircuitNode)=>void;locate:(id:string)=>void;openFocus:(id:string,target?:FocusTarget)=>void;
  focusGroup:(id:string)=>void;editGroup:()=>void;remove:()=>void;toggleWire:()=>void;
}) {
  const nodes=graph.nodes.filter(n=>ids.includes(n.id));
  const frames=(graph.groups ?? []).filter(g=>groups.includes(g.id));
  const edge=graph.edges.find(e=>e.id===edgeId);
  const source=(id:string)=>graph.nodes.find(n=>n.id===id)?.label ?? id;
  if(edge) return <div className="context-inspector">
    <strong>Connection · {edge.enabled?'Enabled':'Disabled'}</strong>
    <p>{source(edge.source)} · {edge.sourcePort} → {source(edge.target)} · {edge.targetPort}</p>
    {!readOnly && <div className="inspector-actions"><button onClick={toggleWire}>{edge.enabled?'Disable':'Enable'} wire</button>
      <button onClick={remove}>Delete wire</button></div>}
  </div>;
  if(nodes.length+frames.length>1) return <div className="context-inspector">
    <p>{nodes.length+frames.length} objects selected</p>
    {!readOnly && <div className="inspector-actions">
      {nodes.length>1 && !frames.length && <button disabled={nodes.some(n=>graph.groups?.some(g=>g.members.includes(n.id)))} onClick={editGroup}>Create group</button>}
      {!frames.length && <button onClick={remove}>Delete selected nodes</button>}
    </div>}
  </div>;
  const frame=frames[0];
  if(frame && !nodes.length) {
    const attempts=run?.attempts.filter(a=>frame.members.includes(a.nodeId)) ?? [];
    return <div className="context-inspector"><p>{frame.description || 'Group frame'}</p>
      <p>{frame.members.length} components · {attempts.filter(a=>a.status==='succeeded').length} completed</p>
      <div className="inspector-actions"><button onClick={()=>focusGroup(frame.id)}>Focus group</button>
        {!readOnly && <button onClick={editGroup}>Edit group</button>}</div></div>;
  }
  const node=nodes[0];
  const manifest=node && catalog.find(m=>m.typeId===node.type && m.version===node.version);
  if(!node || !manifest) return <p>Select an object on the canvas to inspect it.</p>;
  const connected=(port?:string)=>graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort===port);
  const provider=providers.find(p=>p.id===bindings[String(node.config.profileAlias ?? '')]);
  const attempt=run?.attempts.filter(a=>a.nodeId===node.id && a.component?.type===node.type && a.component?.version===node.version).at(-1);
  const projection=projectNode(graph,node,manifest,attempt);
  const privateData=manifest.fields.some(f=>f.kind==='profile-source' || f.kind==='file-source' || f.kind==='documents' || f.kind==='json' || f.overriddenBy==='system');
  return <div className="context-inspector">
    {attempt && <p className="result-state">{historical?'Historical · ':''}{attempt.status==='running' && attempt.partial!==undefined?'Streaming · uncommitted':attempt.status.replaceAll('_',' ')}{stale?' · stale':''}</p>}
    {attempt?.status==='failed' && <section className="context-failure" role="alert">
      <strong>Failed</strong><p>{attempt.error ?? 'No detailed explanation was recorded.'}</p>
      {!readOnly && !!manifest.fields.length && <button onClick={()=>openFocus(node.id,'editor')}>Review configuration</button>}
      <button onClick={()=>openFocus(node.id,'evidence')}>Inspect error details</button>
    </section>}
    {attempt?.status==='skipped' && <p className="result-state">Skipped after execution stopped.</p>}
    <NodeProvenance projection={projection} locate={locate}/>
    {manifest.behavior==='human' && manifest.inputs.some(p=>p.id==='spec') && <p>Task and actions come from the connected specification. Visible state fields and progress settings control the display.</p>}
    {!!manifest.fields.length && <h3>Current configuration</h3>}
    <PresentedFields node={node} manifest={manifest} provider={connected('model')?undefined:provider}
      connected={Object.fromEntries(graph.edges.filter(e=>e.enabled && e.target===node.id).map(e=>[e.targetPort,source(e.source)]))}
      render={f=>{
        const field=<ConfigField node={node} field={f} connected={connected(f.overriddenBy)?source(connected(f.overriddenBy)!.source):undefined}
          parameterConnections={Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected(p.id)).map(p=>[p.key,source(connected(p.id)!.source)]))}
          readOnly={readOnly} providers={providers} bindings={bindings} update={update} selectProvider={selectProvider}/>;
        // Text Input is a source whose primary content is edited directly in the Inspector.
        if(node.type==='core.text' && f.key==='text') return field;
        // Keep supplementary and potentially private content behind a disclosure.
        if(f.multiline || f.kind==='documents' || f.kind==='json' || f.kind==='profile-source' || f.kind==='file-source' || f.kind==='profile-target')
          return <details key={f.key}><summary>{f.label} <small>{connected(f.overriddenBy)?'Connected':node.config[f.key]?'Configured':'Empty'}</small></summary>{field}</details>;
        return field;
      }}/>
    {manifest.capabilities.includes('llm') && <ContextPreview graph={graph} node={node} providers={providers} bindings={bindings}/>}
    {manifest.capabilities.includes('llm') && <ProviderLimits provider={provider} connected={!!connected('model')}/>}
    {!readOnly && !!manifest.operator?.length && <details><summary>Operator controls</summary><ExposureEditor node={{...node,operator:effectiveExposures(graph,node,manifest)}} manifest={manifest} onChange={expose}/></details>}
    <div className="inspector-actions">
      <button onClick={()=>openFocus(node.id,'editor')}>Open Node Focus</button>
      {attempt && <button onClick={()=>openFocus(node.id,'evidence')}>Recorded details</button>}
    </div>
    {privateData && attempt && <small>Private inputs remain in the recorded details disclosure.</small>}
  </div>;
}
