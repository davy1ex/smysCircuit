import { createContext, useContext } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, NodeStatus, Provider } from '@circuits/contracts';
import { messagesSchema } from '@circuits/contracts';
import { Markdown, downloadText } from '../../entities/markdown/index.tsx';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string; connected?:Record<string,string>; pinned?:boolean; earlier?:boolean; executionStatus?:NodeStatus; stale?:boolean}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void;
  inspect:(id:string)=>void; providers:Provider[]; bindings:Record<string,string>;
  selectProvider:(nodeId:string,field:string,providerId:string)=>void;
  portAction:(nodeId:string,port:string,direction:'input'|'output')=>void;
  configs:Record<string,Record<string,unknown>>;
  promptLibrary:(nodeId:string)=>void;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{},promptLibrary:()=>{} });

export function defaultNodeWidth(manifest:Manifest) {
  return manifest.renderer==='markdown' ? 340 : manifest.capabilities.includes('llm') ? 300 : 260;
}

export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview,connected,pinned,earlier,executionStatus,stale} = data;
  const {update,resize,inspect,providers,configs,bindings,selectProvider,portAction,promptLibrary} = useContext(NodeControls);
  const config = configs[node.id] ?? node.config;
  const isViewer = manifest.renderer === 'markdown';
  const isModel = manifest.capabilities.includes('llm');
  const accent = isViewer ? 'display' : isModel ? 'inference' : 'source';
  const output = attempt?.status === 'succeeded' || attempt?.pinnedFrom
    ? (isViewer ? attempt.inputs.text?.[0]?.value : Object.values(attempt.outputs ?? {})[0]?.value)
    : undefined;
  const outputText = typeof output === 'string' ? output : undefined;
  const status=executionStatus ?? attempt?.status ?? 'idle';
  const elapsed=attempt?.startedAt && attempt.endedAt
    ? ((Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)+'s' : undefined;
  const tokens=attempt?.usage?.total_tokens;
  const providerField=manifest.fields.find(f=>f.kind==='provider' && !f.overriddenBy);
  const provider=providerField ? providers.find(p=>p.id===bindings[String(config[providerField.key] ?? '')]) : undefined;
  const monitor=attempt?.partial ?? outputText;
  return <><NodeResizer isVisible={selected} minWidth={230} minHeight={150} maxWidth={1000} maxHeight={1000}
    onResizeEnd={(_,p)=>resize(node.id,{width:p.width,height:p.height})} />
    <article data-category={manifest.category.toLowerCase()} className={['circuit-card',accent,status,selected?'selected':'',node.size?'sized-node':''].join(' ')}>
      <header className="node-header">
        <span className={'state-dot '+status} title={status} role="img" aria-label={'Status: '+status}/>
        <strong>{node.label}{pinned?' · Pin':''}</strong>
        <button className="inspect-btn nodrag" title="Inspect node" aria-label={'Inspect ' + node.label} onClick={()=>inspect(node.id)}>···</button>
      </header>
      {!!(manifest.inputs.length || manifest.outputs.length) && <div className="port-bank">
        <div className="port-column">
          {manifest.inputs.map(p=><div className="port-row input-port" key={p.id}>
            <Handle type="target" position={Position.Left} id={p.id} className={'type-'+p.type}/>
            <button className="port-button nodrag" title={p.type} aria-label={'Connect input '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'input')}>{p.id}</button>
            {p.id!==p.type && <small>{p.type}</small>}
          </div>)}
        </div>
        <div className="port-column outgoing">
          {manifest.outputs.map(p=><div className="port-row output-port" key={p.id}>
            {p.id!==p.type && <small>{p.type}</small>}
            <button className="port-button nodrag" title={p.type} aria-label={'Connect output '+node.label+' '+p.id} onClick={()=>portAction(node.id,p.id,'output')}>{p.id}</button>
            <Handle type="source" position={Position.Right} id={p.id} className={'type-'+p.type}/>
          </div>)}
        </div>
      </div>}
      <div className="node-fields nodrag nowheel">
        {earlier && <div className="partial-label">Earlier run · not executed in this scope</div>}
        {stale && <div className="stale-label">Earlier workflow revision</div>}
        {status==='running' && attempt?.partial && <div className="live-output">
          <small className="partial-label">Streaming · uncommitted</small>
          <div className="monitor-text"><Markdown text={attempt.partial}/></div>
        </div>}
        {attempt?.pinnedFrom && <div className="connected-source">Reused · {attempt.pinnedFrom.runId.slice(0,8)}</div>}
        {manifest.category==='Unresolved' && <div className="status-error">Unsupported {node.type} @ {node.version}</div>}
        {provider && <div className="connected-source">{provider.model} · {provider.endpoint}</div>}
        {!isViewer && manifest.fields.map(f=>f.overriddenBy && connected?.[f.overriddenBy] ?
          <div className="connected-source" key={f.key}>{f.label} · {connected[f.overriddenBy]}</div> :
          f.kind==='json' ? <MessagesEditor key={f.key} value={config[f.key]} onChange={value=>update(node.id,{[f.key]:value})}/> :
          <label key={f.key} className={f.kind==='provider'?'field-row':f.multiline?'field-stack':'field-row'}>
          {f.key!=='text' && <span>{f.label}</span>}
          {f.kind === 'provider' ? <select aria-label={node.label + ' provider'} value={bindings[String(config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
            <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
          </select> : f.multiline ? <textarea aria-label={node.label + ' ' + f.label} rows={isModel?3:4} value={String(config[f.key] ?? '')}
            placeholder={isModel?'Optional system instructions':'Enter text…'} onChange={e=>update(node.id,{[f.key]:e.target.value})} /> :
            <input aria-label={node.label + ' ' + f.label} value={String(config[f.key] ?? '')} onChange={e=>update(node.id,{[f.key]:e.target.value})} />}
        </label>)}
        {manifest.promptField && <button className="node-library" onClick={()=>promptLibrary(node.id)}>Prompt Library</button>}
        {isViewer && <>
          {outputText!==undefined ? <div className="viewer-scroll"><Markdown text={outputText} /></div> :
           preview ? <><small className="partial-label">Partial · uncommitted</small><div className="viewer-scroll"><Markdown text={preview}/></div></> :
             <div className="viewer-placeholder">No output yet</div>}
          {outputText!==undefined && <div className="viewer-actions">
            <button onClick={()=>void navigator.clipboard.writeText(outputText)}>Copy</button>
            <button onClick={()=>downloadText(outputText)}>Download</button>
          </div>}
        </>}
        {!isViewer && <details className="output-disclosure">
          <summary>Output{attempt?.partial ? ' · partial' : status==='running' ? ' · live' : ''}</summary>
          {monitor!==undefined ? <div className="monitor-text"><pre>{monitor}</pre></div> : <div className="viewer-placeholder">No output yet</div>}
        </details>}
      </div>
      {attempt && <details className="status-disclosure nodrag nowheel">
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

function MessagesEditor({value,onChange}:{value:unknown;onChange:(v:unknown)=>void}) {
  const parsed=messagesSchema.safeParse(value);
  const items=parsed.success ? parsed.data : [];
  function move(i:number,offset:number) {
    const next=[...items]; [next[i],next[i+offset]]=[next[i+offset]!,next[i]!];onChange(next);
  }
  return <div className="messages-editor">
    {items.map((m,i)=><div key={i}>
      <select aria-label={'Message '+(i+1)+' role'} value={m.role} onChange={e=>onChange(items.map((x,j)=>j===i?{...x,role:e.target.value}:x))}>
        <option value="user">User</option><option value="assistant">Assistant</option>
      </select>
      <textarea aria-label={'Message '+(i+1)+' content'} value={m.content} onChange={e=>onChange(items.map((x,j)=>j===i?{...x,content:e.target.value}:x))}/>
      <button disabled={!i} onClick={()=>move(i,-1)}>↑</button>
      <button disabled={i===items.length-1} onClick={()=>move(i,1)}>↓</button>
      <button onClick={()=>onChange(items.filter((_,j)=>j!==i))}>Remove</button>
    </div>)}
    <button onClick={()=>onChange([...items,{role:'user',content:''}])}>Add message</button>
  </div>;
}
