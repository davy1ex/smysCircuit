import {randomUUID} from 'node:crypto';
import {conversationStateSchema,isConventionalChat} from '@circuits/contracts';
import type {ChatMaterial,ChatMaterialSource,ChatWorkspaceInfo,ConversationEvent,ConversationState,RunScope,WorkflowRecord} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import type {SqliteRunRepository} from '../execution/infrastructure/sqlite.ts';
import {SafeError} from '../../shared/errors.ts';

type LocalChat=ChatWorkspaceInfo & {seed:ConversationState;privateState:boolean};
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
  constructor(private store:Store,private runs:SqliteRunRepository,private workflow:(id:string)=>WorkflowRecord) {}
  private chat(id:string) {
    const w=this.workflow(id);
    if(!isConventionalChat(w.definition)) fail('Select a conventional chat');
    return w;
  }
  private local(id:string):LocalChat|undefined {
    const row=this.store.db.prepare('SELECT body FROM chat_workspace WHERE workflow_id=?').get(id) as {body:string}|undefined;
    return row?JSON.parse(row.body) as LocalChat:undefined;
  }
  private latest(id:string):string|undefined {
    const row=this.store.db.prepare("SELECT id FROM runs WHERE workflow_id=? AND json_extract(body,'$.scope.chatTurn')=1 ORDER BY rowid DESC LIMIT 1").get(id) as {id:string}|undefined;
    return row?.id;
  }
  private returns(id:string,anchor?:string):Returned[] {
    return (this.store.db.prepare('SELECT body FROM chat_returns WHERE workflow_id=? AND anchor_run IS ? ORDER BY rowid').all(id,anchor ?? null) as {body:string}[])
      .map(r=>JSON.parse(r.body) as Returned);
  }
  private recorded(w:WorkflowRecord,runId?:string):{state:ConversationState;privateState:boolean} {
    if(!runId) {
      const local=this.local(w.id);
      return {state:structuredClone(local?.seed ?? emptyState(w)),privateState:local?.privateState ?? (w.definition.nodes.find(n=>n.id==='initial')?.config.sensitivity==='private')};
    }
    const run=this.runs.get(runId);
    if(run.workflowId!==w.id || !run.scope?.chatTurn || ['queued','running','waiting_for_human'].includes(run.status))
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
  material(id:string,runId?:string):ChatMaterial {
    const w=this.chat(id),local=this.local(id);
    const {state,privateState}=this.recorded(w,runId ?? this.latest(id));
    const pending=this.returns(id,runId ?? this.latest(id));
    const pendingIds:string[]=[];
    for(const r of pending) if(!state.events.some(e=>e.id===r.event.id)) {
      append(state,r.event);pendingIds.push(r.event.id);
    }
    const allReturns=(this.store.db.prepare('SELECT body FROM chat_returns WHERE workflow_id=? ORDER BY rowid').all(id) as {body:string}[])
      .map(r=>JSON.parse(r.body) as Returned);
    return {state,privateState:privateState || pending.some(r=>r.privateState),pendingIds,
      ...(local?.parent?{parent:local.parent}:{}),origins:[...(local?.origins ?? []),...allReturns.map(r=>({eventId:r.event.id,sources:r.sources}))]};
  }
  create(id:string,input:{sourceRunId?:string;mode:'branch'|'transfer';eventIds:string[];edits?:Record<string,string>;summary?:string;includeOriginals?:boolean},bindings:Record<string,string>,freeName:(name:string)=>string):WorkflowRecord {
    const source=this.chat(id), material=this.material(id,input.sourceRunId);
    const ids=new Set(input.eventIds);
    if(ids.size!==input.eventIds.length || [...ids].some(id=>!material.state.events.some(e=>e.id===id))) fail('Select messages from the source chat');
    if(input.mode==='branch' && (input.eventIds.length!==1 || input.summary || input.edits)) fail('A branch requires one unchanged message');
    let selected=input.mode==='branch'
      ? material.state.events.slice(0,material.state.events.findIndex(e=>ids.has(e.id))+1)
      : material.state.events.filter(e=>ids.has(e.id));
    if(Object.keys(input.edits ?? {}).some(id=>!ids.has(id))) fail('Edits must refer to selected messages');
    selected=selected.map(e=>{const copy={...e,content:input.edits?.[e.id] ?? e.content}; if(input.mode==='transfer') delete copy.contextExcluded; return copy;});
    if(selected.some(e=>!e.content.trim()) || (input.summary!==undefined && !input.summary.trim())) fail('Transfer text cannot be empty');
    const ref=(eventId:string):ChatMaterialSource=>({chatId:id,...(input.sourceRunId ?? this.latest(id)?{runId:input.sourceRunId ?? this.latest(id)}:{}),eventId});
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
    const newId=randomUUID(), definition=structuredClone(source.definition);
    const prefix=input.mode==='branch'?'Branch at message '+selected.at(-1)!.sequence+' · ':'Transfer · ';
    definition.name=freeName(prefix+source.definition.name.slice(0,200-prefix.length));
    const initial=definition.nodes.find(n=>n.id==='initial')!;
    initial.config={value:JSON.stringify({...emptyState(source),events:[],ended:false})};
    const local:LocalChat={seed,privateState:material.privateState,origins,
      ...(input.mode==='branch'?{parent:{chatId:id,name:source.definition.name,...(ref(input.eventIds[0]!).runId?{runId:ref(input.eventIds[0]!).runId}:{}),eventId:input.eventIds[0]!,sequence:material.state.events.find(e=>e.id===input.eventIds[0])?.sequence}}:{})};
    this.store.transaction(()=>{
      this.store.db.prepare('INSERT INTO workflows VALUES (?,?,?)').run(newId,1,JSON.stringify(definition));
      this.store.db.prepare('INSERT INTO chat_workspace VALUES (?,?)').run(newId,JSON.stringify(local));
      for(const [alias,provider] of Object.entries(bindings)) this.store.db.prepare('INSERT INTO provider_bindings VALUES (?,?,?)').run(newId,alias,provider);
    });
    return this.workflow(newId);
  }
  returnToParent(id:string,input:{sourceRunId?:string;eventId:string;text:string}) {
    const local=this.local(id),parent=local?.parent;
    if(!parent) return fail('This chat has no parent');
    if(!input.text.trim()) return fail('Return text cannot be empty');
    const material=this.material(id,input.sourceRunId);
    if(!material.state.events.some(e=>e.id===input.eventId)) return fail('Select a result from this branch');
    const target=this.chat(parent.chatId),anchor=this.latest(target.id);
    // Reading the target verifies that it has no active turn.
    this.recorded(target,anchor);
    const eventId='return-'+randomUUID();
    const item:Returned={event:{id:eventId,sequence:1,turn:1,sender:'human',recipients:['assistant'],content:input.text,
      source:{artifactId:eventId,nodeId:'chat-transfer'}},privateState:material.privateState,
      sources:[{chatId:id,...(input.sourceRunId ?? this.latest(id)?{runId:input.sourceRunId ?? this.latest(id)}:{}),eventId:input.eventId}]};
    this.store.db.prepare('INSERT INTO chat_returns VALUES (?,?,?,?)').run(eventId,target.id,anchor ?? null,JSON.stringify(item));
    return {chatId:target.id};
  }
  prepare(w:WorkflowRecord,scope:RunScope):WorkflowRecord {
    if(!scope.chatTurn) return w;
    const local=this.local(w.id),pending=scope.editConversationEvent || scope.retryConversation ? [] : this.returns(w.id,scope.continueConversationFrom);
    if(!local && !pending.length && !scope.excludedConversationEvents?.some(id=>id.startsWith('return-'))) {
      if(scope.editConversationEvent && !scope.continueConversationFrom) fail('Select a message from this chat');
      return w;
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
