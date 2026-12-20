import {useEffect,useRef,useState} from 'react';
import {api} from '../../shared/api.ts';
import type {ResponseEvidence,Attempt,ConversationEvent,ChatMaterial,LiveReasonings,Run,Workflow} from '@circuits/contracts';
import {Markdown} from '../../shared/markdown/index.tsx';
import {ResearchViewer} from '../../shared/research-viewer.tsx';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';
import {conversationProjection,participantColor} from './projection.ts';

function ResponseMetadata({evidence}:{evidence:ResponseEvidence}) {
  const {model,reported,elapsedMs,generationMs,outputTokens,tokensPerSecond}=evidence;
  const seconds=(ms:number)=>(ms/1000).toFixed(1)+' s';
  return <details className="response-metadata"><summary>{model}{!reported?' (configured)':''}
    {elapsedMs!==undefined && ' · '+seconds(elapsedMs)}
    {tokensPerSecond!==undefined && ' · '+Math.round(tokensPerSecond)+' tok/s'}</summary>
    <dl><dt>Model</dt><dd>{model} · {reported?'reported by provider':'configured model'}</dd>
      {elapsedMs!==undefined && <><dt>Elapsed</dt><dd>{seconds(elapsedMs)}</dd></>}
      {generationMs!==undefined && <><dt>Generation interval</dt><dd>{seconds(generationMs)}</dd></>}
      {outputTokens!==undefined && <><dt>Output tokens</dt><dd>{outputTokens}</dd></>}
      {tokensPerSecond!==undefined && <><dt>Observed throughput</dt><dd>{tokensPerSecond.toFixed(1)} tok/s</dd></>}</dl>
  </details>;
}
export type ConversationEdit={id:string;text:string;mode:'edit'|'regenerate'};
export function ConversationView({daily=false,graph,run,researchRuns,viewer,locate,liveReasoning,excluded,onToggleContext,partialIncluded,onPartialContext,onEditMessage,material,onBranch,onSideChat,onReturn,returnModelsOnly,onOpenSource,onArtifact,selection}:{daily?:boolean;graph:Workflow;run?:Run;viewer:string;locate?:(id:string)=>void;liveReasoning?:LiveReasonings;
  onArtifact?:(kind:'save'|'update',text:string,eventId:string)=>void;
  selection?:{ids:string[];toggle:(id:string)=>void};
  researchRuns?:Run[];material?:ChatMaterial;onOpenSource?:(id:string)=>void;onBranch?:(id:string)=>void;onSideChat?:(id:string,subject?:string)=>void;onReturn?:(id:string)=>void;returnModelsOnly?:boolean;excluded?:string[];onToggleContext?:(id:string)=>void;partialIncluded?:string;onPartialContext?:(id?:string)=>void;onEditMessage?:(edit:ConversationEdit)=>void}) {
  const [snapshot,setSnapshot]=useState<{runId:string;graph:Workflow}>();
  const [snapshotError,setSnapshotError]=useState<string>();
  const [expanded,setExpanded]=useState<{text:string;name:string}>();
  const [passage,setPassage]=useState<{id:string;text:string}>();
  const [sourceNames,setSourceNames]=useState<Record<string,string>>({});
  const hasSources=!!material?.origins.length;
  useEffect(()=>{
    if(!hasSources) return;
    let active=true;
    void api<{id:string;name:string}[]>('/chats').then(chats=>{
      if(active) setSourceNames(Object.fromEntries(chats.map(c=>[c.id,c.name])));
    }).catch(()=>{});
    return ()=>{active=false;};
  },[hasSources,material?.parent?.chatId]);
  const reasoningExpanded=useRef(new Set<string>());
  useEffect(()=>{
    if(!run?.id) return;
    let cancelled=false;
    setSnapshotError(undefined);
    void api<Workflow>('/runs/'+run.id+'/graph').then(graph=>{
      if(!cancelled) setSnapshot({runId:run.id,graph});
    }).catch(()=>{if(!cancelled) setSnapshotError('The recorded graph could not be loaded.');});
    return ()=>{cancelled=true;};
  },[run?.id]);
  const recorded=run ? (snapshot?.runId===run.id ? snapshot.graph : undefined) : graph;
  const topology=recorded ?? {...graph,nodes:[],edges:[]};
  const {state,privateState,rounds,participants,attempts,ancestors,nodeFor,turnFor}=conversationProjection(topology,run,viewer,material && (!run || material.pendingIds.length)?material:undefined);
  const panels=topology.nodes.find(n=>n.id===viewer)?.config.layout==='participants';
  const name=(id:string)=>state?.participants.find(p=>p.id===id)?.name ?? id;
  const color=(id:string)=>participantColor(Math.max(0,participants.findIndex(p=>p.id===id)));
  const reasoningFor=(attemptId?:string)=>attemptId && liveReasoning?.[attemptId]?.runId===run?.id ? liveReasoning?.[attemptId]?.text : undefined;
  const privateInput=(a:Attempt)=>Object.values(a.inputs).flat().some(v=>v.metadata?.sensitivity==='private' ||
    (v.type==='context' && Array.isArray(v.value) && v.value.some(d=>d && typeof d==='object' && d.sensitivity==='private')));
  const reasoningSection=(text:string|undefined,id?:string,stopped=false)=>text && <details className="conversation-reasoning"
    open={stopped && id ? reasoningExpanded.current.has(id) : undefined}
    onToggle={e=>{if(id) {if(e.currentTarget.open) reasoningExpanded.current.add(id);else reasoningExpanded.current.delete(id);}}}>
    <summary>Reasoning</summary><Markdown text={text}/></details>;
  function actions(text:string,sender:string,nodeId?:string,contextId?:string,isExcluded=false,edit?:ConversationEdit,eventId?:string,allowReturn=true) {
    return <details className="conversation-actions" onClick={e=>{
      if((e.target as HTMLElement).closest('button')) e.currentTarget.open=false;
    }}><summary aria-label={'Actions for '+sender}>•••</summary>
      <div><button onClick={()=>setExpanded({text,name:sender})}>Expand response</button>
        <button onClick={()=>void navigator.clipboard.writeText(text)}>Copy</button>
        {edit && onEditMessage && <button onClick={()=>onEditMessage(edit)}>{edit.mode==='edit'?'Edit message':'Regenerate response'}</button>}
        {eventId && onArtifact && <><button onClick={()=>onArtifact('save',passage?.id===eventId?passage.text:text,eventId)}>Save as artifact</button>
          <button onClick={()=>onArtifact('update',passage?.id===eventId?passage.text:text,eventId)}>Update existing artifact</button></>}
        {eventId && onBranch && <button onClick={()=>onBranch(eventId)}>Branch from here</button>}
        {eventId && onSideChat && <button onClick={()=>onSideChat(eventId,passage?.id===eventId?passage.text:undefined)}>Discuss alongside</button>}
        {eventId && onReturn && allowReturn && <button onClick={()=>onReturn(eventId)}>Return to parent</button>}
        {contextId && onToggleContext && <button onClick={()=>onToggleContext(contextId)}>{isExcluded?'Include in context':'Exclude from context'}</button>}
        {locate && nodeId && <button onClick={()=>locate(nodeId)}>Locate on canvas</button>}</div>
    </details>;
  }
  function evidenceFor(e:ConversationEvent):ResponseEvidence|undefined {
    const metric=attempts.find(a=>a.id===e.source.invocationId)?.metrics;
    const generationMs=metric?.firstTokenMs!==undefined && metric.elapsedMs!==undefined ? metric.elapsedMs-metric.firstTokenMs : undefined;
    return material?.responses?.[e.id] ?? (metric?.status==='succeeded' ? {
      model:metric.reportedModel ?? metric.requestedModel,reported:!!metric.reportedModel,elapsedMs:metric.elapsedMs,
      generationMs,outputTokens:metric.usageComplete?metric.usage?.output:undefined,
      tokensPerSecond:generationMs!==undefined && generationMs>0 && metric.usageComplete && metric.usageSource==='provider' && metric.usage?.output!==undefined
        ? metric.usage.output*1000/generationMs : undefined
    } : undefined);
  }
  function eventCard(e:ConversationEvent) {
    const human=state?.participants.find(p=>p.id===e.sender)?.kind==='human';
    const isExcluded=excluded?.includes(e.id) ?? !!e.contextExcluded;
    const prompt=human?e:state?.events.findLast(x=>x.sequence<e.sequence && x.turn===e.turn && state?.participants.find(p=>p.id===x.sender)?.kind==='human');
    const edit=prompt && !material?.pendingIds.includes(prompt.id)?{id:prompt.id,text:prompt.content,mode:human?'edit' as const:'regenerate' as const}:undefined;
    const evidence=evidenceFor(e);
    const selected=selection?.ids.includes(e.id);
    const sources=material?.origins.find(o=>o.eventId===e.id)?.sources ?? [];
    const sourceChats=[...new Set(sources.map(s=>s.chatId))].filter(id=>id!==material?.parent?.chatId);
    return <article key={e.id} data-event-id={e.id} tabIndex={-1} className={'conversation-message '+(human?'from-human':'from-model')+(selection?' selecting':'')+(selected?' selected':'')}
      style={{'--participant-color':human?'#aabeca':color(e.sender)} as React.CSSProperties}>
      <header>{daily && !selection ? <span className="sr-only">{name(e.sender)}</span> : selection ? <label className="message-select-label"><input type="checkbox" className="message-select" aria-label={'Select message '+e.sequence+' by '+name(e.sender)}
        checked={!!selected} onChange={()=>selection.toggle(e.id)}/><strong>{name(e.sender)}</strong></label> : <strong>{name(e.sender)}</strong>}
        {(!daily || selection) && <small>{e.id.startsWith('partial-')?'Stopped · partial':human?'To '+e.recipients.map(name).join(', '):'Completed · To '+(e.recipients.map(name).join(', ') || 'nobody')}</small>}
        {!selection && (!human || onToggleContext) && actions(e.content,name(e.sender),e.source.nodeId,e.id,isExcluded,edit,e.id,!returnModelsOnly || !human)}</header>
      {!!sourceChats.length && <small className="context-excluded">Transferred from {sourceChats.map((id,i)=>
        <button key={id} title={sourceNames[id]} onClick={()=>onOpenSource?.(id)}>Open source chat {i+1}{sourceNames[id]?' · '+sourceNames[id]:''}</button>)}</small>}
      {isExcluded && <small className="context-excluded">Excluded from context</small>}
      <div className="conversation-reading" onMouseUp={ev=>{
        const selection=window.getSelection();
        const text=selection && ev.currentTarget.contains(selection.anchorNode) && ev.currentTarget.contains(selection.focusNode) ? selection.toString().trim() : '';
        setPassage(text?{id:e.id,text}:undefined);
      }} onKeyUp={ev=>{
        const selection=window.getSelection();
        if(selection && ev.currentTarget.contains(selection.anchorNode) && selection.toString().trim()) setPassage({id:e.id,text:selection.toString().trim()});
      }}><Markdown text={e.content}/></div>
      {!human && daily && e.source.invocationId && (()=>{
        const sourceRun=[run,...(researchRuns ?? [])].find(r=>r?.attempts.some(a=>a.id===e.source.invocationId));
        if(!sourceRun?.attempts.some(a=>a.status==='succeeded' && ['core.web-search','core.inspect-sources'].includes(a.component?.type ?? ''))) return null;
        return sourceRun && <ResearchViewer run={sourceRun} label="Research" responseNodeId={e.source.nodeId} responseText={e.content}/>;
      })()}
      {!human && evidence && <ResponseMetadata evidence={evidence}/>}
      {!human && reasoningSection(reasoningFor(e.source.invocationId),e.source.invocationId)}
    </article>;
  }
  function streamCard(a:Attempt) {
    const body=<>{reasoningSection(reasoningFor(a.id),a.id)}
      {a.partial!==undefined ? <>{daily ? <span className="stream-indicator" role="status" aria-label="Response streaming"/> : <strong>Streaming · uncommitted</strong>}<Markdown text={a.partial}/></> : <strong>{daily?'Preparing response…':'Generating'}</strong>}</>;
    return <article className="conversation-message streaming">
      {privateInput(a)?<details><summary>Private stream · reveal</summary>{body}</details>:body}
    </article>;
  }
  function stoppedCard(a:Attempt) {
    const body=<><small>{a.status} · uncommitted</small>
      {reasoningSection(reasoningFor(a.id),a.id,true)}
      {a.partial && <Markdown text={a.partial}/>}</>;
    return <article className="conversation-message">{privateInput(a)
      ? <details><summary>Private partial response · reveal</summary>{body}</details> : body}</article>;
  }
  const live=attempts.filter(a=>a.status==='running' && (a.partial!==undefined || !!a.request || !!reasoningFor(a.id)));
  const liveTurn=turnFor;
  const stoppedAttempt=onPartialContext && ['cancelled','interrupted'].includes(run?.status ?? '')
    ? run?.attempts.findLast(a=>['model-assistant','research-next','research-final'].includes(a.nodeId) && !!a.id && (!!a.partial || !!reasoningFor(a.id))) : undefined;
  const liveFor=(turn:number)=>live.filter(a=>liveTurn(a)===turn).map(a=>{
    const edge=topology.edges.find(e=>e.enabled && e.target===a.nodeId && e.targetPort==='input');
    const participant=topology.nodes.find(n=>n.id===edge?.source && ancestors.has(n.id))?.config.participant;
    return <div key={a.id ?? a.nodeId} style={{'--participant-color':color(String(participant))} as React.CSSProperties}>
      {!daily && <strong className="conversation-speaker">{name(String(participant ?? a.label ?? a.nodeId))} · Generating</strong>}
      {streamCard(a)}</div>;
  });
  const status=run?.status==='waiting_for_human'?'Waiting for human input':
    run?.status==='running'?(live.length?'Generating':'Running'):
    run?.status==='queued'?'Queued':run?.status==='succeeded'?(run.scope?.chatTurn?'Response complete':'Session ended'):
    run?.status==='cancelled' || run?.status==='interrupted'?'Stopped':
    run?.status==='failed'?'Failed':run?.status==='limited'?'Limit reached':'Ready';
  const loop=Object.values(run?.loops ?? {})[0];
  const sessionInfo=!panels && participants.length>1 && <div className="conversation-participants">
    {participants.map(p=>{
      const model=attempts.find(a=>a.nodeId===nodeFor(p.id) && a.provider?.model)?.provider?.model;
      return <span key={p.id} style={{'--participant-color':color(p.id)} as React.CSSProperties}>
        {p.name}{model && <small> · {model}</small>}</span>;
    })}
    {loop && <small>Round {loop.iteration} / {loop.maxIterations}</small>}
  </div>;
  const content=panels ? <div className="conversation-rounds" style={{'--participant-count':participants.length} as React.CSSProperties}>
    {rounds.map(round=><section className="conversation-round" key={round.turn} aria-label={'Round '+round.turn}>
      <h3>Round {String(round.turn).padStart(2,'0')}</h3>
      {round.events.filter(e=>state?.participants.find(p=>p.id===e.sender)?.kind==='human').map(eventCard)}
      <div className="conversation-panels" style={{'--participant-count':participants.length} as React.CSSProperties}>
        {round.cells.map(({participant:p,event,attempt,status})=><section className="conversation-panel" key={p.id} data-participant={p.id}
          style={{'--participant-color':color(p.id)} as React.CSSProperties}>
          {status==='Not addressed' ? <p className="conversation-unaddressed">{p.name} · Not addressed</p> : <>
            <header><h4>{p.name}</h4>{event && <><button className="conversation-expand" onClick={()=>setExpanded({text:event.content,name:p.name})}>Expand</button>{actions(event.content,p.name,event.source.nodeId)}</>}</header>
            <p className="conversation-status">{status}</p>
            {event && <div className="conversation-reading"><Markdown text={event.content}/></div>}
            {event && reasoningSection(reasoningFor(event.source.invocationId),event.source.invocationId)}
            {event && evidenceFor(event) && <ResponseMetadata evidence={evidenceFor(event)!}/>}
            {attempt?.status==='running' && (attempt.partial!==undefined || !!attempt.request || !!reasoningFor(attempt.id)) && streamCard(attempt)}
            {!onPartialContext && attempt && ['cancelled','interrupted','failed','limited'].includes(attempt.status) && (attempt.partial || reasoningFor(attempt.id)) &&
              stoppedCard(attempt)}
            {status==='Failed' && attempt?.error && <p className="status-error">{attempt.error}</p>}
          </>}
        </section>)}
      </div>
    </section>)}
    {live.filter(a=>!participants.some(p=>nodeFor(p.id)===a.nodeId)).map(a=>
      <section key={a.id ?? a.nodeId} className="conversation-panel"><header><h4>{a.label ?? a.nodeId}</h4></header>{streamCard(a)}</section>)}
  </div> : <div className={'conversation-timeline '+(participants.length===1?'single':'shared')}>
    {rounds.map(round=><section className="conversation-timeline-round" key={round.turn}>
      {participants.length>1 && <h3>Round {String(round.turn).padStart(2,'0')}</h3>}
      {round.events.map(eventCard)}
      {liveFor(round.turn)}
    </section>)}
    {[...new Set(live.map(liveTurn))].filter(turn=>!rounds.some(r=>r.turn===turn)).map(turn=>
      <section className="conversation-timeline-round" key={turn}>
        {participants.length>1 && <h3>Round {String(turn).padStart(2,'0')}</h3>}
        {liveFor(turn)}
      </section>)}
  </div>;
  return <section className={'conversation-view '+(daily?'daily-conversation ':'')+(panels?'round-layout':participants.length===1?'messenger-layout':'discussion-layout')} aria-label="Conversation">
    {snapshotError && <p role="alert">{snapshotError}</p>}
    {run && !recorded && !snapshotError && <p>Loading recorded conversation…</p>}
    {(!daily || ['failed','limited','interrupted'].includes(run?.status ?? '')) && <p className="conversation-status" role="status">{run?.status==='running' && live.some(a=>reasoningFor(a.id) && a.partial!==undefined)
      ? 'Generating · response stream' : run?.status==='running' && live.some(a=>reasoningFor(a.id) && a.partial===undefined)
        ? 'Generating · reasoning stream' : run?.status==='running' &&
          (live.length>0 && live.every(a=>a.partial===undefined))
          ? 'Waiting for response' : status}</p>}
    {privateState ? <details><summary>Private conversation · reveal</summary>{sessionInfo}{content}</details> : <>{sessionInfo}{content}</>}
    {stoppedAttempt?.id && <article className="conversation-message from-model">
      <header><strong>Assistant</strong><small>Stopped{stoppedAttempt.partial && (partialIncluded===stoppedAttempt.id?' · Included':' · Excluded from context')}</small>
        {stoppedAttempt.partial && <button onClick={()=>onPartialContext?.(partialIncluded===stoppedAttempt.id?undefined:stoppedAttempt.id)}>
          {partialIncluded===stoppedAttempt.id?'Exclude from context':'Include in context'}</button>}</header>
      {Object.values(stoppedAttempt.inputs).flat().some(v=>v.metadata?.sensitivity==='private')
        ? <details><summary>Private partial response · reveal</summary>{reasoningSection(reasoningFor(stoppedAttempt.id),stoppedAttempt.id,true)}
          {stoppedAttempt.partial && <Markdown text={stoppedAttempt.partial}/>}</details>
        : <>{reasoningSection(reasoningFor(stoppedAttempt.id),stoppedAttempt.id,true)}
          {stoppedAttempt.partial && <Markdown text={stoppedAttempt.partial}/>}</>}
    </article>}
    {run && <details className="conversation-evidence"><summary>Session details</summary>
      <p>{run.status.replaceAll('_',' ')} · {run.calls} model calls</p>
    </details>}
    {state?.ended && <p>Session ended by the operator.</p>}
    {run?.status==='cancelled' && <p>Session stopped.</p>}
    {run?.status==='failed' && <p className="status-error">{run.attempts.some(a=>a.status==='failed' && a.diagnostic?.code?.startsWith('WEB_'))?'Research failed.':'Session failed.'}{run.error?' '+run.error:''}</p>}
    {run?.loops && Object.values(run.loops).some(l=>l.reason==='iteration_limit') && <p>Configured round limit reached.</p>}
    {run?.status==='succeeded' && !state?.ended && run.loops && Object.values(run.loops).some(l=>l.reason==='condition') &&
      <p className="conversation-status">Configured stop condition met.</p>}
    {expanded && <SurfaceDialog title={expanded.name+' · Response'} fullScreen onClose={()=>setExpanded(undefined)}>
      <div className="conversation-expanded"><Markdown text={expanded.text}/></div>
      <footer><button onClick={()=>void navigator.clipboard.writeText(expanded.text)}>Copy</button>
        <button onClick={()=>setExpanded(undefined)}>Close view</button></footer>
    </SurfaceDialog>}
  </section>;
}

export {ConversationExcerpt,ParticipantExcerpt} from './preview.tsx';
export {conversationProjection} from './projection.ts';
