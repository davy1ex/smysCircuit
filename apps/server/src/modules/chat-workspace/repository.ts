import {randomUUID} from 'node:crypto';
import {conversationStateSchema} from '@circuits/contracts';
import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import type {WorkflowRecord,Workflow,ConversationState,ChatWorkspaceInfo} from '@circuits/contracts';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';

export type ConversationRecord={id:string;workflowId:string;revision:number;name:string;seed:ConversationState;
  privateState:boolean;parent?:ChatWorkspaceInfo['parent'];origins:ChatWorkspaceInfo['origins'];viewport?:Workflow['viewport']};
type Row={id:string;workflow_id:string;revision:number;name:string;seed:string;private_state:number;parent:string|null;origins:string;viewport:string|null};
export class ConversationRepository {
  constructor(private store:Store) {}
  find(id:string):ConversationRecord|undefined {
    const row=this.store.db.prepare('SELECT * FROM conversations WHERE id=? OR id=(SELECT conversation_id FROM conversation_aliases WHERE legacy_id=?)').get(id,id) as Row|undefined;
    if(!row) return;
    return {id:row.id,workflowId:row.workflow_id,revision:row.revision,name:row.name,seed:JSON.parse(row.seed),
      privateState:!!row.private_state,...(row.parent?{parent:JSON.parse(row.parent)}:{}),origins:JSON.parse(row.origins),
      ...(row.viewport?{viewport:JSON.parse(row.viewport)}:{})};
  }
  get(id:string) {
    const c=this.find(id);
    if(!c) {
      if(this.store.db.prepare('SELECT 1 FROM conversation_tombstones WHERE id=?').get(id))
        throw new SafeError('DELETED','Source conversation was deleted',410);
      throw new SafeError('NOT_FOUND','Conversation not found',404);
    }
    return c;
  }
  list() {
    return (this.store.db.prepare('SELECT id,name,workflow_id,revision FROM conversations ORDER BY rowid DESC').all() as
      {id:string;name:string;workflow_id:string;revision:number}[]).map(r=>({id:r.id,name:r.name,workflowId:r.workflow_id,revision:r.revision}));
  }
  graph(c:ConversationRecord):WorkflowRecord {
    const row=this.store.db.prepare('SELECT definition FROM workflow_versions WHERE workflow_id=? AND revision=?')
      .get(c.workflowId,c.revision) as {definition:string}|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Graph revision not found',404);
    const definition=JSON.parse(row.definition) as Workflow;
    if(c.viewport) definition.viewport=c.viewport;
    return {id:c.workflowId,revision:c.revision,definition};
  }
  workspace(id:string):WorkflowRecord {
    const c=this.get(id), graph=this.graph(c);
    // The editor document is keyed by conversation while the stored graph retains its own identity.
    return {...graph,id:c.id,definition:{...graph.definition,name:c.name}};
  }
  create(w:WorkflowRecord,name:string,options:{seed?:ConversationState;privateState?:boolean;parent?:ChatWorkspaceInfo['parent'];origins?:ChatWorkspaceInfo['origins'];bindings?:Record<string,string>}={}) {
    if(!isConventionalChat(w.definition)) throw new SafeError('CHAT','Select a conventional chat graph',422);
    const initial=w.definition.nodes.find(n=>n.id==='initial')!;
    const parsed=conversationStateSchema.parse(JSON.parse(String(initial.config.value)));
    const seed=options.seed ?? {...parsed,events:[],ended:false};
    const id=randomUUID();
    this.store.db.prepare('INSERT INTO conversations(id,workflow_id,revision,name,seed,private_state,parent,origins,viewport) VALUES (?,?,?,?,?,?,?,?,?)').run(id,w.id,w.revision,name,
      JSON.stringify(seed),Number(options.privateState ?? (initial.config.sensitivity==='private')),options.parent?JSON.stringify(options.parent):null,
      JSON.stringify(options.origins ?? []),null);
    if(options.bindings) this.setBindings(id,options.bindings);
    else this.store.db.prepare('INSERT INTO conversation_bindings SELECT ?,alias,provider_id FROM provider_bindings WHERE workflow_id=?').run(id,w.id);
    return this.get(id);
  }
  bindings(id:string):Record<string,string> {
    return Object.fromEntries((this.store.db.prepare('SELECT alias,provider_id FROM conversation_bindings WHERE conversation_id=?')
      .all(this.get(id).id) as {alias:string;provider_id:string}[]).map(r=>[r.alias,r.provider_id]));
  }
  setBindings(id:string,bindings:Record<string,string>) {
    const cid=this.get(id).id;
    this.store.db.prepare('DELETE FROM conversation_bindings WHERE conversation_id=?').run(cid);
    for(const [alias,provider] of Object.entries(bindings))
      this.store.db.prepare('INSERT INTO conversation_bindings VALUES (?,?,?)').run(cid,alias,provider);
  }
  belongs(runId:string,conversationId:string) {
    return !!this.store.db.prepare('SELECT 1 FROM conversation_runs WHERE run_id=? AND conversation_id=?').get(runId,this.get(conversationId).id);
  }
  latest(id:string):string|undefined {
    return (this.store.db.prepare('SELECT r.id FROM runs r JOIN conversation_runs c ON c.run_id=r.id WHERE c.conversation_id=? ORDER BY r.rowid DESC LIMIT 1')
      .get(this.get(id).id) as {id:string}|undefined)?.id;
  }
  adopt(id:string,revision:number) {
    const c=this.get(id);
    const row=this.store.db.prepare('SELECT definition FROM workflow_versions WHERE workflow_id=? AND revision=?').get(c.workflowId,revision) as {definition:string}|undefined;
    if(!row || !isConventionalChat(JSON.parse(row.definition))) throw new SafeError('CHAT','Revision does not support conventional chat',422);
    this.store.db.prepare('UPDATE conversations SET revision=? WHERE id=?').run(revision,c.id);
  }
  viewport(id:string,viewport:Workflow['viewport']) {
    this.store.db.prepare('UPDATE conversations SET viewport=? WHERE id=?').run(JSON.stringify(viewport),this.get(id).id);
  }
}
