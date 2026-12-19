import {randomUUID} from 'node:crypto';
import {conversationStateSchema} from '@circuits/contracts';
import type {ChatMaterial,ResponseEvidence,ChatMaterialSource,ChatWorkspaceInfo,ConversationEvent,ConversationState,RunScope,WorkflowRecord} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import type {SqliteRunRepository} from '../execution/infrastructure/sqlite.ts';
import {SafeError} from '../../shared/errors.ts';
import {ConversationRepository} from './repository.ts';

type Returned={event:ConversationEvent;sources:ChatMaterialSource[];privateState:boolean};
const fail=(message:string):never=>{throw new SafeError('CHAT',message,422);};
const emptyState=(w:WorkflowRecord):ConversationState=>{
  const initial=w.definition.nodes.find(n=>n.id==='initial');
  return conversationStateSchema.parse(JSON.parse(String(initial?.config.value ?? '{}')));
};
function append(state:ConversationState,event:ConversationEvent) {
  const turn=Math.max(1,...state.events.map(e=>e.turn))+(state.events.length && event.sender==='human'?1:0);
  state.events.push({...structuredClone(event),sequence:state.events.length+1,turn});
}
function copyEvents(base:ConversationState,events:ConversationEvent[]):ConversationState {
  const state={...structuredClone(base),events:[],ended:false} as ConversationState;
  for(const e of events) append(state,e);
  return conversationStateSchema.parse(state);
}
export class ChatWorkspaceService {
  readonly conversations:ConversationRepository;
  constructor(private store:Store,private runs:SqliteRunRepository,_workflow:(id:string)=>WorkflowRecord) {this.conversations=new ConversationRepository(store);}
  private chat(id:string) {return this.conversations.graph(this.conversations.get(id));}
  private local(id:string) {return this.conversations.get(id);}
  private latest(id:string) {return this.conversations.latest(id);}
  private returns(id:string,anchor?:string):Returned[] {
    return (this.store.db.prepare('SELECT body FROM conversation_returns WHERE conversation_id=? AND anchor_run IS ? ORDER BY rowid').all(this.local(id).id,anchor ?? null) as {body:string}[])
      .map(r=>JSON.parse(r.body) as Returned);
  }
  private recorded(id:string,runId?:string):{state:ConversationState;privateState:boolean} {
    const local=this.local(id),w=this.chat(id);
    if(!runId) {
      return {state:structuredClone(local?.seed ?? emptyState(w)),privateState:local?.privateState ?? (w.definition.nodes.find(n=>n.id==='initial')?.config.sensitivity==='private')};
    }
    const run=this.runs.get(runId);
    if(!this.conversations.belongs(runId,local.id) || !run.scope?.chatTurn || ['queued','running','waiting_for_human'].includes(run.status))
      fail('Select a finished turn of this chat');
    const values=run.attempts.filter(a=>a.status==='succeeded' && ['receive','append-assistant','viewer'].includes(a.nodeId))
      .flatMap(a=>Object.values(a.outputs ?? {}));
    const states=values.flatMap(v=>{const parsed=conversationStateSchema.safeParse(v.value);return parsed.success?[{state:parsed.data,privateState:v.metadata?.sensitivity==='private'}]:[];});
    const best=states.reduce<typeof states[number]|undefined>((a,b)=>!a || b.state.events.length>=a.state.events.length?b:a,undefined);
    if(best) return best;
    const snap=this.runs.snapshot(runId) as {workflow:WorkflowRecord};
    const initial=snap.workflow.definition.nodes.find(n=>n.id==='initial');
    if(!initial) return fail('No recorded chat history');
    return {state:emptyState(snap.workflow),privateState:initial.config.sensitivity==='private'};
  }
  private responseEvidence(id:string,state:ConversationState):Record<string,ResponseEvidence> {
    const saved=this.store.db.prepare('SELECT event_id,body FROM conversation_response_evidence WHERE conversation_id=?').all(id) as {event_id:string;body:string}[];
    const result:Record<string,ResponseEvidence>=Object.fromEntries(saved.map(r=>[r.event_id,JSON.parse(r.body)]));
    const wanted=new Set(state.events.map(e=>e.source.invocationId).filter(Boolean));
    const rows=this.store.db.prepare('SELECT r.id FROM runs r JOIN conversation_runs c ON c.run_id=r.id WHERE c.conversation_id=?').all(id) as {id:string}[];
    const byId=new Map<string,ResponseEvidence>();
    for(const row of rows) for(const a of this.runs.get(row.id).attempts) {
      const m=a.metrics;
      if(!a.id || !wanted.has(a.id) || !m || m.status!=='succeeded') continue;
      const generationMs=m.firstTokenMs!==undefined && m.elapsedMs!==undefined ? m.elapsedMs-m.firstTokenMs : undefined;
      const outputTokens=m.usageSource==='provider' && m.usageComplete ? m.usage?.output : undefined;
      byId.set(a.id,{model:m.reportedModel ?? m.requestedModel,reported:!!m.reportedModel,
        elapsedMs:m.elapsedMs,generationMs,outputTokens,
        tokensPerSecond:generationMs!==undefined && generationMs>0 && outputTokens!==undefined ? outputTokens*1000/generationMs : undefined});
    }
    for(const e of state.events) if(e.source.invocationId && byId.has(e.source.invocationId)) result[e.id]=byId.get(e.source.invocationId)!;
    return Object.fromEntries(Object.entries(result).filter(([id])=>state.events.some(e=>e.id===id)));
  }
  material(id:string,runId?:string):ChatMaterial {
    const local=this.local(id);
    id=local.id;
    const {state,privateState}=this.recorded(id,runId ?? this.latest(id));
    const pending=this.returns(id,runId ?? this.latest(id));
    const pendingIds:string[]=[];
    for(const r of pending) if(!state.events.some(e=>e.id===r.event.id)) {
      append(state,r.event);pendingIds.push(r.event.id);
    }
    const allReturns=(this.store.db.prepare('SELECT body FROM conversation_returns WHERE conversation_id=? ORDER BY rowid').all(id) as {body:string}[])
      .map(r=>JSON.parse(r.body) as Returned);
    return {state,responses:this.responseEvidence(id,state),privateState:privateState || pending.some(r=>r.privateState),pendingIds,
      ...(local?.parent?{parent:local.parent}:{}),origins:[...(local?.origins ?? []),...allReturns.map(r=>({eventId:r.event.id,sources:r.sources}))]};
  }
  create(id:string,input:{sourceRunId?:string;mode:'branch'|'transfer';eventIds:string[];edits?:Record<string,string>;summary?:string;includeOriginals?:boolean},_bindings:Record<string,string>,_freeName:(name:string)=>string):WorkflowRecord {
    const sourceId=id,source=this.chat(id),localSource=this.local(id);
    id=localSource.id;
    const material=this.material(id,input.sourceRunId);
    const ids=new Set(input.eventIds);
    if(ids.size!==input.eventIds.length || [...ids].some(id=>!material.state.events.some(e=>e.id===id))) fail('Select messages from the source chat');
    if(input.mode==='branch' && (input.eventIds.length!==1 || input.summary || input.edits)) fail('A branch requires one unchanged message');
    let selected=input.mode==='branch'
      ? material.state.events.slice(0,material.state.events.findIndex(e=>ids.has(e.id))+1)
      : material.state.events.filter(e=>ids.has(e.id));
    if(Object.keys(input.edits ?? {}).some(id=>!ids.has(id))) fail('Edits must refer to selected messages');
    selected=selected.map(e=>{const copy={...e,content:input.edits?.[e.id] ?? e.content}; if(input.mode==='transfer') delete copy.contextExcluded; return copy;});
    if(selected.some(e=>!e.content.trim()) || (input.summary!==undefined && !input.summary.trim())) fail('Transfer text cannot be empty');
    const ref=(eventId:string):ChatMaterialSource=>({chatId:sourceId,...(input.sourceRunId ?? this.latest(id)?{runId:input.sourceRunId ?? this.latest(id)}:{}),eventId});
    const origins:ChatWorkspaceInfo['origins']=[];
    const events:ConversationEvent[]=[];
    if(!input.summary || input.includeOriginals) for(const e of selected) {
      const eventId='copy-'+randomUUID();
      events.push({...e,id:eventId,source:{artifactId:eventId,nodeId:'chat-transfer'}});
      origins.push({eventId,sources:[ref(e.id)]});
    }
    if(input.summary) {
      const eventId='summary-'+randomUUID();
      events.push({id:eventId,sequence:1,turn:1,sender:'human',recipients:['assistant'],content:input.summary,source:{artifactId:eventId,nodeId:'chat-transfer'}});
      origins.push({eventId,sources:selected.map(e=>ref(e.id))});
    }
    const seed=copyEvents(material.state,events);
    const prefix=input.mode==='branch'?'Branch at message '+selected.at(-1)!.sequence+' · ':'Transfer · ';
    const base=prefix+localSource.name.slice(0,200-prefix.length);
    const names=new Set(this.conversations.list().map(c=>c.name));
    let name=base;
    for(let i=2;names.has(name);i++) name=base.slice(0,195)+' ('+i+')';
    const parent=input.mode==='branch'?{chatId:sourceId,name:localSource.name,
      ...(ref(input.eventIds[0]!).runId?{runId:ref(input.eventIds[0]!).runId}:{}),
      eventId:input.eventIds[0]!,sequence:material.state.events.find(e=>e.id===input.eventIds[0])?.sequence}:undefined;
    let createdId='';
    this.store.transaction(()=>{
      const created=this.conversations.create(source,name,{seed,privateState:material.privateState,origins,parent,bindings:this.conversations.bindings(id)});
      createdId=created.id;
      for(const origin of origins) {
        const sourceEvent=material.state.events.find(e=>e.id===origin.sources[0]?.eventId);
        const evidence=origin.sources.length===1 && sourceEvent && !input.edits?.[sourceEvent.id] && !input.summary ? material.responses?.[sourceEvent.id] : undefined;
        if(evidence) this.store.db.prepare('INSERT INTO conversation_response_evidence VALUES (?,?,?)').run(created.id,origin.eventId,JSON.stringify(evidence));
      }
    });
    return this.conversations.workspace(createdId);
  }

