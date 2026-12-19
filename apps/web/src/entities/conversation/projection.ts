import {conversationStateSchema} from '@circuits/contracts';
import type {Attempt,ConversationEvent,ConversationState,Run,Workflow} from '@circuits/contracts';

export type ParticipantCell={participant:ConversationState['participants'][number];event?:ConversationEvent;attempt?:Attempt;status:string};
export type ConversationRound={turn:number;events:ConversationEvent[];cells:ParticipantCell[]};
export function conversationProjection(graph:Workflow,run:Run|undefined,viewer:string,override?:{state:ConversationState;privateState:boolean}) {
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
  if(override) {state=override.state;privateState=override.privateState;}
  const participants=state?.participants.filter(p=>p.kind==='model') ?? [];
  const nodeFor=(id:string)=>{
    const projection=graph.nodes.find(n=>ancestors.has(n.id) && n.type==='core.conversation-project' && n.config.participant===id);
    const direct=graph.edges.find(e=>e.enabled && e.source===projection?.id && e.sourcePort==='input' && ancestors.has(e.target))?.target;
    if(direct) return direct;
    const append=graph.nodes.find(n=>ancestors.has(n.id) && n.type==='core.conversation-append' && n.config.sender===id);
    return graph.edges.find(e=>e.enabled && e.target===append?.id && e.targetPort==='message' && ancestors.has(e.source))?.source;
  };
  const events=state?.events ?? [];
  // A conversation turn can continue across runs. Loop iterations start at 1
  // for each run, so they cannot identify the turn shown by the viewer.
  const resolvedTurns=new Map<Attempt,number>();
  const turnFor=(attempt:Attempt)=>{
    const cached=resolvedTurns.get(attempt);
    if(cached!==undefined) return cached;
    const projection=graph.nodes.find(n=>n.type==='core.conversation-project' && nodeFor(String(n.config.participant))===attempt.nodeId);
    const source=projection && attempts.findLast(a=>a.nodeId===projection.id && a.iteration===attempt.iteration);
    const input=source?.outputs?.active ?? source?.inputs.state?.[0];
    const projected=conversationStateSchema.safeParse(input?.value);
    const turn=(projected.success ? projected.data.events.at(-1)?.turn : undefined) ??
      events.at(-1)?.turn ?? attempt.iteration ?? 1;
    resolvedTurns.set(attempt,turn);
    return turn;
  };
  const running=attempts.filter(a=>a.status==='running' && (a.request || a.partial!==undefined));
  const turns=[...new Set([...events.map(e=>e.turn),...running.map(turnFor)])].sort((a,b)=>a-b);
  const rounds:ConversationRound[]=turns.map(turn=>{
    const messages=events.filter(e=>e.turn===turn);
    const cells=participants.map(participant=>{
      const event=messages.findLast(e=>e.sender===participant.id);
      const addressed=messages.some(e=>e.recipients.includes(participant.id));
      const node=nodeFor(participant.id);
      const active=running.findLast(a=>a.nodeId===node && turnFor(a)===turn);
      const stopped=attempts.findLast(a=>a.nodeId===node && turnFor(a)===turn &&
        ['cancelled','interrupted','failed','limited'].includes(a.status));
      const attempt=active ?? stopped ?? (event ? (event.source.invocationId ? attempts.find(a=>a.id===event.source.invocationId) : undefined) :
        attempts.findLast(a=>a.nodeId===node && turnFor(a)===turn));
      const status=active?'Generating':stopped?.status==='failed'?'Failed':stopped?'Stopped':event?'Completed':!addressed?'Not addressed':
        attempt?.status==='running'?'Generating':attempt?.status==='queued'?'Queued':
        attempt?.status==='failed'?'Failed':attempt?.status==='cancelled' || attempt?.status==='interrupted'?'Stopped':
        attempt?.status==='limited'?'Stopped':attempt?.status==='skipped' || run?.status==='failed'?'Not run':
        run?.status==='cancelled' || run?.status==='interrupted'?'Stopped':'Awaiting response';
      return {participant,event,attempt,status};
    });
    return {turn,events:messages,cells};
  });
  return {state,privateState,rounds,participants,attempts,ancestors,nodeFor,turnFor};
}
export {participantColor} from '../../shared/participant-color.ts';
