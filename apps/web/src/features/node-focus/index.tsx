import {ResearchViewer} from '../../shared/research-viewer.tsx';
import {markdownProposalSchema} from '@circuits/contracts';
import {ArtifactDialog} from '../../shared/markdown-artifacts/index.tsx';
import type {ArtifactSurface} from '../../shared/markdown-artifacts/index.tsx';
import {HumanInteraction} from '../../entities/human-interaction/index.tsx';
import {ContextPreview} from '../../shared/context-preview.tsx';
import {CallMetrics,RequestEvidence} from '../../entities/inference-metrics/index.tsx';
import {projectNode} from '../../shared/node-projection.ts';
import {NodeProvenance} from '../../shared/node-provenance.tsx';
import {useEffect,useRef,useState} from 'react';
import type {FocusTarget} from '../../shared/focus-target.ts';
import type {CircuitNode,HumanAction,Interaction,Manifest,Provider,Run,RunScope,Workflow} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {PresentedFields,ProviderLimits} from '../../shared/config-editors/presentation.tsx';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {Markdown,downloadText} from '../../entities/markdown/index.tsx';
import {api,message} from '../../shared/api.ts';
import {RecordedValues} from './values.tsx';
import {ResultNavigator,ResultComparison} from './history.tsx';
import {PromptLibraryDialog} from '../../shared/prompt-library/index.tsx';
import {supportsModelTools} from '@circuits/contracts';

