import '../../shared/node-provenance.css';
import { createContext, useContext, useEffect, useRef } from 'react';
import { Handle, Position, NodeResizer, useUpdateNodeInternals } from '@xyflow/react';
import type { NodeProps, Node } from '@xyflow/react';
import type { Attempt, CircuitNode, Manifest, NodeStatus, Provider, HumanAction, Interaction } from '@circuits/contracts';

import {KnowledgeSourceField} from '../../shared/knowledge-source/index.tsx';
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import { Markdown, downloadText } from '../../entities/markdown/index.tsx';
import {GenerationEditor,generationSummary} from '../../shared/config-editors/generation.tsx';
import {TypedField,NumberSlider} from '../../shared/config-editors/typed.tsx';
import {MessagesEditor,DocumentsEditor} from '../../shared/config-editors/index.tsx';
import {useSemanticZoom} from '../../shared/semantic-zoom/index.ts';
import type {FocusTarget} from '../../shared/focus-target.ts';
import {componentAccent,portClass,portHelp,compactTypeLabel} from '../../shared/component-presentation/index.ts';

export type CircuitFlowNode = Node<{node:CircuitNode; manifest:Manifest; attempt?:Attempt; preview?:string; connected?:Record<string,string>; pinned?:boolean; earlier?:boolean; executionStatus?:NodeStatus; stale?:boolean; canRespond?:boolean; readOnly?:boolean; connectedOutputs?:string[]; loopSummary?:string}, 'circuit'>;
export const NodeControls = createContext<{
  update:(id:string, config:Record<string,unknown>)=>void; resize:(id:string,size:{width:number;height:number})=>void;
  inspect:(id:string)=>void; focus:(id:string,target?:FocusTarget)=>void; providers:Provider[]; bindings:Record<string,string>;
  selectProvider:(nodeId:string,field:string,providerId:string)=>void;
  portAction:(nodeId:string,port:string,direction:'input'|'output')=>void;
  configs:Record<string,Record<string,unknown>>;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;
  promptLibrary:(nodeId:string)=>void;
  ordered:Record<string,{id:string;label:string;enabled:boolean}[]>;
  reorder:(nodeId:string,edgeId:string,offset:number)=>void;
}>({ update:()=>{}, resize:()=>{}, inspect:()=>{}, focus:()=>{}, providers:[], bindings:{}, selectProvider:()=>{}, portAction:()=>{}, configs:{},respond:async()=>{},promptLibrary:()=>{},ordered:{},reorder:()=>{} });

export const NODE_MIN={width:230,height:150};
export function defaultNodeWidth(manifest:Manifest) {
  return manifest.behavior==='human' ? 340 : manifest.renderer==='markdown' ? 340 : manifest.capabilities.includes('llm') ? 300 : 260;
}
export function defaultNodeHeight(manifest:Manifest) {
  const rows=Math.max(manifest.inputs.length,manifest.outputs.length);
  const body=manifest.behavior==='human' ? 280 : manifest.capabilities.includes('llm') ? 210 :
    manifest.renderer==='markdown' ? 170 : 180;
  return Math.min(1000,Math.max(NODE_MIN.height,32+rows*18+body+22));
}
export function nodeDimensions(manifest:Manifest,size?:CircuitNode['size']) {
  const rows=Math.max(manifest.inputs.length,manifest.outputs.length);
  return {width:size?.width ?? defaultNodeWidth(manifest),
    height:Math.max(size?.height ?? defaultNodeHeight(manifest),32+rows*12+22+22+12+24)};
}

