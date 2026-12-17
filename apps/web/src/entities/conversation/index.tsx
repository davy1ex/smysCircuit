import {conversationStateSchema} from '@circuits/contracts';
import type {ConversationState,Run,Workflow} from '@circuits/contracts';
import {Markdown} from '../markdown/index.tsx';

export function ConversationView({graph,run,viewer,locate}:{graph:Workflow;run?:Run;viewer:string;locate?:(id:string)=>void}) {
  const ancestors=new Set([viewer]);
  for(let changed=true;changed;) {
    changed=false;
    for(const e of graph.edges) if(e.enabled && ancestors.has(e.target) && !ancestors.has(e.source)) {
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
  const live=attempts.filter(a=>a.status==='running' && a.partial!==undefined);
  const name=(id:string)=>state?.participants.find(p=>p.id===id)?.name ?? id;
  return <section className="conversation-view" aria-label="Conversation">
    <p role="status">{run ? run.status.replaceAll('_',' ')+' · '+run.calls+' model calls' : 'No execution recorded'}</p>
    {privateState ? <details><summary>Private conversation · reveal</summary><ConversationEvents state={state} name={name} locate={locate}/></details> :
      <ConversationEvents state={state} name={name} locate={locate}/>}
    {live.map(a=>{
      const edge=graph.edges.find(e=>e.enabled && e.target===a.nodeId && e.targetPort==='input');
      const participant=graph.nodes.find(n=>n.id===edge?.source)?.config.participant;
      const privateInput=Object.values(a.inputs).flat().some(v=>v.metadata?.sensitivity==='private');
      const body=<><strong>{name(String(participant ?? a.label ?? a.nodeId))} · streaming, uncommitted</strong><Markdown text={a.partial ?? ''}/></>;
      return <article className="conversation-message" key={a.id ?? a.nodeId}>{privateInput?<details><summary>Private stream · reveal</summary>{body}</details>:body}</article>;
    })}
    {state?.ended && <p>Session ended by the operator.</p>}
    {run?.loops && Object.values(run.loops).some(l=>l.reason==='iteration_limit') && <p>Configured round limit reached.</p>}
  </section>;
}
function ConversationEvents({state,name,locate}:{state?:ConversationState;name:(id:string)=>string;locate?:(id:string)=>void}) {
  return <div className="conversation-events">{state?.events.map(e=><article key={e.id} className="conversation-message">
    <header><strong>{name(e.sender)}</strong><small>Turn {e.turn} · To {e.recipients.map(name).join(', ') || 'nobody'}</small></header>
    <Markdown text={e.content}/>
    {locate && <button onClick={()=>locate(e.source.nodeId)}>Locate source</button>}
  </article>)}</div>;
}
