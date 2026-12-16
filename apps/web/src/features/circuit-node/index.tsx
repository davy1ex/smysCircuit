import { createContext, useContext, useState } from 'react';
import { Handle, Position, NodeResizer } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, NodeStatus, Provider, HumanAction, Interaction } from '@circuits/contracts';
import { messagesSchema, contextConfigSchema, makeContextDocument } from '@circuits/contracts';
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import { Markdown, MarkdownViewer, downloadText } from '../../entities/markdown/index.tsx';
import {TextAreaField} from '../../shared/text-editor/index.tsx';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string; connected?:Record<string,string>; pinned?:boolean; earlier?:boolean; executionStatus?:NodeStatus; stale?:boolean; canRespond?:boolean}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void;
  inspect:(id:string)=>void; providers:Provider[]; bindings:Record<string,string>;
  selectProvider:(nodeId:string,field:string,providerId:string)=>void;
  portAction:(nodeId:string,port:string,direction:'input'|'output')=>void;
  configs:Record<string,Record<string,unknown>>;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  promptLibrary:(nodeId:string)=>void;
  ordered:Record<string,{id:string;label:string;enabled:boolean}[]>;
  reorder:(nodeId:string,edgeId:string,offset:number)=>void;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{},respond:async()=>{},promptLibrary:()=>{},ordered:{},reorder:()=>{} });

export function defaultNodeWidth(manifest:Manifest) {
  return manifest.behavior==='human' ? 340 : manifest.renderer==='markdown' ? 340 : manifest.capabilities.includes('llm') ? 300 : 260;
}

export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview,connected,pinned,earlier,executionStatus,stale} = data;
  const {update,resize,inspect,providers,configs,bindings,selectProvider,portAction,promptLibrary,ordered,reorder,respond} = useContext(NodeControls);
  const config = configs[node.id] ?? node.config;
  const isViewer = manifest.renderer === 'markdown';
  const isModel = manifest.capabilities.includes('llm');
  const accent = manifest.behavior==='human' ? 'human' : isViewer ? 'display' : isModel ? 'inference' : 'source';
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
  const monitor=attempt?.partial ?? outputText ?? (output!==undefined ? JSON.stringify(output,null,2) : undefined);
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
        {data.canRespond && attempt?.interaction && <HumanInteraction key={attempt.interaction.id} interaction={attempt.interaction} onAction={a=>respond(attempt.interaction!,a)}/>}
        {attempt?.interaction?.action && <details className="output-disclosure">
          <summary>Human decision · {attempt.interaction.action.action}</summary>
          <div className="monitor-text"><pre>{JSON.stringify(attempt.interaction,null,2)}</pre></div>
        </details>}
        {!isViewer && manifest.fields.map(f=>f.overriddenBy && connected?.[f.overriddenBy] ?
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
          </select> : f.multiline ? <TextAreaField label={node.label + ' ' + f.label} rows={isModel?3:4} value={String(config[f.key] ?? '')}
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
      <TextAreaField label={'Message '+(i+1)+' content'} value={m.content} onChange={content=>onChange(items.map((x,j)=>j===i?{...x,content}:x))}/>
      <button disabled={!i} onClick={()=>move(i,-1)}>↑</button>
      <button disabled={i===items.length-1} onClick={()=>move(i,1)}>↓</button>
      <button onClick={()=>onChange(items.filter((_,j)=>j!==i))}>Remove</button>
    </div>)}
    <button onClick={()=>onChange([...items,{role:'user',content:''}])}>Add message</button>
  </div>;
}

function DocumentsEditor({value,onChange}:{value:unknown;onChange:(v:unknown)=>void}) {
  const parsed=contextConfigSchema.safeParse({documents:value});
  const docs=parsed.success ? parsed.data.documents : [];
  const [expanded,setExpanded]=useState<Set<string>>(()=>new Set(docs[0]?[docs[0].sourceId]:[]));
  const [resolved,setResolved]=useState<string>();
  const change=(next:typeof docs)=>{setResolved(undefined);onChange(next);};
  function move(i:number,offset:number) {
    const next=[...docs];[next[i],next[i+offset]]=[next[i+offset]!,next[i]!];change(next);
  }
  function toggle(id:string) {
    setExpanded(old=>{const next=new Set(old);if(next.has(id)) next.delete(id);else next.add(id);return next;});
  }
  async function inspect() {
    if(resolved!==undefined) {setResolved(undefined);return;}
    setResolved(JSON.stringify(await Promise.all(docs.map(makeContextDocument)),null,2));
  }
  return <div className="documents-editor">
    {docs.map((d,i)=><div className="document-item" key={d.sourceId}>
      <button className="document-toggle" aria-expanded={expanded.has(d.sourceId)} onClick={()=>toggle(d.sourceId)}>
        {expanded.has(d.sourceId)?'▾':'▸'} {i+1}. {d.label} · {d.sensitivity}
      </button>
      {expanded.has(d.sourceId) && <div className="document-fields">
        <label className="field-stack">Title<input aria-label={'Document '+(i+1)+' title'} value={d.label} maxLength={200}
          onChange={e=>change(docs.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/></label>
        <TextAreaField label={'Document '+(i+1)+' text'} value={d.text}
          onChange={text=>change(docs.map((x,j)=>j===i?{...x,text}:x))}/>
        <label className="field-row">Sensitivity<select aria-label={'Document '+(i+1)+' sensitivity'} value={d.sensitivity}
          onChange={e=>change(docs.map((x,j)=>j===i?{...x,sensitivity:e.target.value as 'normal'|'private'}:x))}>
          <option value="normal">Normal</option><option value="private">Private</option>
        </select></label>
      </div>}
      <div className="document-actions">
        <button aria-label={'Move document '+(i+1)+' up'} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
        <button aria-label={'Move document '+(i+1)+' down'} disabled={i===docs.length-1} onClick={()=>move(i,1)}>↓</button>
        <button aria-label={'Remove document '+(i+1)} onClick={()=>change(docs.filter((_,j)=>j!==i))}>Remove</button>
      </div>
    </div>)}
    <button disabled={docs.length>=200} onClick={()=>{
      const sourceId=crypto.randomUUID();
      change([...docs,{sourceId,label:'Text '+(docs.length+1),text:'',sensitivity:'normal'}]);
      setExpanded(old=>new Set([...old,sourceId]));
    }}>Add Text</button>
    <button onClick={()=>void inspect()}>{resolved===undefined?'Inspect resolved context':'Hide resolved context'}</button>
    {resolved!==undefined && <pre className="monitor-text">{resolved}</pre>}
  </div>;
}
