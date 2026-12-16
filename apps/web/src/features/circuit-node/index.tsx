import { createContext, useContext } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, Provider } from '@circuits/contracts';
import { Markdown, downloadText } from '../../entities/markdown/index.tsx';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void; inspect:(id:string)=>void; providers:Provider[]; bindings:Record<string,string>; selectProvider:(nodeId:string,field:string,providerId:string)=>void; portAction:(nodeId:string,port:string,direction:'input'|'output')=>void; configs:Record<string,Record<string,unknown>>;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{} });
export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview} = data;
  const {update,resize,inspect,providers,configs,bindings,selectProvider,portAction} = useContext(NodeControls);
  const output = attempt?.status === 'succeeded' && typeof attempt.inputs.text?.[0]?.value === 'string' ? attempt.inputs.text[0].value : undefined;
  const config = configs[node.id] ?? node.config;
  const isViewer = manifest.renderer === 'markdown';
  return <><NodeResizer isVisible={selected && isViewer} minWidth={230} minHeight={150} maxWidth={1000} maxHeight={1000} onResizeEnd={(_,p)=>resize(node.id,{width:p.width,height:p.height})} />
  <article className={'circuit-card ' + (isViewer && node.size ? 'sized-viewer ' : '') + (selected ? 'selected ' : '') + (attempt?.status ?? 'idle')}>
    <header className="node-header"><span className={'node-mark ' + (manifest.capabilities.includes('llm') ? 'model' : '')} />
      <div><span className="node-category">{manifest.category}</span><strong>{node.label}</strong></div>
      <button className="inspect-btn nodrag" title="Inspect node" aria-label={'Inspect ' + node.label} onClick={()=>inspect(node.id)}>⌕</button>
    </header>
    {manifest.inputs.map((p,i)=><div className="port-row" key={'in'+p.id}><Handle type="target" position={Position.Left} id={p.id} style={{top:'auto',left:-5}} /><button className="port-button nodrag" aria-label={'Connect input '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'input')}>◂ {p.id}</button><small>{p.type}</small><span className="sr-only">{i}</span></div>)}
    <div className="node-fields nodrag nowheel">
      {manifest.fields.map(f=><label key={f.key}>{f.label}
        {f.kind === 'provider' ? <select aria-label={node.label + ' provider'} value={bindings[String(config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
          <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
        </select> : f.multiline ? <textarea aria-label={node.label + ' ' + f.label} value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})} /> :
          <input value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})} />}
      </label>)}
      {!isViewer && attempt?.partial && <div className="node-result"><small className="partial-label">Partial · uncommitted</small><pre>{attempt.partial}</pre></div>}
      {!isViewer && attempt?.outputs && manifest.capabilities.includes('llm') && <div className="node-result"><small>Committed output</small><pre>{String(Object.values(attempt.outputs)[0]?.value ?? '')}</pre></div>}
      {isViewer && (output !== undefined ? <><div className="viewer-scroll"><Markdown text={output} /></div><div className="viewer-actions">
        <button onClick={()=>void navigator.clipboard.writeText(output)}>Copy</button><button onClick={()=>downloadText(output)}>Download</button></div></> :
        preview ? <><small className="partial-label">Partial · uncommitted</small><div className="viewer-scroll"><Markdown text={preview} /></div></> : <div className="empty-view">Waiting for committed text</div>)}
    </div>
    {manifest.outputs.map(p=><div className="port-row output-port" key={p.id}><Handle type="source" position={Position.Right} id={p.id} style={{top:'auto',right:-5}} /><small>{p.type}</small><button className="port-button nodrag" aria-label={'Connect output '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'output')}>{p.id} ▸</button></div>)}
    <footer className="node-footer"><span className={'state-dot ' + (attempt?.status ?? 'idle')} />{attempt?.status ?? 'idle'}
      {attempt?.startedAt && attempt.endedAt && <small>{((Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)}s</small>}
    </footer>
  </article></>;
}
