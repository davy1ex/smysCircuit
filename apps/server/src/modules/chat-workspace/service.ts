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
  private recorded(id:string,runId?:string,committedOnly=false):{state:ConversationState;privateState:boolean} {
    const local=this.local(id),w=this.chat(id);
    if(!runId) {
      return {state:structuredClone(local?.seed ?? emptyState(w)),privateState:local?.privateState ?? (w.definition.nodes.find(n=>n.id==='initial')?.config.sensitivity==='private')};
    }
    const run=this.runs.get(runId);
    if(!this.conversations.belongs(runId,local.id) || !run.scope?.chatTurn ||
      (!committedOnly && ['queued','running','waiting_for_human'].includes(run.status)))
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
  material(id:string,runId?:string,committedOnly=false):ChatMaterial {
    const local=this.local(id);
    id=local.id;
    const {state,privateState}=this.recorded(id,runId ?? this.latest(id),committedOnly);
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
  create(id:string,input:{sourceRunId?:string;mode:'branch'|'transfer';eventIds:string[];edits?:Record<string,string>;summary?:string;includeOriginals?:boolean;subject?:string},_bindings:Record<string,string>,_freeName:(name:string)=>string):WorkflowRecord {
    const sourceId=id,source=this.chat(id),localSource=this.local(id);
    id=localSource.id;
    const material=this.material(id,input.sourceRunId,input.mode==='branch');
    const ids=new Set(input.eventIds);
    if(ids.size!==input.eventIds.length || [...ids].some(id=>!material.state.events.some(e=>e.id===id))) fail('Select messages from the source chat');
    if(input.mode==='branch' && (input.eventIds.length!==1 || input.summary || input.edits)) fail('A branch requires one unchanged message');
    if(input.subject && input.mode!=='branch') fail('A discussion passage requires a branch');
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
      eventId:input.eventIds[0]!,sequence:material.state.events.find(e=>e.id===input.eventIds[0])?.sequence,
      ...(input.subject?{subject:input.subject}:{})}:undefined;
    let createdId='';
    this.store.transaction(()=>{
      const created=this.conversations.create(source,name,{seed,privateState:material.privateState,origins,parent,bindings:this.conversations.bindings(id)});
      createdId=created.id;
      // A branch inherits the source's explicitly pinned versions. Transfers remain independent.
      if(input.mode==='branch') this.store.db.prepare(
        'INSERT INTO conversation_markdown SELECT ?,artifact_id,revision FROM conversation_markdown WHERE conversation_id=?'
      ).run(created.id,id);

      for(const origin of origins) {
        const sourceEvent=material.state.events.find(e=>e.id===origin.sources[0]?.eventId);
        const evidence=origin.sources.length===1 && sourceEvent && !input.edits?.[sourceEvent.id] && !input.summary ? material.responses?.[sourceEvent.id] : undefined;
        if(evidence) this.store.db.prepare('INSERT INTO conversation_response_evidence VALUES (?,?,?)').run(created.id,origin.eventId,JSON.stringify(evidence));
      }
    });
    return this.conversations.workspace(createdId);
  }

  collect(id:string,input:{sources:{chatId:string;runId?:string;eventId:string;text?:string}[];summary?:string;includeOriginals?:boolean;providerId?:string|null}) {
    const destination=this.local(id),graph=this.chat(id);
    const seen=new Set<string>();
    let privateState=false;
    const selected=input.sources.map(source=>{
      const local=this.local(source.chatId);
      const runId=source.runId ?? this.latest(local.id);
      const key=local.id+'/'+(runId ?? '')+'/'+source.eventId;
      if(seen.has(key)) return fail('Select each fragment only once');
      seen.add(key);
      const material=this.material(local.id,runId);
      const event=material.state.events.find(e=>e.id===source.eventId);
      if(!event) return fail('A selected fragment is no longer available');
      const text=source.text ?? event.content;
      if(!text.trim()) return fail('Transfer text cannot be empty');
      privateState ||= material.privateState;
      return {event,text,ref:{chatId:local.id,...(runId?{runId}:{}),eventId:event.id},
        evidence:text===event.content?material.responses?.[event.id]:undefined};
    });
    if(input.summary!==undefined && !input.summary.trim()) return fail('Summary cannot be empty');
    const participants=new Set(destination.seed.participants.map(p=>p.id));
    if(selected.some(({event})=>!participants.has(event.sender) || event.recipients.some(id=>!participants.has(id))))
      return fail('Selected fragments use participants unavailable in this chat');
    if(selected.length===1000 && input.summary && input.includeOriginals) return fail('The new chat would exceed the message limit');
    const origins:ChatWorkspaceInfo['origins']=[];
    const events:ConversationEvent[]=[];
    const evidence:Record<string,ResponseEvidence>={};
    if(input.summary===undefined || input.includeOriginals) for(const item of selected) {
      const eventId='copy-'+randomUUID();
      const event={...item.event,id:eventId,content:item.text,source:{artifactId:eventId,nodeId:'chat-transfer'}};
      delete event.contextExcluded;
      events.push(event);origins.push({eventId,sources:[item.ref]});
      if(item.evidence) evidence[eventId]=item.evidence;
    }
    if(input.summary!==undefined) {
      const eventId='summary-'+randomUUID();
      events.push({id:eventId,sequence:1,turn:1,sender:'human',recipients:['assistant'],content:input.summary,source:{artifactId:eventId,nodeId:'chat-transfer'}});
      origins.push({eventId,sources:selected.map(s=>s.ref)});
    }
    const seed=copyEvents(destination.seed,events);
    const bindings=this.conversations.bindings(destination.id);
    if(input.providerId!==undefined) {
      const alias=String(graph.definition.nodes.find(n=>n.id==='model-assistant')?.config.profileAlias ?? '');
      if(!alias) return fail('This chat has no model binding');
      if(input.providerId) bindings[alias]=input.providerId;
      else delete bindings[alias];
    }
    const base=('Transfer · '+destination.name).slice(0,200);
    const names=new Set(this.conversations.list().map(c=>c.name));
    let name=base;
    for(let i=2;names.has(name);i++) name=base.slice(0,195)+' ('+i+')';
    let createdId='';
    this.store.transaction(()=>{
      const created=this.conversations.create(graph,name,{seed,privateState,origins,bindings});
      createdId=created.id;
      for(const [eventId,body] of Object.entries(evidence))
        this.store.db.prepare('INSERT INTO conversation_response_evidence VALUES (?,?,?)').run(created.id,eventId,JSON.stringify(body));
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
    // A confirmed return is stored separately and enters the next turn, even
    // when the parent is currently generating from its frozen snapshot.
    this.recorded(target.id,anchor,true);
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
    // A stale browser must not reintroduce a detached or replaced document.
    const pins=this.store.db.prepare('SELECT artifact_id,revision FROM conversation_markdown WHERE conversation_id=?')
      .all(local.id) as {artifact_id:string;revision:number}[];
    const selected=new Set<string>();
    for(const source of scope.chatKnowledge ?? []) if(source.kind==='artifact') {
      if(selected.has(source.artifactId) || !pins.some(p=>p.artifact_id===source.artifactId && p.revision===source.revision))
        throw new SafeError('STALE','Document selection changed. Reopen the conversation to review its pins.',409);
      selected.add(source.artifactId);
    }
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