export function NodeFocus({node,manifest,graph,run,runs,providers,bindings,update,rename,selectProvider,exposeParameters,
  respond,pending,readOnly,onClose,start,canRun,loopRestricted,initialTarget,locate}:{
  node:CircuitNode;manifest:Manifest;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void;
  rename:(id:string,label:string)=>void;exposeParameters:(id:string,ports:string[])=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;pending?:Interaction;readOnly:boolean;
  onClose:()=>void;start:(scope:RunScope)=>void;canRun:boolean;loopRestricted?:boolean;initialTarget?:FocusTarget;
  locate:(id:string)=>void;
}) {
  const [artifactSurface,setArtifactSurface]=useState<ArtifactSurface>();
  const configPane=useRef<HTMLElement>(null);
  const outputPane=useRef<HTMLElement>(null);
  const humanPane=useRef<HTMLDivElement>(null);
  const evidencePane=useRef<HTMLDetailsElement>(null);
  const [selectedRun,setSelectedRun]=useState(run?.id);
  const [follow,setFollow]=useState(false);
  const [selectedAttempt,setSelectedAttempt]=useState<string>();
  const [compare,setCompare]=useState(false);
  const viewed=follow ? runs[0] ?? run : runs.find(r=>r.id===selectedRun) ?? (run?.id===selectedRun?run:undefined);
  const matching=viewed?.attempts.filter(a=>a.nodeId===node.id && a.component?.type===node.type && a.component?.version===node.version) ?? [];
  const attempt=(!follow && selectedAttempt ? matching.find(a=>a.id===selectedAttempt) : undefined) ?? matching.filter(a=>a.request || a.outputs || a.partial!==undefined || a.interaction).at(-1) ?? matching.at(-1);
  const projection=projectNode(graph,node,manifest,attempt);
  const [snapshot,setSnapshot]=useState<{runId:string;config:Record<string,unknown>}>();
  const [error,setError]=useState('');
  const [wide,setWide]=useState(false);
  const [library,setLibrary]=useState(false);
  const isModel=manifest.capabilities.includes('llm');
  const output=attempt?.outputs && Object.values(attempt.outputs).find(v=>v.type==='text');
  const text=typeof output?.value==='string'?output.value:manifest.renderer==='markdown' && typeof attempt?.inputs.text?.[0]?.value==='string'?attempt.inputs.text[0].value:undefined;
  const privateOutput=output?.metadata?.sensitivity==='private' ||
    (manifest.renderer==='markdown' && attempt?.inputs.text?.[0]?.metadata?.sensitivity==='private');
  const display=attempt?.partial ?? text;
  function renderOutput(value:string) {
    const start=value.trimStart()[0];
    if(attempt?.partial===undefined && (start==='{' || start==='[')) try {
      const parsed:unknown=JSON.parse(value);
      if(parsed && typeof parsed==='object') return <pre className="focus-json">{JSON.stringify(parsed,null,2)}</pre>;
    } catch { /* Ordinary text uses the Markdown viewer. */ }
    return <Markdown text={value}/>;
  }
  const pendingHere=pending?.nodeId===node.id && (pending.runId===viewed?.id || initialTarget==='human') && (!selectedAttempt || pending.attemptId===selectedAttempt);
  useEffect(()=>{
    if(!initialTarget) return;
    if(initialTarget==='evidence' && evidencePane.current) {
      evidencePane.current.open=true;
      evidencePane.current.querySelector('summary')?.focus({preventScroll:true});
      evidencePane.current.scrollIntoView({block:'nearest'});
      return;
    }
    const pane=initialTarget==='human' ? humanPane.current ?? configPane.current :
      initialTarget==='output' ? outputPane.current : configPane.current ?? outputPane.current;
    if(!pane) return;
    const target=initialTarget==='editor' || initialTarget==='context' ? pane.querySelector<HTMLElement>('textarea') ?? pane : pane;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'nearest'});
  },[initialTarget,pendingHere]);
  const connected=(port:string|undefined)=>port ? graph.edges.find(e=>e.enabled && e.target===node.id && e.targetPort===port) : undefined;
  async function loadSnapshot() {
    if(!viewed) return;
    try {
      const result=await api<{config:Record<string,unknown>}>('/runs/'+viewed.id+'/nodes/'+node.id+'/config');
      setSnapshot({runId:viewed.id,config:result.config});setError('');
    } catch(e) {setError(message(e));}
  }
  const proposal=node.type==='core.markdown-proposal' && attempt?.status==='succeeded'
    ? markdownProposalSchema.safeParse(attempt.outputs?.proposal?.value) : undefined;
  return <SurfaceDialog title={node.label+' · Node Focus'} fullScreen onClose={()=>library?setLibrary(false):onClose()}>
    {compare ? <ResultComparison runs={runs} initialNode={node.id} initialRun={viewed?.id} close={()=>setCompare(false)}/> : <>
    <div className="focus-toolbar"><span>{attempt?.iteration ? 'Attempt '+attempt.iteration+' · ' : ''}{attempt?.status.replaceAll('_',' ') ?? 'No recorded execution'}{viewed?' · '+viewed.id.slice(0,8):''}</span>
      {!readOnly && <span>Changes autosave</span>}
      {!readOnly && manifest.promptField && <button onClick={()=>setLibrary(true)}>Prompt Library</button>}
      {!readOnly && <details><summary>Component label</summary><label>Label
        <input aria-label="Component label" value={node.label} maxLength={200} onChange={e=>{if(e.target.value.trim()) rename(node.id,e.target.value);}}/></label></details>}
      {loopRestricted && <span>Loop results require a complete workflow run.</span>}
      {!readOnly && canRun && <button onClick={()=>start({mode:'upstream',nodeId:node.id})}>Run through node</button>}
      {isModel && <button onClick={()=>setWide(v=>!v)}>{wide?'Show input':'Widen output'}</button>}
      <label><input type="checkbox" checked={follow} onChange={e=>{setFollow(e.target.checked);if(!e.target.checked) setSelectedRun(viewed?.id);}}/> Follow latest</label>
      <button onClick={()=>setCompare(true)}>Compare results</button>
      {proposal?.success && viewed && <button onClick={()=>setArtifactSurface({kind:'proposal',id:proposal.data.artifactId,
        revision:proposal.data.revision,text:proposal.data.content,origin:{runId:viewed.id}})}>Review Markdown proposal</button>}
    </div>
    {node.type==='core.research-step' && <section className="focus-evidence">
      <h3>Connected research tools</h3>
      <ul>{graph.edges.filter(e=>e.enabled && e.source===node.id && ['search','index'].includes(e.sourcePort)).map(e=>{
        const target=graph.nodes.find(n=>n.id===e.target);
        return <li key={e.id}>{e.sourcePort==='search'?'Web search':'Inspect sources'} → {target?.label ?? e.target} / {e.targetPort}</li>;
      })}</ul>
      <p>{supportsModelTools((providers.find(p=>p.id===bindings[String(node.config.profileAlias)]) ?? providers.find(p=>p.isDefault))?.dialect)
        ? 'Tool calling enabled for this provider dialect. Model support varies.'
        : 'Tool calling is unavailable for this dialect. Select an LM Studio or OpenAI dialect with tool support, or use the Web Research template for manual search.'}</p>
    </section>}
    {isModel && <ContextPreview graph={graph} node={node} providers={providers} bindings={bindings}/>}
    {attempt && !pendingHere && <CallMetrics attempt={attempt} showRequest={false}/>}
    <ResultNavigator runs={runs} nodeId={node.id} runId={viewed?.id} attemptId={attempt?.id} select={r=>{setFollow(false);setSelectedRun(r.run.id);setSelectedAttempt(r.attempt.id);setSnapshot(undefined);}}/>
    {pendingHere && pending && <div className="human-focus-session" ref={humanPane} tabIndex={-1}><HumanInteraction history={matching.flatMap(a=>a.interaction?.action && a.interaction.id!==pending.id?[a.interaction]:[])} key={pending.id} focused interaction={pending} onAction={a=>respond(pending,a)}/></div>}
    {attempt && !pendingHere && <details className="focus-evidence" ref={evidencePane}>
      <summary>Recorded inputs, request and diagnostics</summary>
      <h3>Recorded inputs</h3><RecordedValues values={attempt.inputs}/>
      {(!isModel || wide) && <RequestEvidence key={attempt.id ?? attempt.nodeId} attempt={attempt}/>}
      <details><summary>Provider request and execution evidence</summary>
        <pre>{JSON.stringify({generation:attempt.generation,requestRuntime:attempt.requestRuntime,profileRuntimeLimits:attempt.provider?.runtimeLimits,
          status:attempt.status,error:attempt.error,diagnostic:attempt.diagnostic},null,2)}</pre>
      </details>
    </details>}
    {!pendingHere && <div className={'focus-layout '+(isModel?' model-focus':'')+(wide?' wide-output':'')}>
      {isModel && !wide && <section className="focus-pane"><h2>Recorded input</h2>
        {attempt ? <RecordedValues values={attempt.inputs}/> : <p>No recorded inputs.</p>}
        {attempt?.generation && <details><summary>Resolved generation configuration</summary><pre>{JSON.stringify(attempt.generation,null,2)}</pre></details>}
        {attempt?.request && <RequestEvidence key={attempt.id ?? attempt.nodeId} attempt={attempt}/>}
      </section>}
      {<section className="focus-pane focus-config" ref={configPane} tabIndex={-1}>
        <h2>Current configuration</h2>
        <NodeProvenance projection={projection} locate={locate}/>
        {!manifest.fields.length && <p>No editable configuration. Values come from connected inputs.</p>}
        {manifest.behavior==='human' && manifest.inputs.some(p=>p.id==='spec') && <p>Task and actions come from the connected specification. Visible state fields and progress settings control the display.</p>}
        {!!manifest.parameterPorts?.length && <details className="parameter-exposure">
          <summary>Expose parameter inputs</summary>
          <small>Enable a port to wire a typed source. Removing a port removes its wires.</small>
          <div className="parameter-port-list">{manifest.parameterPorts.map(p=>{
            const enabled=node.exposedInputs?.includes(p.id) ?? false;
            const edge=connected(p.id);
            return <label className="field-row" key={p.id}><input type="checkbox" checked={enabled} disabled={readOnly}
              onChange={e=>exposeParameters(node.id,e.target.checked?[...(node.exposedInputs ?? []),p.id]:(node.exposedInputs ?? []).filter(id=>id!==p.id))}/>
              <span>{p.key} · {p.type.includes('boolean')?'Boolean':'Number'} {edge?'· connected':enabled?'· exposed':'· local'}</span></label>;
          })}</div>
        </details>}
        <PresentedFields node={node} manifest={manifest} provider={connected('model')?undefined:providers.find(p=>p.id===bindings[String(node.config.profileAlias ?? '')])} connected={Object.fromEntries(
          graph.edges.filter(e=>e.enabled && e.target===node.id).map(e=>[e.targetPort,e.source]))} render={f=>{
          const edge=connected(f.overriddenBy);
          if(!edge && f.kind==='text' && f.multiline && !readOnly) return <label className="focus-text-field" key={f.key}>{f.label}
            <textarea aria-label={node.label+' '+f.label} value={String(node.config[f.key] ?? '')} maxLength={f.maxLength} onChange={e=>update(node.id,{[f.key]:e.target.value})}/></label>;
          return <ConfigField key={f.key} node={node} field={f}
            connected={edge ? graph.nodes.find(n=>n.id===edge.source)?.label ?? edge.source : undefined}
            parameterConnections={Object.fromEntries((manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected(p.id)).map(p=>{
              const e=connected(p.id)!;return [p.key,graph.nodes.find(n=>n.id===e.source)?.label ?? e.source];
            }))} providers={providers} bindings={bindings} update={update} selectProvider={selectProvider} readOnly={readOnly}/>;
        }}/>
        {isModel && <ProviderLimits provider={providers.find(p=>p.id===bindings[String(node.config.profileAlias ?? '')])} connected={!!connected('model')}/>}
        {viewed && attempt && <details key={viewed.id} onToggle={e=>{if(e.currentTarget.open && snapshot?.runId!==viewed.id) void loadSnapshot();}}>
          <summary>Configuration recorded for this run</summary>{error && <p role="alert">{error}</p>}
          {snapshot?.runId===viewed.id && <pre>{JSON.stringify(snapshot.config,null,2)}</pre>}</details>}
      </section>}
      {initialTarget==='context' && !manifest.fields.length && <section className="focus-pane focus-config" ref={configPane} tabIndex={-1}>
        <h2>Context</h2>{attempt ? <RecordedValues values={attempt.inputs}/> : <p>No recorded context yet.</p>}
      </section>}
      {(isModel || manifest.renderer==='markdown' || !!attempt || initialTarget==='output') && <section className="focus-pane focus-output" ref={outputPane} tabIndex={-1}>
        <h2>{manifest.renderer==='markdown'?'Report':'Output'}</h2>
        <p className="result-state">{attempt?.partial!==undefined?'Uncommitted · '+attempt.status:text!==undefined?'Committed artifact':attempt?.outputs?'Committed structured artifact':'No committed text'}</p>
        {attempt?.error && <p className="status-error">{attempt.error}</p>}
        {attempt?.rawResponse!==undefined && <details><summary>Original structured response</summary><pre>{attempt.rawResponse}</pre></details>}
        {display!==undefined && (privateOutput ? <details><summary>Private output · reveal</summary>{renderOutput(display)}</details> :
          <><div className="focus-reading">{renderOutput(display)}</div><div className="viewer-actions">
            <button onClick={()=>void navigator.clipboard.writeText(display)}>Copy</button>
            <button onClick={()=>downloadText(display)}>Download</button></div></>)}
        {attempt && <ResearchViewer run={viewed} nodeId={node.id}/>}
        {attempt && display===undefined && <RecordedValues values={Object.fromEntries(Object.entries(attempt.outputs ?? {}).map(([k,v])=>[k,[v]]))}/>}
      </section>}
    </div>}
    {library && <PromptLibraryDialog initial={String(node.config[manifest.promptField ?? ''] ?? '')}
      onClose={()=>setLibrary(false)} onLoad={text=>{update(node.id,{[manifest.promptField!]:text});setLibrary(false);}}/>}
    </>}
    {artifactSurface?.kind==='proposal' && <ArtifactDialog surface={artifactSurface} chatId="" preferences={{excluded:[],knowledge:[]}}
      change={()=>{}} close={()=>setArtifactSurface(undefined)} openSource={()=>{}}/>}
  </SurfaceDialog>;
}

export {ConversationFocus} from './conversation-focus.tsx';
export {createConversationActions} from './conversation-actions.ts';
