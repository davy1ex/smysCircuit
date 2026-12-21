import {ResearchViewer} from '../../shared/research-viewer.tsx';
import {DocumentWorkspace} from './document-workspace/index.tsx';
import {markdownProposalSchema} from '@circuits/contracts';
import {ArtifactDialog} from '../../shared/markdown-artifacts/index.tsx';
import type {ArtifactSurface,Pin} from '../../shared/markdown-artifacts/index.tsx';
import {ChatTransferDialog} from './chat-transfer.tsx';
import {CollectionReview,CollectionSources} from '../../shared/chat-collection/collection-review.tsx';
import {useCollection} from '../../shared/chat-collection/context-collection.tsx';
import type {ChatMaterial} from '@circuits/contracts';
import {ContextPreview} from '../../shared/context-preview.tsx';
import {CallMetrics,RequestEvidence} from '../../entities/inference-metrics/index.tsx';
import {projectNode} from '../../shared/node-projection.ts';
import {NodeProvenance} from '../../shared/node-provenance.tsx';
import {ConversationView,conversationProjection} from '../../entities/conversation/index.tsx';
import type {ConversationEdit} from '../../entities/conversation/index.tsx';
import {useEffect,useRef,useState} from 'react';
import type {FocusTarget} from '../../shared/focus-target.ts';
import type {CircuitNode,HumanAction,Interaction,LiveReasonings,Manifest,Provider,Run,RunScope,Workflow} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {PresentedFields,ProviderLimits} from '../../shared/config-editors/presentation.tsx';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {Markdown,downloadText} from '../../entities/markdown/index.tsx';
import {HumanInteraction,isConversationComposerSpec} from '../../entities/human-interaction/index.tsx';
import {api,message} from '../../shared/api.ts';
import {RecordedValues} from './values.tsx';
import {ResultNavigator,ResultComparison} from './history.tsx';
import {PromptLibraryDialog} from '../../shared/prompt-library/index.tsx';
import {supportsModelTools} from '@circuits/contracts';
import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import {DailyChatComposer} from './daily-chat-composer.tsx';
import {useChatPreferences} from './chat-context-controls.tsx';
import type {ChatPreferences} from './chat-context-controls.tsx';
import {ConversationNavigator} from '../../shared/conversation-tree/index.tsx';
import type {ConversationTarget} from '../../shared/conversation-target.ts';
import './conversation-navigation.css';
import {Icon} from '../../shared/icons.tsx';
export type {ChatPreferences} from './chat-context-controls.tsx';

