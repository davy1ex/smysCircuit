import {useEffect,useState} from 'react';
import {api} from '../../shared/api.ts';
import {conversationStateSchema} from '@circuits/contracts';
import type {Attempt,ConversationEvent,ConversationState,Run,Workflow} from '@circuits/contracts';
import {Markdown} from '../../shared/markdown/index.tsx';

export function ConversationView({graph,run,viewer,locate}:{graph:Workflow;run?:Run;viewer:string;locate?:(id:string)=>void}) {
  const [snapshot,setSnapshot]=useState<{runId:string;graph:Workflow}>();
  const [snapshotError,setSnapshotError]=useState<string>();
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
  const ancestors=new Set([viewer]);
  for(let changed=true;changed;) {
    changed=false;
    for(const e of topology.edges) if(e.enabled && ancestors.has(e.target) && !ancestors.has(e.source)) {
      ancestors.add(e.source);changed=true;
    }
  }
  const attempts=(run?.attempts ?? []).filter(a=>ancestors.has(a.nodeId));
  let state:ConversationState|undefined;
  let privateState=false;
  for(const a of attempts) for(const v of Object.values(a.outputs ?? {})) {
    const parsed=conversationStateSchema.safeParse(v.value);
    if(parsed.success && (!state || parsed.data.events.length>=state.events.length)) {
      state=parsed.data;privateState=v.metadata?.sensitivity==='private';
    }
  }
  const panels=graph.nodes.find(n=>n.id===viewer)?.config.layout==='participants';
  const name=(id:string)=>state?.participants.find(p=>p.id===id)?.name ?? id;
  const live=attempts.filter(a=>a.status==='running' && a.partial!==undefined);
  const modelFor=(participant:string)=>{
    const projection=topology.nodes.find(n=>ancestors.has(n.id) && n.type==='core.conversation-project' && n.config.participant===participant);
    const edge=topology.edges.find(e=>e.enabled && e.source===projection?.id && e.sourcePort==='input' && ancestors.has(e.target));
    return edge ? attempts.filter(a=>a.nodeId===edge.target &&
      (a.status==='running' || a.request || a.outputs || a.error)).at(-1) : undefined;
  };
  function eventCard(e:ConversationEvent) {
    return <article key={e.id} className={'conversation-message '+(state?.participants.find(p=>p.id===e.sender)?.kind==='human'?'from-human':'')}>
      <header><strong>{name(e.sender)}</strong><small>Turn {e.turn} · To {e.recipients.map(name).join(', ') || 'nobody'}</small></header>
      <div className="conversation-reading"><Markdown text={e.content}/></div>
      {locate && <button className="conversation-source" onClick={()=>locate(e.source.nodeId)}>Locate source</button>}
    </article>;
  }
  function streamCard(a:Attempt) {
    const privateInput=Object.values(a.inputs).flat().some(v=>v.metadata?.sensitivity==='private');
    const body=<><strong>Streaming · uncommitted</strong><Markdown text={a.partial ?? ''}/></>;
    return <article className="conversation-message streaming" key={a.id ?? a.nodeId}>
      {privateInput?<details><summary>Private stream · reveal</summary>{body}</details>:body}
    </article>;
  }
  const content=panels && state ? <>
    <div className="conversation-events">{state.events.filter(e=>state?.participants.find(p=>p.id===e.sender)?.kind==='human').map(eventCard)}</div>
    <div className="conversation-panels">{state.participants.filter(p=>p.kind==='model').map(p=>{
      const a=modelFor(p.id);
      const messages=state!.events.filter(e=>e.sender===p.id);
      const last=messages.at(-1);
      const human=state!.events.findLast(e=>state!.participants.find(person=>person.id===e.sender)?.kind==='human');
      const pending=human && (!last || last.turn<human.turn);
      const status=a?.status==='running' ? 'Running' : pending ?
        (human.recipients.includes(p.id)?'Awaiting response':'Not addressed this turn') :
        a?.status==='succeeded'?'Completed':a?.status.replaceAll('_',' ') ?? 'Not run';
      return <section className="conversation-panel" key={p.id} data-participant={p.id}>
        <header><h3>{p.name}</h3><small>{a?.provider?.model ?? 'Model not run'}</small></header>
        <p className="conversation-status">{status}</p>
        {a?.status==='running' && a.partial!==undefined ? streamCard(a) : null}
        {last && eventCard(last)}
        {messages.length>1 && <details><summary>Previous responses ({messages.length-1})</summary>
          {messages.slice(0,-1).map(eventCard)}</details>}
        {!last && !a?.partial && <p className="result-state">No committed response.</p>}
      </section>;
    })}</div>
  </> : <>
    <div className="conversation-events">{state?.events.map(eventCard)}</div>
    {live.map(a=>{
      const edge=topology.edges.find(e=>e.enabled && e.target===a.nodeId && e.targetPort==='input');
      const participant=topology.nodes.find(n=>n.id===edge?.source)?.config.participant;
      return <div key={a.id ?? a.nodeId}><strong>{name(String(participant ?? a.label ?? a.nodeId))}</strong>{streamCard(a)}</div>;
    })}
  </>;
  return <section className="conversation-view" aria-label="Conversation">
    {snapshotError && <p role="alert">{snapshotError}</p>}
    {run && !recorded && !snapshotError && <p>Loading recorded conversation…</p>}
    <p className="conversation-status" role="status">{run ? run.status.replaceAll('_',' ')+' · '+run.calls+' model calls' : 'No execution recorded'}</p>
    {privateState ? <details><summary>Private conversation · reveal</summary>{content}</details> : content}
    {state?.ended && <p>Session ended by the operator.</p>}
    {run?.loops && Object.values(run.loops).some(l=>l.reason==='iteration_limit') && <p>Configured round limit reached.</p>}
    {run?.status==='succeeded' && !state?.ended && run.loops && Object.values(run.loops).some(l=>l.reason==='condition') &&
      <p className="conversation-status">Configured stop condition met.</p>}
  </section>;
}