export function CircuitCard({data,selected}: NodeProps<CircuitFlowNode>) {
  const {node,manifest,attempt,preview,connected,pinned,earlier,executionStatus,stale}=data;
  const {overview,detailed}=useSemanticZoom();
  const updateInternals=useUpdateNodeInternals();
  const short=nodeDimensions(manifest,node.size).height<=220;
  useEffect(()=>{updateInternals(node.id);},[node.id,short,manifest.inputs.length,manifest.outputs.length,updateInternals]);
  const {update,resize,inspect,focus,providers,configs,bindings,selectProvider,portAction,promptLibrary,ordered,reorder,respond}=useContext(NodeControls);
  const config=configs[node.id] ?? node.config;
  const isViewer=manifest.renderer==='markdown';
  const isConversation=manifest.renderer==='conversation';
  const isModel=manifest.capabilities.includes('llm');
  const textSource=!manifest.inputs.length && manifest.fields.length===1 && manifest.fields[0]?.kind==='text' && manifest.fields[0]?.multiline;
  const isContext=manifest.fields.some(f=>f.kind==='documents') ||
    [...manifest.inputs,...manifest.outputs].some(p=>p.type==='context');
  const target:FocusTarget=manifest.behavior==='human'?'human':isModel || isViewer || isConversation?'output':isContext?'context':manifest.fields.length?'editor':'output';
  const expandLabel=target==='human' && attempt?.interaction?.request.specification?'Open interaction':target==='human'?(attempt?.interaction?.request.mode ?? config.mode)==='response'?'Answer question':'Review proposal':
    isConversation?'Open conversation':target==='context'?'Open context':isModel?'Read response':target==='output'?'Expand output':'Expand editor';
  const accent=manifest.behavior==='human'?'human':isViewer?'display':isModel?'inference':'source';
  const status=executionStatus ?? attempt?.status ?? 'idle';
  const artifact=attempt?.status==='succeeded' || attempt?.pinnedFrom
    ? (isViewer ? attempt.inputs.text?.[0] : Object.values(attempt.outputs ?? {})[0]) : undefined;
  const output=artifact?.metadata?.sensitivity==='private' ? undefined : artifact?.value;
  const outputText=typeof output==='string'?output:undefined;
  const partial=attempt?.partial ?? (isViewer?preview:undefined);
  const structured=output!==undefined && typeof output!=='string';
  const resultLabel=partial!==undefined ? status==='failed' ? 'Failed · uncommitted' : 'Partial · uncommitted' :
    stale || earlier ? 'Historical · committed' : pinned ? 'Reused · committed' : 'Committed';
  const elapsed=attempt?.startedAt && attempt.endedAt ?
    ((Date.parse(attempt.endedAt)-Date.parse(attempt.startedAt))/1000).toFixed(2)+'s' : '—';
  const providerField=manifest.fields.find(f=>f.kind==='provider' && !f.overriddenBy);
  const provider=providerField && providers.find(p=>p.id===bindings[String(config[providerField.key] ?? '')]);

  function fieldControl(f:Manifest['fields'][number],fallback=false) {
    const change=(value:unknown)=>update(node.id,{[f.key]:value});
    if(!fallback && f.overriddenBy && connected?.[f.overriddenBy] && f.kind!=='sampling' && f.kind!=='inference')
      return <div key={f.key} className="connected-source">{f.label} · {connected[f.overriddenBy]} · connected
        <details><summary>Saved local fallback</summary>{fieldControl(f,true)}</details></div>;
    if(f.kind==='sampling' || f.kind==='inference') return <details key={f.key} className="model-config">
      <summary>{f.label} · {f.overriddenBy && connected?.[f.overriddenBy] ? 'Connected · local fallback' : generationSummary(config[f.key],Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected?.[p.id]).map(p=>[p.key,connected![p.id]!])))}</summary>
      <GenerationEditor kind={f.kind} value={config[f.key]} onChange={change}
        groupConnected={f.overriddenBy?connected?.[f.overriddenBy]:undefined}
        connected={Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected?.[p.id]).map(p=>[p.key,connected![p.id]!]))}/></details>;
    if(f.kind==='number' || f.kind==='boolean') return <TypedField key={f.key} node={{...node,config}} field={f} value={config[f.key]} change={change}/>;
    if(f.kind==='profile-source' || f.kind==='file-source' || f.kind==='profile-target') return <details key={f.key} className="model-config">
      <summary>{f.label} · {config.profileId || config.fileId ? 'Selected' : 'Unbound'}</summary>
      <KnowledgeSourceField kind={f.kind==='profile-target'?'target':f.kind==='profile-source'?'profile':'file'} config={config} onChange={patch=>update(node.id,patch)}/>
    </details>;
    if(f.kind==='documents') return <DocumentsEditor key={f.key} inline value={config[f.key]} onChange={change}/>;
    if(f.kind==='json') return <MessagesEditor key={f.key} inline value={config[f.key]} onChange={change}/>;
    if(f.kind==='provider') return <label className="field-row" key={f.key}><span>{f.label}</span>
      <select aria-label={node.label+' provider'} value={bindings[String(config[f.key] ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
        <option value="">Select provider</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
      </select></label>;
    if(f.kind==='mode' || f.kind==='sensitivity') return <label className="field-row" key={f.key}><span>{f.label}</span>
      <select aria-label={node.label+' '+f.label} value={String(config[f.key] ?? '')} onChange={e=>change(e.target.value)}>
        {(f.options ?? ['normal','private']).map(v=><option key={v}>{v}</option>)}</select></label>;
    return <label className="field-stack" key={f.key}><span>{f.label}</span>
      {f.multiline ? <textarea aria-label={node.label+' '+f.label} maxLength={f.maxLength} value={String(config[f.key] ?? '')}
        onChange={e=>change(e.target.value)}/> : <input aria-label={node.label+' '+f.label} value={String(config[f.key] ?? '')} onChange={e=>change(e.target.value)}/>}
    </label>;
  }
  const textField=manifest.fields[0];
  const showResult=isModel || isViewer;
  const resultText=partial ?? outputText;
  return <>
    <NodeResizer isVisible={selected && !data.readOnly} minWidth={NODE_MIN.width} minHeight={Math.max(NODE_MIN.height,32+Math.max(manifest.inputs.length,manifest.outputs.length)*12+80)} maxWidth={1000} maxHeight={1000}
      onResizeEnd={(_,p)=>resize(node.id,{width:p.width,height:p.height})}/>
    <article data-category={manifest.category.toLowerCase()} data-accent={componentAccent(manifest)} data-detail={detailed?'detailed':'standard'} data-short={short} data-readonly={!!data.readOnly} className={['circuit-card',accent,status,selected?'selected':'',overview?'overview-node':''].join(' ')}>
      {overview && <div className="overview-identity" aria-hidden="true"><strong>{node.label}</strong>
        <span>{manifest.category}</span><small>{status.replaceAll('_',' ')}</small></div>}
      <header className="node-header" onDoubleClick={e=>{e.stopPropagation();focus(node.id);}}>
        <span className={'state-dot '+status} title={status} role="img" aria-label={'Status: '+status}/>
        <strong title={node.label}>{node.label}</strong>
        <button className="inspect-btn nodrag" title="Inspect node" aria-label={'Inspect '+node.label} onDoubleClick={e=>e.stopPropagation()}
          onClick={e=>{e.stopPropagation();inspect(node.id);}}>···</button>
      </header>
      {!!(manifest.inputs.length || manifest.outputs.length) && <div className="port-bank">
        <div className="port-column">{manifest.inputs.map(p=><div className={'port-row input-port '+portClass(p.type)+' '+(connected?.[p.id]?'port-connected':'')} key={p.id}>
          <Handle type="target" position={Position.Left} id={p.id} className={portClass(p.type)}/>
          <button disabled={data.readOnly} className="port-button nodrag" title={portHelp(p,'input',p.id.startsWith('param.'))} aria-label={'Connect input '+node.label+' '+p.id}
            onClick={()=>portAction(node.id,p.id,'input')}>{p.id.startsWith('param.')?p.id.slice(6):p.id}</button>{p.id!==p.type && <small>{compactTypeLabel(p.type)}</small>}
        </div>)}</div>
        <div className="port-column outgoing">{manifest.outputs.map(p=><div className={'port-row output-port '+portClass(p.type)+' '+(data.connectedOutputs?.includes(p.id)?'port-connected':'')} key={p.id}>
          {p.id!==p.type && <small>{compactTypeLabel(p.type)}</small>}
          <button disabled={data.readOnly} className="port-button nodrag" title={portHelp(p,'output')} aria-label={'Connect output '+node.label+' '+p.id}
            onClick={()=>portAction(node.id,p.id,'output')}>{p.id}</button>
          <Handle type="source" position={Position.Right} id={p.id} className={portClass(p.type)}/>
        </div>)}</div>
      </div>}
      <div className="card-content nodrag nowheel">
        <div className="card-primary">
          {overview && !data.readOnly && <div className="overview-summary">
            {(stale || earlier || pinned) && <small>{earlier?'Earlier run':stale?'Earlier revision':'Reused'}</small>}
            {node.type==='core.number' || node.type==='core.boolean' ? String(config.value) :
                node.type==='core.sampling' || node.type==='core.inference-settings' ? generationSummary(config.settings,Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>connected?.[p.id]).map(p=>[p.key,connected![p.id]!]))) :
                textSource ? String(config[textField?.key ?? ''] ?? '').slice(0,160) || 'Empty editor' :
              showResult ? (resultText?.slice(0,160) ?? 'No result yet') :
                manifest.behavior==='human' ? status.replaceAll('_',' ') : manifest.description}
          </div>}
          {(stale || earlier || pinned) && <div className="card-notice">{earlier?'Earlier run · outside this scope':stale?'Earlier workflow revision':'Reused · '+(attempt?.pinnedFrom?.runId.slice(0,8) ?? 'pin')}</div>}
          {manifest.category==='Unresolved' && <p className="status-error">Unsupported {node.type} @ {node.version}. Register the reviewed component and restart, or remove this node.</p>}
          {attempt?.error && <p className="status-error">{attempt.error}</p>}
          {!showResult && partial!==undefined && status==='running' && <div className="monitor-text"><small>Streaming · uncommitted</small><pre>{partial}</pre></div>}
          {!showResult && !textSource && !manifest.fields.length && !data.readOnly &&
            <div className="card-purpose"><p>{manifest.description}</p>
              {manifest.loopState && <><p>Initial · {connected?.initial ?? 'Missing input'}</p>
                {data.loopSummary && <p>{data.loopSummary}</p>}</>}
            </div>}
          {manifest.behavior==='human' && manifest.inputs.some(p=>p.id==='spec') && status==='idle' &&
            <p className="card-purpose">Task and actions from specification</p>}
          {textSource && textField && (data.readOnly ?
            <div className="card-text-read">{String(config[textField.key] ?? '')}</div> :
            <textarea className="card-text-editor" aria-label={node.label+' '+textField.label} maxLength={textField.maxLength}
              value={String(config[textField.key] ?? '')} onChange={e=>update(node.id,{[textField.key]:e.target.value})}/>)}
          {showResult && <>
            <div className={'card-caption'+(partial!==undefined?' partial-label':'')}>{resultText!==undefined || structured?resultLabel:status==='failed'?'Failed':status==='running'?'Streaming':'No result yet'}</div>
            {data.readOnly && partial!==undefined ? <StreamingPreview text={partial}/> :
              resultText!==undefined ? <div className={(isViewer?'viewer-scroll ':'')+'card-markdown'+(partial!==undefined?' live-output':'')}><Markdown text={resultText}/></div> :
              structured ? <div className="card-structured"><small>Structured result</small><pre>{JSON.stringify(output,null,2).slice(0,2000)}</pre></div> :
              <div className="card-empty">{artifact?.metadata?.sensitivity==='private'?'Private output':status==='running'?'Awaiting response':isViewer?'No output yet':'Run to produce a response'}</div>}
          </>}
          {(node.type==='core.number' || node.type==='core.boolean') && !data.readOnly && <>
            {manifest.fields.filter(f=>f.key==='value').map(f=>fieldControl(f))}
            {node.type==='core.number' && <NumberSlider node={{...node,config}} change={v=>update(node.id,{value:v})}/>}
            <details className="model-config"><summary>Control range</summary>{manifest.fields.filter(f=>f.key!=='value').map(f=>fieldControl(f))}</details>
          </>}
          {!textSource && !showResult && manifest.behavior!=='human' && !data.readOnly && node.type!=='core.number' && node.type!=='core.boolean' && manifest.fields.map(f=>fieldControl(f))}
          {manifest.behavior==='human' && data.canRespond && attempt?.interaction &&
            <HumanInteraction key={attempt.interaction.id} inline interaction={attempt.interaction} onAction={a=>respond(attempt.interaction!,a)}/>}
          {manifest.behavior==='human' && !data.canRespond && status==='waiting_for_human' && attempt?.interaction &&
            <div className="card-human-preview"><small>{attempt.interaction.request.mode==='response'?'Question':'Proposal'}</small>
              <Markdown text={attempt.interaction.request.profileReview ? 'Open profile review in Operator Dock.' : attempt.interaction.request.specification?.task ?? (typeof attempt.interaction.request.value.value==='string' ? attempt.interaction.request.value.value :
                JSON.stringify(attempt.interaction.request.value.value,null,2))}/></div>}
          {manifest.behavior==='human' && !data.canRespond && status==='waiting_for_human' && <p>Waiting for human input</p>}
          {!showResult && status==='failed' && attempt?.partial && <div className="monitor-text"><small>Failed · partial</small><pre>{attempt.partial}</pre></div>}
          {data.readOnly && !textSource && !showResult && output!==undefined &&
            <div className="card-text-read">{typeof output==='string'?output:JSON.stringify(output,null,2)}</div>}
        </div>
        <button className="card-expand nodrag" title={expandLabel} aria-label={expandLabel}
          onClick={e=>{e.stopPropagation();focus(node.id,target);}}>
          <span aria-hidden="true">↗</span><span className="card-expand-label">{expandLabel}</span>
        </button>
        <div className="card-secondary">
          {!data.readOnly && isModel && manifest.fields.filter(f=>f.kind==='provider').map(f=>fieldControl(f))}
          {!data.readOnly && isModel && manifest.fields.filter(f=>f.kind!=='provider').map(f=>
            f.kind==='sampling' || f.kind==='inference' ? fieldControl(f) : <details className="model-config" key={f.key}><summary>{f.label}</summary>{fieldControl(f)}</details>)}
          {!data.readOnly && textSource && manifest.promptField && <button onClick={()=>promptLibrary(node.id)}>Prompt Library</button>}
          {!data.readOnly && manifest.orderedInputs && <div className="order-list"><small>Source order</small>
            {(ordered[node.id] ?? []).map((e,i,list)=><div className="order-row" key={e.id}>
              <span>{e.label}{e.enabled?'':' · disabled'}</span>
              <button disabled={!i} aria-label={'Move '+e.label+' up'} onClick={()=>reorder(node.id,e.id,-1)}>↑</button>
              <button disabled={i===list.length-1} aria-label={'Move '+e.label+' down'} onClick={()=>reorder(node.id,e.id,1)}>↓</button>
            </div>)}</div>}
          {isViewer && resultText!==undefined && <div className="viewer-actions">
            <button onClick={()=>void navigator.clipboard.writeText(resultText)}>Copy</button>
            <button onClick={()=>downloadText(resultText)}>Download</button></div>}
          {attempt?.interaction?.action && !data.readOnly && <details className="output-disclosure">
            <summary>Human decision · {attempt.interaction.action.action}</summary>
            <div className="monitor-text"><pre>{JSON.stringify(attempt.interaction,null,2)}</pre></div></details>}
          {attempt && !data.readOnly && (isModel || !textSource || stale || earlier) && output!==undefined &&
            !isViewer &&
            <details className="output-disclosure"><summary>Output details</summary><div className="monitor-text"><pre>{typeof output==='string'?output:JSON.stringify(output,null,2)}</pre></div></details>}
          {attempt && !data.readOnly && <details className="status-disclosure"><summary>Execution details</summary>
            <div className="status-details"><div><span>Elapsed</span><code>{elapsed}</code></div>
              {isModel && <div><span>Total tokens</span><code>{attempt.usage?.total_tokens ?? 'Unknown'}</code></div>}
              <button onClick={()=>inspect(node.id)}>Inspect</button></div></details>}
        </div>
      </div>
      <footer className="card-status"><span>{status.replaceAll('_',' ')}</span>
        {attempt?.interaction?.action && <span>{attempt.interaction.action.action}</span>}
        {provider && <span title={provider.model}>{provider.model}</span>}{pinned && <span>Pin</span>}</footer>
    </article>
  </>;
}

function StreamingPreview({text}:{text:string}) {
  const ref=useRef<HTMLPreElement>(null);
  useEffect(()=>{if(ref.current) ref.current.scrollTop=ref.current.scrollHeight;},[text]);
  return <div className="monitor-stream"><pre ref={ref}>{text.slice(-1200)}</pre></div>;
}