  returnToParent(id:string,input:{sourceRunId?:string;eventId:string;text:string}) {
    const local=this.local(id),parent=local?.parent;
    if(!parent) return fail('This chat has no parent');
    if(!input.text.trim()) return fail('Return text cannot be empty');
    const material=this.material(id,input.sourceRunId);
    if(!material.state.events.some(e=>e.id===input.eventId)) return fail('Select a result from this branch');
    const target=this.local(parent.chatId),anchor=this.latest(target.id);
    // Reading the target verifies that it has no active turn.
    this.recorded(target.id,anchor);
    const eventId='return-'+randomUUID();
    const item:Returned={event:{id:eventId,sequence:1,turn:1,sender:'human',recipients:['assistant'],content:input.text,
      source:{artifactId:eventId,nodeId:'chat-transfer'}},privateState:material.privateState,
      sources:[{chatId:id,...(input.sourceRunId ?? this.latest(id)?{runId:input.sourceRunId ?? this.latest(id)}:{}),eventId:input.eventId}]};
    this.store.db.prepare('INSERT INTO conversation_returns VALUES (?,?,?,?)').run(eventId,target.id,anchor ?? null,JSON.stringify(item));
    return {chatId:target.id};
  }
  prepare(w:WorkflowRecord,scope:RunScope):WorkflowRecord {
    if(!scope.chatTurn) return w;
    const local=this.local(scope.conversationId ?? w.id),pending=scope.editConversationEvent || scope.retryConversation ? [] : this.returns(local.id,scope.continueConversationFrom);
    if(local.workflowId!==w.id || local.revision!==w.revision) fail('Conversation graph revision changed');
    const result=structuredClone(w),initial=result.definition.nodes.find(n=>n.id==='initial')!;
    let state:ConversationState;
    if(!scope.continueConversationFrom) state=structuredClone(local?.seed ?? emptyState(w));
    else state=emptyState(result);
    if(scope.editConversationEvent && !scope.continueConversationFrom) {
      const index=state.events.findIndex(e=>e.id===scope.editConversationEvent && e.sender==='human');
      if(index<0) fail('Select a human message from this chat');
      state.events=state.events.slice(0,index);
    }
    let privateState=initial.config.sensitivity==='private' || (!scope.continueConversationFrom && !!local?.privateState);
    for(const r of pending) if(!state.events.some(e=>e.id===r.event.id)) {append(state,r.event);privateState ||= r.privateState;}
    const excluded=new Set(scope.excludedConversationEvents ?? []);
    if([...excluded].some(id=>id.startsWith('return-') && !state.events.some(e=>e.id===id))) fail('Unknown returned message');
    for(const e of state.events) {
      if(excluded.has(e.id)) e.contextExcluded=true;
      else if(scope.excludedConversationEvents) delete e.contextExcluded;
    }
    conversationStateSchema.parse(state);
    initial.config={value:JSON.stringify(state),...(privateState?{sensitivity:'private'}:{})};
    return result;
  }
}
