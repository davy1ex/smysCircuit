import { createContext, useContext, useEffect, useRef } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, NodeStatus, Provider, HumanAction, Interaction } from '@circuits/contracts';

import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import { Markdown, MarkdownViewer, downloadText } from '../../entities/markdown/index.tsx';
import {TextAreaField} from '../../shared/text-editor/index.tsx';
import {MessagesEditor,DocumentsEditor} from '../../shared/config-editors/index.tsx';
import {useSemanticZoom} from '../../shared/semantic-zoom/index.ts';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string; connected?:Record<string,string>; pinned?:boolean; earlier?:boolean; executionStatus?:NodeStatus; stale?:boolean; canRespond?:boolean; readOnly?:boolean; connectedOutputs?:string[]}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void;
  inspect:(id:string)=>void; focus:(id:string)=>void; providers:Provider[]; bindings:Record<string,string>;
  selectProvider:(nodeId:string,field:string,providerId:string)=>void;
  portAction:(nodeId:string,port:string,direction:'input'|'output')=>void;
  configs:Record<string,Record<string,unknown>>;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  promptLibrary:(nodeId:string)=>void;
  ordered:Record<string,{id:string;label:string;enabled:boolean}[]>;
  reorder:(nodeId:string,edgeId:string,offset:number)=>void;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, focus:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{},respond:async()=>{},promptLibrary:()=>{},ordered:{},reorder:()=>{} });

export function defaultNodeWidth(manifest:Manifest) {
  return manifest.behavior==='human' ? 340 : manifest.renderer==='markdown' ? 340 : manifest.capabilities.includes('llm') ? 300 : 260;
}

