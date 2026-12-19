import {ChatTransferDialog} from './chat-transfer.tsx';
import type {ChatMaterial} from '@circuits/contracts';
import {ContextPreview} from '../../shared/context-preview.tsx';
import {CallMetrics,RequestEvidence} from '../../entities/inference-metrics/index.tsx';
import {ConversationView,conversationProjection} from '../../entities/conversation/index.tsx';
import type {ConversationEdit} from '../../entities/conversation/index.tsx';
import {useEffect,useRef,useState} from 'react';
import type {FocusTarget} from '../../shared/focus-target.ts';
import type {CircuitNode,HumanAction,Interaction,LiveReasoning,Manifest,Provider,Run,RunScope,Workflow} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {PresentedFields,ProviderLimits} from '../../shared/config-editors/presentation.tsx';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {Markdown,downloadText} from '../../entities/markdown/index.tsx';
import {HumanInteraction,isConversationComposerSpec} from '../../entities/human-interaction/index.tsx';
import {api,message} from '../../shared/api.ts';
import {RecordedValues} from './values.tsx';
import {ResultNavigator,ResultComparison} from './history.tsx';
import {PromptLibraryDialog} from '../../shared/prompt-library/index.tsx';

import {isConventionalChat} from '@circuits/contracts';
import {DailyChatComposer} from './daily-chat-composer.tsx';
import {useChatPreferences} from './chat-context-controls.tsx';
import type {ChatPreferences} from './chat-context-controls.tsx';
export type {ChatPreferences} from './chat-context-controls.tsx';