export function NodeFocus({node,manifest,graph,run,runs,providers,bindings,update,rename,selectProvider,exposeParameters,respond,pending,readOnly,onClose,start,canRun,loopRestricted,initialTarget,startWorkflow,stopWorkflow,canStartWorkflow,canStopWorkflow,conversationSession,selectConversationSession,locate,activeRunId,chatKey,chatOnly,sendConversation,openModels,selectChatProvider,liveReasoning,openChat,openSideChat,onChatRenamed,sideMode,sideSubject,chatRefresh,newChat,openChatSource,conversationTarget,conversationName}:{
  node:CircuitNode;manifest:Manifest;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void;
  rename:(id:string,label:string)=>void;exposeParameters:(id:string,ports:string[])=>void;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;pending?:Interaction;readOnly:boolean;
  onClose:()=>void;start:(scope:RunScope)=>void;canRun:boolean;loopRestricted?:boolean;initialTarget?:FocusTarget;
  startWorkflow:()=>void;stopWorkflow:()=>void;canStartWorkflow:boolean;canStopWorkflow:boolean;
  conversationSession?:string;selectConversationSession:(id:string)=>void;locate:(id:string)=>void;activeRunId?:string
  chatKey:string;chatOnly?:boolean;sendConversation:(text:string,source?:string,retry?:boolean,context?:ChatPreferences,editId?:string,search?:import('@circuits/contracts').ChatSearch,modelResearch?:import('@circuits/contracts').ModelResearchControl)=>Promise<void>;openModels:()=>void;
  selectChatProvider:(id?:string)=>Promise<void>
  openChat:(id:string)=>void;chatRefresh?:number;
  openSideChat:(id:string,subject?:string)=>void;sideMode?:boolean;sideSubject?:string;
  onChatRenamed:(id:string,name:string)=>void;
  newChat:(workflowId:string)=>void;openChatSource:(id:string,runId:string|undefined,eventId:string)=>void;
  conversationTarget?:ConversationTarget;
  conversationName:string;
  liveReasoning?:LiveReasonings
}) {
  const [artifactSurface,setArtifactSurface]=useState<ArtifactSurface>();
  const [documentOpen,setDocumentOpen]=useState(false),[documentId,setDocumentId]=useState<string>();
  function openDocument(id?:string) {setDocumentId(id);setDocumentOpen(true);}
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
  const scrollRef=useRef<HTMLDivElement>(null);
  const scrollContent=useRef<HTMLDivElement>(null);
  const following=useRef(true);
  const [jumpVisible,setJumpVisible]=useState(false);
  const conversationRun=follow ? runs[0] ?? run : viewed ?? run;
  const [material,setMaterial]=useState<{key:string;data:ChatMaterial}>();
  const [transfer,setTransfer]=useState<{kind:'transfer'|'return';eventId?:string}>();
  const collection=useCollection();
  const selecting=collection.active && conventional;
  const selectedIds=collection.fragments.filter(f=>f.chatId===chatKey).map(f=>f.eventId);
  const [sourcePicker,setSourcePicker]=useState(false);
  const [renaming,setRenaming]=useState(false),[chatName,setChatName]=useState(conversationName);
  const [displayName,setDisplayName]=useState(conversationName);
  useEffect(()=>{setDisplayName(conversationName);},[conversationName]);
  const [navigationRevision,setNavigationRevision]=useState(0);
  const transferButton=useRef<HTMLElement>(null),branchBusy=useRef(false);
  const [branchOpening,setBranchOpening]=useState(false);
  const [chatError,setChatError]=useState('');
  function cancelSelection() {
    setTransfer(undefined);collection.clear();
    requestAnimationFrame(()=>transferButton.current?.focus());
  }
  function beginSelection() {
    following.current=false;setJumpVisible(false);collection.start();
  }
  function toggleSelected(id:string) {
    const event=readyMaterial?.state.events.find(e=>e.id===id);
    if(event && readyMaterial) collection.toggle({chatId:chatKey,runId:conversationRun?.id,eventId:id,chatName:displayName,
      sender:readyMaterial.state.participants.find(p=>p.id===event.sender)?.name ?? event.sender,
      sequence:event.sequence,text:event.content,privateState:readyMaterial.privateState});
  }
  async function saveChatName() {
    try {await api('/chats/'+chatKey,'PATCH',{name:chatName.trim()});setDisplayName(chatName.trim());setNavigationRevision(n=>n+1);onChatRenamed(chatKey,chatName.trim());setRenaming(false);setChatError('');}
    catch(e) {setChatError(message(e));}
  }
  function branch(id:string,side=false,subject?:string) {
    if(branchBusy.current) return;
    branchBusy.current=true;setBranchOpening(true);setChatError('');
    void api<import('@circuits/contracts').WorkflowRecord>('/chats/'+chatKey+'/create','POST',
      {sourceRunId:conversationRun?.id,mode:'branch',eventIds:[id],...(subject?{subject}:{})})
      .then(r=>side?openSideChat(r.id,subject):openChat(r.id))
      .catch(e=>setChatError(message(e))).finally(()=>{branchBusy.current=false;setBranchOpening(false);});
  }
  const materialKey=chatKey+'/'+(conversationRun?.id ?? '')+'/'+(chatRefresh ?? 0);
  const readyMaterial=material?.key===materialKey?material.data:undefined;
  const [parentName,setParentName]=useState<{id:string;name:string}>();
  const parentId=readyMaterial?.parent?.chatId;
  useEffect(()=>{
    if(!parentId) return;
    let live=true;
    void api<{id:string;name:string}[]>('/chats').then(chats=>{
      const parent=chats.find(c=>c.id===parentId);
      if(live && parent) setParentName(parent);
    }).catch(()=>{});
    return ()=>{live=false;};
  },[parentId]);
  const committedRevision=conversationRun?.attempts.filter(a=>a.status==='succeeded').length ?? 0;
  const scrolledTarget=useRef<number>(0);
  useEffect(()=>{
    if(!conversationTarget) return;
    if(conversationTarget.runId) {
      setFollow(false);setSelectedRun(conversationTarget.runId);selectConversationSession(conversationTarget.runId);
    }
  },[conversationTarget,selectConversationSession]);
  useEffect(()=>{
    if(!conversationTarget || scrolledTarget.current===conversationTarget.request ||
      (conversationTarget.runId && conversationRun?.id!==conversationTarget.runId) || !readyMaterial) return;
    const el=scrollRef.current?.querySelector<HTMLElement>('[data-event-id="'+CSS.escape(conversationTarget.eventId)+'"]');
    if(el) {scrolledTarget.current=conversationTarget.request;following.current=false;el.scrollIntoView({block:'center'});el.focus({preventScroll:true});}
  },[conversationTarget,conversationRun?.id,readyMaterial]);
  useEffect(()=>{
    if(!readyMaterial?.pendingIds.length || selecting) return;
    following.current=true;setJumpVisible(false);
    const frame=requestAnimationFrame(()=>{if(scrollRef.current) scrollRef.current.scrollTop=scrollRef.current.scrollHeight;});
    return ()=>cancelAnimationFrame(frame);
  },[readyMaterial,selecting]);
  useEffect(()=>{
    if(!conventional || conversationRun && !conversationRun.scope?.chatTurn) return;
    let active=true;
    void api<ChatMaterial>('/chats/'+chatKey+'/material'+(conversationRun?'?runId='+encodeURIComponent(conversationRun.id)+'&committed=1':''))
      .then(data=>{if(active) setMaterial({key:materialKey,data});})
      .catch(e=>{if(active) setChatError(message(e));});
    return ()=>{active=false;};
  },[conventional,chatKey,conversationRun?.id,conversationRun?.status,committedRevision,materialKey]);
  const chatContext=useChatPreferences(chatKey,conversationRun,readyMaterial?.state.events.filter(e=>e.contextExcluded).map(e=>e.id));
  useEffect(()=>{setArtifactSurface(undefined);setDocumentOpen(false);setDocumentId(undefined);},[chatKey]);
  useEffect(()=>{
    if(!conventional) return;
    let active=true;
    void api<Pin[]>('/chats/'+chatKey+'/markdown').then(pins=>{
      if(!active)return;
      // The server owns document pins. Preserve the other context preferences.
      let saved:ChatPreferences;
      try {saved=JSON.parse(localStorage.getItem('smys.chat.context.v1.'+chatKey) ?? 'null') as ChatPreferences;}
      catch {saved=null as unknown as ChatPreferences;}
      const base=saved ?? chatContext.prefs;
      chatContext.update({...base,knowledge:[...base.knowledge.filter(s=>s.kind!=='artifact'),
        ...pins.map(p=>({kind:'artifact' as const,...p,allowPrivate:true as const}))]});
    }).catch(()=>{});
    return ()=>{active=false;};
  // Reload pins when the conversation changes.
  },[conventional,chatKey]);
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
        if(!selecting || transfer || sourcePicker) return;
        if(e.key==='Escape') {e.preventDefault();cancelSelection();}
        if((e.metaKey || e.ctrlKey) && e.key==='Enter' && collection.fragments.length) {e.preventDefault();setTransfer({kind:'transfer'});}
      }}>
      <div className="conversation-workspace">
        <header className="conversation-toolbar">
          <button onClick={onClose}>{sideMode?'Close side chat':'Back to graph'}</button>
          {renaming?<form className="chat-name-form" onSubmit={e=>{e.preventDefault();void saveChatName();}}>
            <input aria-label="Chat name" autoFocus maxLength={200} value={chatName} onChange={e=>setChatName(e.target.value)}/>
            <button disabled={!chatName.trim()}>Save name</button><button type="button" onClick={()=>setRenaming(false)}>Cancel</button>
          </form>:<h2 title={displayName}>{conventional?displayName:node.label}</h2>}

          {conventional && !sideMode && <ConversationNavigator chatId={chatKey} refresh={(chatRefresh ?? 0)+navigationRevision} openChat={openChat} newChat={newChat}
            onRenamed={(id,name)=>{if(id===chatKey)setDisplayName(name);onChatRenamed(id,name);}}/>}
          {sideMode && <button onClick={()=>openChat(chatKey)}>Open as chat</button>}
          {conventional && readyMaterial?.parent && <details className="conversation-origin-menu">
            <summary><Icon name="more" size={18}/><span>Conversation menu</span></summary><div>
              <span>Branch from {parentName && parentName.id===parentId?parentName.name:readyMaterial.parent.name}</span>
              <button onClick={()=>openChatSource(readyMaterial.parent!.chatId,readyMaterial.parent!.runId,readyMaterial.parent!.eventId)}>Go to source message</button>
            </div>
          </details>}
          {!chatOnly && !conventional && <label>Session <select aria-label="Conversation session" value={conversationRun?.id ?? ''} onChange={e=>{
            setFollow(false);setSelectedRun(e.target.value);selectConversationSession(e.target.value);
          }}>
            <option value="" disabled>No session</option>
            {runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleString()} · {r.status.replaceAll('_',' ')}</option>)}
          </select></label>}
          {conventional && <button onClick={()=>openDocument(documentId)}>Artifacts</button>}
          {conventional && <details className="chat-action-menu"><summary ref={transferButton} aria-label="Conversation actions"><Icon name="more" size={18}/></summary>
            <div>
              <button onClick={e=>{e.currentTarget.closest('details')!.open=false;setChatName(displayName);setRenaming(true);}}>Rename chat</button>
              {!selecting && <button disabled={!readyMaterial?.state.events.length || viewingActive || readOnly}
                onClick={e=>{e.currentTarget.closest('details')!.open=false;beginSelection();}}>Transfer context</button>}
              <button onClick={e=>{e.currentTarget.closest('details')!.open=false;setArtifactSurface({kind:'library'});}}>Artifact library</button>
              <button onClick={e=>{e.currentTarget.closest('details')!.open=false;openModels();}}>Models</button>
              {!chatOnly && !!runs.length && <label>Session <select aria-label="Conversation session" value={conversationRun?.id ?? ''} onChange={e=>{
                setFollow(false);setSelectedRun(e.target.value);selectConversationSession(e.target.value);
              }}>{runs.map(r=><option key={r.id} value={r.id}>{new Date(r.startedAt).toLocaleString()} · {r.status.replaceAll('_',' ')}</option>)}</select></label>}
            </div>
          </details>}
          {conventional && !chatOnly && !run && !canStopWorkflow && <button className="primary" disabled={!canStartWorkflow || readOnly}
            onClick={()=>{setFollow(true);startWorkflow();}}>Run workflow</button>}
          {!conventional && !canStopWorkflow && <button className="primary" disabled={!canStartWorkflow || readOnly} onClick={()=>{setFollow(true);startWorkflow();}}>Run workflow</button>}
          {viewingActive && !chatOnly && (!composingWhileRunning || conventional) && <button className="stop" onClick={stopWorkflow}>{conventional?'Stop':'Stop run'}</button>}
        </header>
        {sideMode && <div className="side-chat-context">
          <strong>Discussing</strong>
          <p>{sideSubject ?? readyMaterial?.parent?.subject ?? readyMaterial?.state.events[(readyMaterial?.parent?.sequence ?? 1)-1]?.content ?? 'Selected message'}</p>
          <details><summary>Inherited context</summary><p>History through message {readyMaterial?.parent?.sequence ?? 'selected'} is copied into this branch. Later messages stay separate.</p>
            <ol>{readyMaterial?.state.events.slice(0,readyMaterial.parent?.sequence ?? 1).map(e=><li key={e.id}>
              {readyMaterial.state.participants.find(p=>p.id===e.sender)?.name ?? e.sender} · {e.content.slice(0,100)}
            </li>)}</ol>
          </details>
        </div>}
        {selecting && <div className="chat-selection-bar">
          <strong role="status">{collection.fragments.length} selected</strong><span>Select messages in this or another chat</span>
          <button onClick={()=>setSourcePicker(true)}>Add from another chat</button>
          <button onClick={cancelSelection}>Cancel</button>
          <button className="primary" disabled={!collection.fragments.length} onClick={()=>setTransfer({kind:'transfer'})}>Continue</button>
        </div>}
        {branchOpening && <p role="status">Opening branch…</p>}
        {chatError && <p role="alert">{chatError}</p>}
        {conventional && conversationRun?.status==='running' && (()=>{
          const active=conversationRun.attempts.filter(a=>a.status==='running' &&
            graph.nodes.some(n=>n.id===a.nodeId && (n.type==='core.web-search' || n.type==='core.inspect-sources')));
          return active.length ? <p className="chat-research-progress" role="status">{active.map(a=>a.label ?? a.nodeId).join(' · ')} running…</p> : null;
        })()}
        <div className="conversation-scroll-wrap">
          <div className="conversation-scroll" ref={scrollRef} onScroll={e=>{
            if(selecting) return;
            const el=e.currentTarget;
            following.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;
            setJumpVisible(!following.current);
          }}><div ref={scrollContent}><ConversationView daily={conventional} graph={graph} run={conversationRun} researchRuns={runs} viewer={node.id} locate={chatOnly?undefined:locate} liveReasoning={liveReasoning}
            material={conventional?readyMaterial:undefined} onOpenSource={openChat}
            onArtifact={conventional && !readOnly ? (kind,text,eventId)=>setArtifactSurface({kind,text,
              origin:{chatId:chatKey,...(conversationRun?.id?{runId:conversationRun.id}:{}),eventId}}):undefined}
            selection={selecting?{ids:selectedIds,toggle:toggleSelected}:undefined}
            onBranch={conventional && readyMaterial && !readOnly && !branchOpening ? id=>branch(id):undefined}
            onSideChat={conventional && readyMaterial && !readOnly && !sideMode && !branchOpening ? (id,subject)=>branch(id,true,subject):undefined}
            returnModelsOnly={sideMode}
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
          <div className="conversation-compose"><DailyChatComposer openArtifact={id=>setArtifactSurface({kind:'view',id})} chatKey={chatKey} graph={graph} run={conversationRun} runs={runs} providers={providers} bindings={bindings} context={chatContext} contextHost={contextHost}
            initialPassage={sideMode ? sideSubject ?? readyMaterial?.parent?.subject : undefined}
            material={readyMaterial} editing={editing} cancelEdit={()=>setEditing(undefined)} selectProvider={selectChatProvider}
            stop={chatOnly && viewingActive?stopWorkflow:undefined}
            disabled={readOnly || (!currentPending && !canStartWorkflow &&
              !(activeRunId===conversationRun?.id && !!conversationRun && ['succeeded','failed','cancelled','interrupted','limited'].includes(conversationRun.status))) ||
              (!!activeRunId && activeRunId!==conversationRun?.id)}
            end={currentPending?()=>respond(currentPending,{action:'choose',id:'end',values:{}}):undefined}
            send={async(text,retry,editId,search,modelResearch)=>{
              setFollow(true);
              {
                const partial=conversationRun?.attempts.findLast(a=>['model-assistant','research-next','research-final'].includes(a.nodeId) && !!a.partial);
                const excluded=[...chatContext.prefs.excluded];
                if(partial?.id && conversationRun?.status==='cancelled' && !retry && !editId && chatContext.prefs.partial!==partial.id)
                  excluded.push('partial-'+partial.id);
                const events=conversationProjection(graph,conversationRun,'viewer',readyMaterial && (!conversationRun || readyMaterial.pendingIds.length)?readyMaterial:undefined).state?.events ?? [];
                const index=editId?events.findIndex(e=>e.id===editId):-1;
                const allowed=editId?new Set(events.slice(0,Math.max(0,index)).map(e=>e.id)):undefined;
                const context={...chatContext.prefs,excluded:[...new Set(excluded)].filter(id=>!allowed || allowed.has(id)),...(editId?{partial:undefined}:{})};
                await sendConversation(text,conversationRun?.id,retry,context,editId,search,modelResearch);
                chatContext.update({...context,partial:undefined});
                if(editId) setEditing(undefined);
              }
            }}/></div>}
      </div>
      {sourcePicker && <CollectionSources current={chatKey} open={openChat} close={()=>setSourcePicker(false)}/>}
      {transfer?.kind==='transfer' && <CollectionReview chatId={chatKey} providers={providers}
        binding={bindings[String(graph.nodes.find(n=>n.id==='model-assistant')?.config.profileAlias ?? '')]}
        close={()=>setTransfer(undefined)} open={id=>{cancelSelection();openChat(id);}}/>}
      {transfer?.kind==='return' && readyMaterial && <ChatTransferDialog chatId={chatKey} runId={conversationRun?.id} material={readyMaterial}
        selectedIds={selectedIds} edits={{}} edit={()=>{}}
        returnEvent={transfer.eventId} close={()=>setTransfer(undefined)}
        cancel={()=>setTransfer(undefined)}
        open={id=>{cancelSelection();openChat(id);}}/>}
      {conventional && documentOpen && <DocumentWorkspace key={chatKey} id={documentId} chatId={chatKey} runId={conversationRun?.id} open={documentOpen}
        close={()=>setDocumentOpen(false)} select={id=>setDocumentId(id)} knowledge={chatContext.prefs.knowledge}
        change={knowledge=>chatContext.update({...chatContext.prefs,knowledge})} readOnly={readOnly}
        responses={(readyMaterial?.state.events ?? []).filter(e=>readyMaterial?.state.participants.some(p=>p.id===e.sender && p.kind==='model')).map(e=>({id:e.id,text:e.content}))}/>}
      {artifactSurface && <ArtifactDialog key={artifactSurface.kind+(artifactSurface.kind==='view'?artifactSurface.id:'')}
        surface={artifactSurface} chatId={chatKey} preferences={chatContext.prefs} change={chatContext.update}
        onSaved={openDocument} openWorkspace={openDocument}
        close={()=>setArtifactSurface(undefined)} openSource={(id,runId,eventId)=>eventId?openChatSource(id,runId,eventId):openChat(id)}/>}
      {conventional && <aside className="chat-context-host" ref={setContextHost}/>}
    </section>;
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
        : 'Tool calling is unavailable for this dialect. Use Research → Manual search in chat.'}</p>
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