export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview,connected,pinned,earlier,executionStatus,stale} = data;
  const {zoom,overview:compact}=useSemanticZoom();
  const {update,resize,inspect,focus,providers,configs,bindings,selectProvider,portAction,promptLibrary,ordered,reorder,respond} = useContext(NodeControls);
  const config = configs[node.id] ?? node.config;
  const isViewer = manifest.renderer === 'markdown';
  const isModel = manifest.capabilities.includes('llm');
  const accent = manifest.behavior==='human' ? 'human' : isViewer ? 'display' : isModel ? 'inference' : 'source';
  const artifact = attempt?.status === 'succeeded' || attempt?.pinnedFrom
    ? (isViewer ? attempt.inputs.text?.[0] : Object.values(attempt.outputs ?? {})[0])
    : undefined;
  const output = artifact?.metadata?.sensitivity==='private' ? undefined : artifact?.value;
  const outputText = typeof output === 'string' ? output : undefined;
  const status=executionStatus ?? attempt?.status ?? 'idle';
  const elapsed=attempt?.startedAt && attempt.endedAt
    ? ((Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)+'s' : undefined;
  const tokens=attempt?.usage?.total_tokens;
  const providerField=manifest.fields.find(f=>f.kind==='provider' && !f.overriddenBy);
  const provider=providerField ? providers.find(p=>p.id===bindings[String(config[providerField.key] ?? '')]) : undefined;
  const monitor=attempt?.partial ?? outputText ?? (output!==undefined ? JSON.stringify(output,null,2) : undefined);
  const modelPreview=isModel && <div className="card-result model-preview">
    <small>{outputText!==undefined?(stale || earlier?'Historical · committed':'Committed result'):status==='running'?'Streaming · uncommitted':status==='failed'?'Failed':'Inference output'}</small>
    <div className={'card-output'+(status==='running' && attempt?.partial!==undefined?' live-output':'')}>
      {status==='running' && attempt?.partial!==undefined ? <Markdown text={attempt.partial}/> :
        outputText!==undefined ? <Markdown text={outputText}/> : <span className="monitor-placeholder">{status==='running'?'Awaiting response':'Run to produce a response'}</span>}
    </div>
    {attempt?.error && <p className="status-error">{attempt.error}</p>}
    {attempt?.partial && status==='failed' && <div className="monitor-text"><pre>{attempt.partial}</pre></div>}
  </div>;
  return <><NodeResizer isVisible={selected && !data.readOnly} minWidth={230} minHeight={150} maxWidth={1000} maxHeight={1000}
    onResizeEnd={(_,p)=>resize(node.id,{width:p.width,height:p.height})} />
    <article style={compact?{'--overview-title-size':Math.min(42,Math.max(16,10/zoom))+'px'} as React.CSSProperties:undefined} data-category={manifest.category.toLowerCase()} className={['circuit-card',accent,status,selected?'selected':'',node.size?'sized-node':'',compact?'overview-node':''].join(' ')}>
      <header className="node-header" onDoubleClick={e=>{e.stopPropagation();focus(node.id);}}>
        <span className={'state-dot '+status} title={status} role="img" aria-label={'Status: '+status}/>
        <strong title={node.label}>{node.label}{pinned?' · Pin':''}</strong>
        {manifest.behavior==='human' && status==='waiting_for_human' && <span className="human-state">Waiting</span>}
        {manifest.behavior==='human' && attempt?.interaction?.action && <span className="human-state">{({
          approve:'Approved',edit:'Approved',reject:'Rejected',cancel:'Cancelled',submit:'Submitted'
        })[attempt.interaction.action.action]}</span>}
        <button className="expand-node nodrag" aria-label={'Expand '+node.label+' node'} onDoubleClick={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();focus(node.id);}}>↗</button>
        <button className="inspect-btn nodrag" title="Inspect node" aria-label={'Inspect ' + node.label} onDoubleClick={e=>e.stopPropagation()} onClick={e=>{e.stopPropagation();inspect(node.id);}}>···</button>
      </header>
      {!!(manifest.inputs.length || manifest.outputs.length) && <div className="port-bank">
        <div className="port-column">
          {manifest.inputs.map(p=><div className={'port-row input-port '+(connected?.[p.id]?'port-connected':'')} key={p.id}>
            <Handle type="target" position={Position.Left} id={p.id} className={'type-'+p.type}/>
            <button disabled={data.readOnly} className="port-button nodrag" title={p.type} aria-label={'Connect input '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'input')}>{p.id}</button>
            {p.id!==p.type && <small>{p.type}</small>}
          </div>)}
        </div>
        <div className="port-column outgoing">
          {manifest.outputs.map(p=><div className={'port-row output-port '+(data.connectedOutputs?.includes(p.id)?'port-connected':'')} key={p.id}>
            {p.id!==p.type && <small>{p.type}</small>}
            <button disabled={data.readOnly} className="port-button nodrag" title={p.type} aria-label={'Connect output '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'output')}>{p.id}</button>
            <Handle type="source" position={Position.Right} id={p.id} className={'type-'+p.type}/>
          </div>)}
        </div>
      </div>}
      {data.readOnly ? <div className={'monitor-node-body '+(isModel?'monitor-model-body':'')}>
        {isModel && (status==='running' && attempt?.partial!==undefined ? <StreamingPreview text={attempt.partial}/> :
          outputText!==undefined ? <div className="card-result"><small>Committed</small><Markdown text={outputText.slice(0,1200)}/></div> :
          monitor!==undefined ? <div className="card-result"><small>Recorded output</small><pre>{monitor.slice(0,1200)}</pre></div> :
          <small className="monitor-placeholder">{artifact?.metadata?.sensitivity==='private'?'Private output':status==='running'?'Awaiting response':status.replaceAll('_',' ')}</small>)}
        {status==='waiting_for_human' && <p>Waiting for human input</p>}
        {attempt?.error && <p className="status-error">{attempt.error}</p>}
        {data.canRespond && attempt?.interaction && <HumanInteraction key={attempt.interaction.id} interaction={attempt.interaction} onAction={a=>respond(attempt.interaction!,a)}/>}
        {isViewer && outputText!==undefined && <button className="nodrag" onClick={()=>focus(node.id)}>Open report</button>}
      </div> : <div className="node-fields nodrag nowheel">
        {earlier && <div className="partial-label">Earlier run · not executed in this scope</div>}
        {stale && <div className="stale-label">Earlier workflow revision</div>}
        {!isModel && status==='running' && attempt?.partial && <div className="live-output">
          <small className="partial-label">Streaming · uncommitted</small>
          <div className="monitor-text"><Markdown text={attempt.partial}/></div>
        </div>}
        {attempt?.pinnedFrom && <div className="connected-source">Reused · {attempt.pinnedFrom.runId.slice(0,8)}</div>}
        {manifest.category==='Unresolved' && <div className="status-error">Unsupported {node.type} @ {node.version}</div>}
        {modelPreview}
        {provider && <div className="connected-source">{provider.model} · {provider.endpoint}</div>}
        {data.canRespond && attempt?.interaction && <HumanInteraction key={attempt.interaction.id} interaction={attempt.interaction} onAction={a=>respond(attempt.interaction!,a)}/>}
        {attempt?.interaction?.action && <details className="output-disclosure">
          <summary>Human decision · {attempt.interaction.action.action}</summary>
          <div className="monitor-text"><pre>{JSON.stringify(attempt.interaction,null,2)}</pre></div>
        </details>}
        {!isViewer && manifest.fields.map(f=>isModel && f.kind==='text' && f.multiline && !(f.overriddenBy && connected?.[f.overriddenBy]) ?
          <details className="model-config" key={f.key}><summary>{f.label}</summary>
            <TextAreaField label={node.label+' '+f.label} maxLength={f.maxLength} value={String(config[f.key] ?? '')}
              onChange={value=>update(node.id,{[f.key]:value})}/></details> :
          f.overriddenBy && connected?.[f.overriddenBy] ?
          <div className="connected-source" key={f.key}>{f.label} · {connected[f.overriddenBy]}</div> :
          f.kind==='documents' ? <DocumentsEditor key={f.key} value={config[f.key]} onChange={value=>update(node.id,{[f.key]:value})}/> :
          f.kind==='sensitivity' ? <label className="field-row" key={f.key}><span>{f.label}</span>
            <select aria-label={node.label+' '+f.label} value={String(config[f.key] ?? 'normal')} onChange={e=>update(node.id,{[f.key]:e.target.value})}>
              <option value="normal">Normal</option><option value="private">Private</option>
            </select></label> :
          f.kind==='mode' ? <label className="field-row" key={f.key}><span>{f.label}</span>
            <select aria-label={node.label+' '+f.label} value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})}>
              {f.options?.map(option=><option key={option} value={option}>{option}</option>)}
            </select></label> :
          f.kind==='json' ? <MessagesEditor key={f.key} value={config[f.key]} onChange={value=>update(node.id,{[f.key]:value})}/> :
          <div key={f.key} className={f.kind==='provider'?'field-row':f.multiline?'field-stack':'field-row'}>
          {f.key!=='text' && <span>{f.label}</span>}
          {f.kind === 'provider' ? <select aria-label={node.label + ' provider'} value={bindings[String(config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
            <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
          </select> : f.multiline ? <TextAreaField label={node.label + ' ' + f.label} rows={isModel?3:4} maxLength={f.maxLength} value={String(config[f.key] ?? '')}
            placeholder={isModel?'Optional system instructions':'Enter text…'} onChange={value=>update(node.id,{[f.key]:value})}/> :
            <input aria-label={node.label + ' ' + f.label} value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})} />}
          {f.kind==='provider' && !!config[f.key] && !bindings[String(config[f.key])] &&
            <small className="status-error">Unresolved · {String(config[f.key])}</small>}
        </div>)}
        {manifest.orderedInputs && <div className="messages-editor">
          <small>Source order</small>
          {(ordered[node.id] ?? []).map((e,i,list)=><div key={e.id}>
            <span>{e.label}{e.enabled?'':' · disabled'}</span>
            <button aria-label={'Move '+e.label+' up'} disabled={!i} onClick={()=>reorder(node.id,e.id,-1)}>↑</button>
            <button aria-label={'Move '+e.label+' down'} disabled={i===list.length-1} onClick={()=>reorder(node.id,e.id,1)}>↓</button>
          </div>)}
        </div>}
        {manifest.promptField && <button className="node-library" onClick={()=>promptLibrary(node.id)}>Prompt Library</button>}
        {isViewer && <>
          {outputText!==undefined ? <div className="viewer-scroll"><Markdown text={outputText} /></div> :
           preview ? <><small className="partial-label">Partial · uncommitted</small><div className="viewer-scroll"><Markdown text={preview}/></div></> :
             <div className="viewer-placeholder">No output yet</div>}
          {(outputText!==undefined || preview) && <MarkdownViewer expanded text={outputText ?? preview ?? ''} label="Markdown" state={outputText!==undefined?(stale || earlier?'Historical · committed':'Committed artifact'):'Streaming · uncommitted'}/>}
          {outputText!==undefined && <div className="viewer-actions">
            <button onClick={()=>void navigator.clipboard.writeText(outputText)}>Copy</button>
            <button onClick={()=>downloadText(outputText)}>Download</button>
          </div>}
        </>}
        {!isViewer && !isModel && monitor!==undefined && <details className="output-disclosure">
          <summary>Output{attempt?.partial ? ' · partial' : ''}</summary>
          <div className="monitor-text"><pre>{monitor}</pre></div>
        </details>}
        {isModel && outputText!==undefined && <details className="output-disclosure">
          <summary>Output details</summary><div className="monitor-text"><pre>{outputText}</pre></div>
        </details>}
      </div>}
      {!data.readOnly && attempt && <details className="status-disclosure nodrag nowheel">
        <summary><span className="status-label">{status}</span></summary>
        <div className="status-details">
          <div><span>Elapsed</span><code>{elapsed ?? '—'}</code></div>
          {isModel && <div><span>Total tokens</span><code>{tokens ?? 'Unknown'}</code></div>}
          {attempt.firstContentAt && attempt.startedAt && <div><span>First content</span><code>{((Date.parse(attempt.firstContentAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)}s</code></div>}
          {attempt.error && <p className="status-error">{attempt.error}</p>}
          <button onClick={()=>inspect(node.id)}>Inspect</button>
        </div>
      </details>}
    </article>
  </>;
}

function StreamingPreview({text}:{text:string}) {
  const ref=useRef<HTMLPreElement>(null);
  useEffect(()=>{if(ref.current) ref.current.scrollTop=ref.current.scrollHeight;},[text]);
  return <div className="monitor-stream"><small>Streaming · uncommitted</small>
    <pre ref={ref}>{text.slice(-1200)}</pre></div>;
}
