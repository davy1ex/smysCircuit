import { createContext, useContext } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, Provider } from '@circuits/contracts';
import { Markdown, downloadText } from '../../entities/markdown/index.tsx';
import { Icon } from '../../shared/icons.tsx';
import type { IconName } from '../../shared/icons.tsx';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void;
  inspect:(id:string)=>void; providers:Provider[]; bindings:Record<string,string>;
  selectProvider:(nodeId:string,field:string,providerId:string)=>void;
  portAction:(nodeId:string,port:string,direction:'input'|'output')=>void;
  configs:Record<string,Record<string,unknown>>;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{} });

export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview} = data;
  const {update,resize,inspect,providers,configs,bindings,selectProvider,portAction} = useContext(NodeControls);
  const config = configs[node.id] ?? node.config;
  const isViewer = manifest.renderer === 'markdown';
  const isModel = manifest.capabilities.includes('llm');
  const accent = isViewer ? 'display' : isModel ? 'inference' : 'source';
  const glyph:IconName = isViewer ? 'viewer' : isModel ? 'model' : 'source';
  const output = attempt?.status === 'succeeded'
    ? (isViewer ? attempt.inputs.text?.[0]?.value : Object.values(attempt.outputs ?? {})[0]?.value)
    : undefined;
  const outputText = typeof output === 'string' ? output : undefined;
  const status=attempt?.status ?? 'idle';
  const elapsed=attempt?.startedAt && attempt.endedAt
    ? ((Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)+'s' : undefined;
  const tokens=attempt?.usage?.total_tokens;
  return <><NodeResizer isVisible={selected && isViewer} minWidth={230} minHeight={190} maxWidth={1000} maxHeight={1000}
    onResizeEnd={(_,p)=>resize(node.id,{width:p.width,height:p.height})} />
    <article className={['circuit-card',accent,status,selected?'selected':'',isViewer && node.size?'sized-viewer':''].join(' ')}>
      <header className="node-header">
        <span className="device-icon"><Icon name={glyph} size={20}/></span>
        <div className="node-heading"><span className="node-category">{isModel ? 'Inference' : isViewer ? 'Display' : manifest.category}</span><strong>{node.label}</strong></div>
        <button className="inspect-btn nodrag" title="Inspect node" aria-label={'Inspect ' + node.label} onClick={()=>inspect(node.id)}><Icon name="inspect" size={16}/></button>
      </header>
      <div className="port-bank">
        <div className="port-column">
          {manifest.inputs.length ? manifest.inputs.map(p=><div className="port-row input-port" key={p.id}>
            <Handle type="target" position={Position.Left} id={p.id}/>
            <button className="port-button nodrag" aria-label={'Connect input '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'input')}>{p.id}</button><small>{p.type}</small>
          </div>) : <div className="port-empty">LOCAL SOURCE</div>}
        </div>
        <div className="port-column outgoing">
          {manifest.outputs.length ? manifest.outputs.map(p=><div className="port-row output-port" key={p.id}>
            <small>{p.type}</small><button className="port-button nodrag" aria-label={'Connect output '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'output')}>{p.id}</button>
            <Handle type="source" position={Position.Right} id={p.id}/>
          </div>) : <div className="port-empty">OUTPUT SINK</div>}
        </div>
      </div>
      <div className="node-fields nodrag nowheel">
        {isViewer && <div className="display-mode"><span>Display mode</span><strong>Markdown</strong></div>}
        {!isViewer && <section className="device-section config-section">
          <div className="section-label"><span>Configuration</span><i /></div>
          {manifest.fields.map(f=><label key={f.key} className={f.kind==='provider'?'field-row':'field-stack'}>
            <span>{f.label}</span>
            {f.kind === 'provider' ? <select aria-label={node.label + ' provider'} value={bindings[String(config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
              <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
            </select> : f.multiline ? <textarea aria-label={node.label + ' ' + f.label} value={String(config[f.key] ?? '')}
              placeholder={isModel?'Optional system instructions':'Enter source text…'} onChange={e=>update(node.id,{[f.key]:e.target.value})} /> :
              <input value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})} />}
          </label>)}
        </section>}
        <section className={'device-section monitor-section '+(isViewer?'display-monitor':'')}>
          <div className="section-label"><span>{isViewer?'Markdown monitor':'Output monitor'}</span><i /><small>{status==='running' || preview?'LIVE':outputText!==undefined?'COMMITTED':'STANDBY'}</small></div>
          {isViewer && outputText!==undefined ? <div className="viewer-scroll"><Markdown text={outputText} /></div> :
           isViewer && preview ? <><small className="partial-label">Partial · uncommitted</small><div className="viewer-scroll"><Markdown text={preview}/></div></> :
           !isViewer && (attempt?.partial || outputText!==undefined) ? <div className="monitor-text">
             {attempt?.partial && <small className="partial-label">Partial · uncommitted</small>}
             <pre>{attempt?.partial ?? outputText}</pre>
           </div> : <div className="monitor-empty"><span className="monitor-reticle"><Icon name="activity" size={16}/></span>
             <span>{isViewer?'Waiting for committed text':'Awaiting execution'}</span></div>}
          {isViewer && outputText!==undefined && <div className="viewer-actions">
            <button onClick={()=>void navigator.clipboard.writeText(outputText)}><Icon name="copy" size={13}/> Copy</button>
            <button onClick={()=>downloadText(outputText)}><Icon name="download" size={13}/> Download</button>
          </div>}
        </section>
      </div>
      <footer className="node-footer">
        <span className={'state-dot '+status}/><strong>{status}</strong>
        <span className="telemetry-divider"/>
        <small>{elapsed ?? '—'}</small>
        {tokens!==undefined && <small className="token-count">{tokens} tok</small>}
        <span className="footer-ticks" aria-hidden="true"/>
      </footer>
    </article>
  </>;
}