export function NodeFocus({node,manifest,graph,run,runs,providers,bindings,update,rename,selectProvider,exposeParameters,respond,pending,readOnly,onClose,start,canRun,loopRestricted,initialTarget,startWorkflow,stopWorkflow,canStartWorkflow,canStopWorkflow,conversationSession,selectConversationSession,locate,activeRunId,chatKey,chatOnly,sendConversation,openModels,selectChatProvider,liveReasoning,openChat,chatRefresh}:{
  node:CircuitNode;manifest:Manifest;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void;
  rename:(id:string,label:string)=>void;exposeParameters:(id:string,ports:string[])=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;pending?:Interaction;readOnly:boolean;
  onClose:()=>void;start:(scope:RunScope)=>void;canRun:boolean;loopRestricted?:boolean;initialTarget?:FocusTarget;
  startWorkflow:()=>void;stopWorkflow:()=>void;canStartWorkflow:boolean;canStopWorkflow:boolean;
  conversationSession?:string;selectConversationSession:(id:string)=>void;locate:(id:string)=>void;activeRunId?:string
  chatKey:string;chatOnly?:boolean;sendConversation:(text:string,source?:string,retry?:boolean,context?:ChatPreferences,editId?:string)=>Promise<void>;openModels:()=>void;
  selectChatProvider:(id?:string)=>Promise<void>
  openChat:(id:string)=>void;chatRefresh?:number;
  liveReasoning?:LiveReasoning
}) {
  const configPane=useRef<HTMLElement>(null);
  const [contextHost,setContextHost]=useState<HTMLElement|null>(null);
  const [editing,setEditing]=useState<ConversationEdit>();
  const outputPane=useRef<HTMLElement>(null);
  const humanPane=useRef<HTMLDivElement>(null);
  const evidencePane=useRef<HTMLDetailsElement>(null);
  const [selectedRun,setSelectedRun]=useState(conversationSession ?? run?.id);
  const conventional=manifest.renderer==='conversation' && isConventionalChat(graph) && node.id==='viewer' &&
    (!!chatOnly || !run || !!run.scope?.chatTurn);
  const [follow,setFollow]=useState(conventional && !conversationSession);
  const [selectedAttempt,setSelectedAttempt]=useState<string>();
  const [compare,setCompare]=useState(false);
  const viewed=follow ? runs[0] ?? run : runs.find(r=>r.id===selectedRun) ?? (run?.id===selectedRun?run:undefined);
  const matching=viewed?.attempts.filter(a=>a.nodeId===node.id && a.component?.type===node.type && a.component?.version===node.version) ?? [];
  const attempt=(!follow && selectedAttempt ? matching.find(a=>a.id===selectedAttempt) : undefined) ?? matching.filter(a=>a.request || a.outputs || a.partial!==undefined || a.interaction).at(-1) ?? matching.at(-1);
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
  const scrollRef=useRef<HTMLDivElement>(null);
  const scrollContent=useRef<HTMLDivElement>(null);
  const following=useRef(true);
  const [jumpVisible,setJumpVisible]=useState(false);
  const conversationRun=follow ? runs[0] ?? run : viewed ?? run;
  const [material,setMaterial]=useState<{key:string;data:ChatMaterial}>();
  const [transfer,setTransfer]=useState<{kind:'transfer'|'return';eventId?:string}>();
  const [selecting,setSelecting]=useState(false),[selectedIds,setSelectedIds]=useState<string[]>([]);
  const [fragmentEdits,setFragmentEdits]=useState<Record<string,string>>({});
  const transferButton=useRef<HTMLButtonElement>(null),branchBusy=useRef(false);
  const [branchOpening,setBranchOpening]=useState(false);
  const [chatError,setChatError]=useState('');
  function cancelSelection() {
    setTransfer(undefined);setSelecting(false);setSelectedIds([]);setFragmentEdits({});
    requestAnimationFrame(()=>transferButton.current?.focus());
  }
  function beginSelection() {
    following.current=false;setJumpVisible(false);setSelectedIds([]);setFragmentEdits({});setSelecting(true);
  }
  function toggleSelected(id:string) {
    setSelectedIds(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
  }
  const materialKey=chatKey+'/'+(conversationRun?.id ?? '')+'/'+(chatRefresh ?? 0);
  const readyMaterial=material?.key===materialKey?material.data:undefined;
  useEffect(()=>{
    if(!conventional || conversationRun && (!conversationRun.scope?.chatTurn || ['queued','running','waiting_for_human'].includes(conversationRun.status))) return;
    let active=true;
    void api<ChatMaterial>('/chats/'+chatKey+'/material'+(conversationRun?'?runId='+encodeURIComponent(conversationRun.id):''))
      .then(data=>{if(active) setMaterial({key:materialKey,data});})
      .catch(e=>{if(active) setChatError(message(e));});
    return ()=>{active=false;};
  },[conventional,chatKey,conversationRun?.id,conversationRun?.status,materialKey]);
  const chatContext=useChatPreferences(chatKey,conversationRun,readyMaterial?.state.events.filter(e=>e.contextExcluded).map(e=>e.id));
  useEffect(()=>{
    if(manifest.renderer!=='conversation') return;
    following.current=true;setJumpVisible(false);
    const el=scrollRef.current, content=scrollContent.current;
    if(!el || !content) return;
    const observer=new ResizeObserver(()=>{if(following.current) el.scrollTop=el.scrollHeight;});
    observer.observe(content);
    return ()=>observer.disconnect();
  },[manifest.renderer,conversationRun?.id]);
  useEffect(()=>{
    if(follow && conversationRun?.id) selectConversationSession(conversationRun.id);
  },[follow,conversationRun?.id,selectConversationSession]);
  if(manifest.renderer==='conversation') {
    const currentPending=conversationRun?.status==='waiting_for_human' && pending && pending.runId===conversationRun.id ? pending : undefined;
    const viewingActive=canStopWorkflow && conversationRun?.id===activeRunId;
    const composingWhileRunning=viewingActive && !currentPending && conversationRun?.status==='running'
      ? conversationRun.attempts.findLast(a=>a.interaction?.action?.action==='choose' &&
        a.interaction.action.id==='send' && isConversationComposerSpec(a.interaction.request.specification))?.interaction : undefined;
    return <section className={'conversation-surface'+(conventional?' chat-workspace-surface':'')} role="dialog" aria-modal="false" aria-label={node.label+' · Conversation'}
      onKeyDown={e=>{
        if(!selecting || transfer) return;
        if(e.key==='Escape') {e.preventDefault();cancelSelection();}
        if((e.metaKey || e.ctrlKey) && e.key==='Enter' && selectedIds.length) {e.preventDefault();setTransfer({kind:'transfer'});}
      }}>
      <div className="conversation-workspace">
        <header className="conversation-toolbar">
          <button onClick={onClose}>{chatOnly?'Close chat':'Back to graph'}</button>
          <h2 title={node.label==='Conversation Viewer'?graph.name:node.label}>{node.label==='Conversation Viewer'?graph.name:node.label}</h2>
          {!chatOnly && <label>Session <select aria-label="Conversation session" value={conversationRun?.id ?? ''} onChange={e=>{
            setFollow(false);setSelectedRun(e.target.value);selectConversationSession(e.target.value);
          }}>
            <option value="" disabled>No session</option>
            {runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleString()} · {r.status.replaceAll('_',' ')}</option>)}
          </select></label>}
          {conventional && <button onClick={openModels}>Models</button>}
          {conventional && !selecting && <button ref={transferButton} disabled={!readyMaterial?.state.events.length || viewingActive || readOnly} onClick={beginSelection}>Transfer context</button>}
          {conventional && !chatOnly && !run && !canStopWorkflow && <button className="primary" disabled={!canStartWorkflow || readOnly}
            onClick={()=>{setFollow(true);startWorkflow();}}>Run workflow</button>}
          {!conventional && !canStopWorkflow && <button className="primary" disabled={!canStartWorkflow || readOnly} onClick={()=>{setFollow(true);startWorkflow();}}>Run workflow</button>}
          {viewingActive && !chatOnly && (!composingWhileRunning || conventional) && <button className="stop" onClick={stopWorkflow}>{conventional?'Stop':'Stop run'}</button>}
        </header>
        {conventional && readyMaterial?.parent && <div className="chat-lineage">
          <span>Branch from</span>
          <button className="parent-chat-link" aria-label="Open parent chat" title={readyMaterial.parent.name} onClick={()=>openChat(readyMaterial.parent!.chatId)}>
            <span>{readyMaterial.parent.name}</span><small>{readyMaterial.parent.sequence?' · message '+readyMaterial.parent.sequence:''}</small>
          </button>
          <details className="chat-lineage-details"><summary>Details</summary>
            <dl><dt>Source chat ID</dt><dd>{readyMaterial.parent.chatId}</dd>
              <dt>Message ID</dt><dd>{readyMaterial.parent.eventId}</dd>
              {readyMaterial.parent.runId && <><dt>Run ID</dt><dd>{readyMaterial.parent.runId}</dd></>}</dl>
          </details>
        </div>}
        {selecting && <div className="chat-selection-bar">
          <strong role="status">{selectedIds.length} selected</strong><span>Select messages in the history</span>
          <button onClick={cancelSelection}>Cancel</button>
          <button className="primary" disabled={!selectedIds.length} onClick={()=>setTransfer({kind:'transfer'})}>Continue</button>
        </div>}
        {branchOpening && <p role="status">Opening branch…</p>}
        {chatError && <p role="alert">{chatError}</p>}
        <div className="conversation-scroll-wrap">
          <div className="conversation-scroll" ref={scrollRef} onScroll={e=>{
            if(selecting) return;
            const el=e.currentTarget;
            following.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;
            setJumpVisible(!following.current);
          }}><div ref={scrollContent}><ConversationView graph={graph} run={conversationRun} viewer={node.id} locate={chatOnly?undefined:locate} liveReasoning={liveReasoning}
            material={conventional?readyMaterial:undefined} onOpenSource={openChat}
            selection={selecting?{ids:selectedIds,toggle:toggleSelected}:undefined}
            onBranch={conventional && readyMaterial && !viewingActive && !readOnly && !branchOpening ? id=>{
              if(branchBusy.current) return;
              branchBusy.current=true;setBranchOpening(true);
              setChatError('');
              void api<import('@circuits/contracts').WorkflowRecord>('/chats/'+chatKey+'/create','POST',
                {sourceRunId:conversationRun?.id,mode:'branch',eventIds:[id]})
                .then(r=>openChat(r.id)).catch(e=>setChatError(message(e))).finally(()=>{branchBusy.current=false;setBranchOpening(false);});
            }:undefined}
            onReturn={conventional && readyMaterial?.parent && !viewingActive && !readOnly ? id=>setTransfer({kind:'return',eventId:id}):undefined}
            onEditMessage={conventional && !viewingActive && !readOnly ? setEditing : undefined}
            excluded={conventional?chatContext.prefs.excluded:undefined} onToggleContext={conventional?chatContext.toggle:undefined}
            partialIncluded={chatContext.prefs.partial} onPartialContext={conventional?(id=>chatContext.update({...chatContext.prefs,partial:id})):undefined}/></div></div>
          {jumpVisible && <button className="jump-latest" onClick={()=>{
            following.current=true;setJumpVisible(false);
            if(scrollRef.current) scrollRef.current.scrollTop=scrollRef.current.scrollHeight;
          }}>Jump to latest ↓</button>}
        </div>
        {!conventional && currentPending && <div className="conversation-compose"><HumanInteraction key={currentPending.id} interaction={currentPending} focused
          onAction={a=>{
            if(a.action==='choose' && a.id==='send') {following.current=true;setJumpVisible(false);}
            return respond(currentPending,a);
          }}/></div>}
        {!conventional && composingWhileRunning && <div className="conversation-compose"><HumanInteraction interaction={composingWhileRunning}
          conversationBusy onStop={stopWorkflow} onAction={async()=>{throw new Error('Wait for the next message request');}}/></div>}
        {conventional && !selecting &&
          <div className="conversation-compose"><DailyChatComposer chatKey={chatKey} graph={graph} run={conversationRun} runs={runs} providers={providers} bindings={bindings} context={chatContext} contextHost={contextHost} initialContextOpen={!!chatOnly}
            material={readyMaterial} editing={editing} cancelEdit={()=>setEditing(undefined)} selectProvider={selectChatProvider}
            stop={chatOnly && viewingActive?stopWorkflow:undefined}
            disabled={readOnly || (!currentPending && !canStartWorkflow &&
              !(activeRunId===conversationRun?.id && !!conversationRun && ['succeeded','failed','cancelled','interrupted','limited'].includes(conversationRun.status))) ||
              (!!activeRunId && activeRunId!==conversationRun?.id)}
            end={currentPending?()=>respond(currentPending,{action:'choose',id:'end',values:{}}):undefined}
            send={async(text,retry,editId)=>{
              setFollow(true);
              {
                const partial=conversationRun?.attempts.findLast(a=>a.nodeId==='model-assistant' && !!a.partial);
                const excluded=[...chatContext.prefs.excluded];
                if(partial?.id && conversationRun?.status==='cancelled' && !retry && !editId && chatContext.prefs.partial!==partial.id)
                  excluded.push('partial-'+partial.id);
                const events=conversationProjection(graph,conversationRun,'viewer',readyMaterial && (!conversationRun || readyMaterial.pendingIds.length)?readyMaterial:undefined).state?.events ?? [];
                const index=editId?events.findIndex(e=>e.id===editId):-1;
                const allowed=editId?new Set(events.slice(0,Math.max(0,index)).map(e=>e.id)):undefined;
                const context={...chatContext.prefs,excluded:[...new Set(excluded)].filter(id=>!allowed || allowed.has(id)),...(editId?{partial:undefined}:{})};
                await sendConversation(text,conversationRun?.id,retry,context,editId);
                chatContext.update({...context,partial:undefined});
                if(editId) setEditing(undefined);
              }
            }}/></div>}
      </div>
      {transfer && readyMaterial && <ChatTransferDialog chatId={chatKey} runId={conversationRun?.id} material={readyMaterial}
        selectedIds={selectedIds} edits={fragmentEdits} edit={(id,text)=>setFragmentEdits(old=>({...old,[id]:text}))}
        returnEvent={transfer.kind==='return'?transfer.eventId:undefined} close={()=>setTransfer(undefined)}
        cancel={()=>transfer.kind==='transfer'?cancelSelection():setTransfer(undefined)}
        open={id=>{cancelSelection();openChat(id);}}/>}
      {conventional && <aside className="chat-context-host" ref={setContextHost}/>}
    </section>;
  }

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
    </div>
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
      {manifest.renderer!=='markdown' && !!manifest.fields.length && <section className="focus-pane focus-config" ref={configPane} tabIndex={-1}>
        <h2>{isModel?'Current configuration':'Editable configuration'}</h2>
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
        {node.exposedInputs?.map(id=>{
          const edge=connected(id);
          return edge && <p className="connected-source" key={id}>{id} · connected to {graph.nodes.find(n=>n.id===edge.source)?.label ?? edge.source} · local value is fallback</p>;
        })}
        <PresentedFields node={node} manifest={manifest} provider={connected('model')?undefined:providers.find(p=>p.id===bindings[String(node.config.profileAlias ?? '')])} connected={Object.fromEntries(
          graph.edges.filter(e=>e.enabled && e.target===node.id).map(e=>[e.targetPort,e.source]))} render={f=>{
          const edge=connected(f.overriddenBy);
          if(edge && f.kind!=='sampling' && f.kind!=='inference') return <p className="connected-source" key={f.key}>{f.label} · connected to {graph.nodes.find(n=>n.id===edge.source)?.label ?? edge.source}</p>;
          if(f.kind==='text' && f.multiline && !readOnly) return <label className="focus-text-field" key={f.key}>{f.label}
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
        {attempt && display===undefined && <RecordedValues values={Object.fromEntries(Object.entries(attempt.outputs ?? {}).map(([k,v])=>[k,[v]]))}/>}
      </section>}
    </div>}
    {library && <PromptLibraryDialog initial={String(node.config[manifest.promptField ?? ''] ?? '')}
      onClose={()=>setLibrary(false)} onLoad={text=>{update(node.id,{[manifest.promptField!]:text});setLibrary(false);}}/>}
    </>}
  </SurfaceDialog>;
}
