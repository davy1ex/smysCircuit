import {useEffect,useRef,useState} from 'react';
import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import type {CircuitNode,HumanAction,Interaction,LiveReasonings,Manifest,Provider,Run,Workflow,ChatMaterial} from '@circuits/contracts';
import {ConversationView,conversationProjection} from '../../entities/conversation/index.tsx';
import type {ConversationEdit} from '../../entities/conversation/index.tsx';
import {HumanInteraction,isConversationComposerSpec} from '../../entities/human-interaction/index.tsx';
import {ArtifactDialog} from '../../shared/markdown-artifacts/index.tsx';
import type {ArtifactSurface,Pin} from '../../shared/markdown-artifacts/index.tsx';
import {ChatTransferDialog} from './chat-transfer.tsx';
import {CollectionReview,CollectionSources} from '../../shared/chat-collection/collection-review.tsx';
import {useCollection} from '../../shared/chat-collection/context-collection.tsx';
import {DocumentWorkspace} from './document-workspace/index.tsx';
import {DailyChatComposer} from './daily-chat-composer.tsx';
import {useChatPreferences} from './chat-context-controls.tsx';
import type {ChatPreferences} from './chat-context-controls.tsx';
import {ConversationNavigator} from '../../shared/conversation-tree/index.tsx';
import type {ConversationTarget} from '../../shared/conversation-target.ts';
import {api,message} from '../../shared/api.ts';
import {Icon} from '../../shared/icons.tsx';
import type {ConversationActions} from './conversation-actions.ts';
import './conversation-navigation.css';

export function ConversationFocus({node,manifest,graph,run,runs,providers,bindings,respond,pending,readOnly,onClose,
  startWorkflow,stopWorkflow,canStartWorkflow,canStopWorkflow,conversationSession,selectConversationSession,
  locate,activeRunId,chatKey,chatOnly,actions,openModels,openChat,openSideChat,onChatRenamed,sideMode,sideSubject,
  chatRefresh,newChat,openChatSource,conversationTarget,conversationName,liveReasoning}:{
  node:CircuitNode;manifest:Manifest;graph:Workflow;run?:Run;runs:Run[];providers:Provider[];bindings:Record<string,string>;
  respond:(interaction:Interaction,action:HumanAction)=>Promise<void>;pending?:Interaction;readOnly:boolean;onClose:()=>void;
  startWorkflow:()=>void;stopWorkflow:()=>void;canStartWorkflow:boolean;canStopWorkflow:boolean;
  conversationSession?:string;selectConversationSession:(id:string)=>void;locate:(id:string)=>void;activeRunId?:string;
  chatKey:string;chatOnly?:boolean;actions:ConversationActions;openModels:()=>void;
  openChat:(id:string)=>void;openSideChat:(id:string,subject?:string)=>void;onChatRenamed:(id:string,name:string)=>void;
  sideMode?:boolean;sideSubject?:string;chatRefresh?:number;newChat:(workflowId:string)=>void;
  openChatSource:(id:string,runId:string|undefined,eventId:string)=>void;conversationTarget?:ConversationTarget;
  conversationName:string;liveReasoning?:LiveReasonings;
}) {
  const {sendConversation,selectChatProvider}=actions;
  const [artifactSurface,setArtifactSurface]=useState<ArtifactSurface>();
  const [documentOpen,setDocumentOpen]=useState(false),[documentId,setDocumentId]=useState<string>();
  function openDocument(id?:string) {setDocumentId(id);setDocumentOpen(true);}
  const [contextHost,setContextHost]=useState<HTMLElement|null>(null);
  const [editing,setEditing]=useState<ConversationEdit>();
  const [selectedRun,setSelectedRun]=useState(conversationSession ?? run?.id);
  const conventional=manifest.renderer==='conversation' && isConventionalChat(graph) && node.id==='viewer' &&
    (!!chatOnly || !run || !!run.scope?.chatTurn);
  const [follow,setFollow]=useState(conventional && !conversationSession);
  const viewed=follow ? runs[0] ?? run : runs.find(r=>r.id===selectedRun) ?? (run?.id===selectedRun?run:undefined);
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
}
