import './node-provenance.css';
import type {projectNode} from './node-projection.ts';

export function NodeProvenance({projection,locate}:{projection:ReturnType<typeof projectNode>;locate:(id:string)=>void}) {
  return <section className="node-provenance" aria-label="Current connections">
    <h3>Current connections</h3>
    <p>{projection.description}</p>
    {!!projection.inputs.length && <><h3>Inputs</h3><ul>{projection.inputs.map(p=>{
      const enabled=p.edges.filter(e=>e.enabled);
      return <li key={p.id}><strong>{p.id}</strong> <small>{p.type} · {p.required?'required':'optional'}{p.multiple?' · multiple':''}</small>
        {enabled.length ? <span className="connection-list">{enabled.map(e=><button key={e.id} onClick={()=>locate(e.source)}>{e.sourceLabel} / {e.sourcePort}</button>)}</span> :
          <small className="connection-state">{p.fallbackField?'Local fallback':p.required?'Missing input':'No connected input'}</small>}
        {p.edges.filter(e=>!e.enabled).map(e=><small className="connection-state" key={e.id}>Disabled · {e.sourceLabel} / {e.sourcePort}</small>)}
        {p.description && <small className="port-description">{p.description}</small>}
      </li>;
    })}</ul></>}
    {!!projection.outputs.length && <><h3>Outputs</h3><ul>{projection.outputs.map(p=><li key={p.id}>
      <strong>{p.id}</strong> <small>{p.type}</small>
      {p.edges.map(e=><span className="connection-state" key={e.id}>{e.enabled?'To':'Disabled to'} {e.targetLabel} / {e.targetPort}</span>)}
      {!p.edges.length && <small className="connection-state">Unconnected</small>}
    </li>)}</ul></>}
    {projection.loops.map(l=><div key={l.id}><h3>Loop · {l.label}</h3>
      <p>Up to {l.maxIterations} iterations · {l.stateNode===projection.nodeId?'State boundary':'Member'}</p>
      <p>Feedback · <button onClick={()=>locate(l.stateSource.nodeId)}>{l.stateSourceLabel} / {l.stateSource.port}</button></p>
      <p>Stop condition · <button onClick={()=>locate(l.condition.nodeId)}>{l.conditionLabel} / {l.condition.port}</button></p>
    </div>)}
  </section>;
}
