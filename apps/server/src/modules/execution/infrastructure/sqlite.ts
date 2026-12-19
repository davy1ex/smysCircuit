import type { ArtifactValue, Run, RunEvent, Interaction } from '@circuits/contracts';
import type { RunRepository } from '../domain/repository.ts';
import type { Store } from '../../../shared/store.ts';
import { SafeError } from '../../../shared/errors.ts';

export class SqliteRunRepository implements RunRepository {
  constructor(private store:Store) {}
  belongsToConversation(runId:string,conversationId:string) {
    return !!this.store.db.prepare('SELECT 1 FROM conversation_runs WHERE run_id=? AND conversation_id=?').get(runId,conversationId);
  }
  unfinished(): Run[] {
    return (this.store.db.prepare("SELECT id FROM runs WHERE status IN ('queued','running','waiting_for_human')").all() as {id:string}[]).map(r=>this.get(r.id));
  }
  snapshot(id:string):unknown {
    const row=this.store.db.prepare('SELECT snapshot FROM runs WHERE id=?').get(id) as {snapshot:string};
    return JSON.parse(row.snapshot);
  }
  suspend(i:Interaction, continuation:unknown) {
    this.store.db.prepare('INSERT INTO interactions VALUES (?,?,?,?,?,?,?)').run(i.id,i.runId,i.workflowId,i.nodeId,'pending',JSON.stringify(i),JSON.stringify(continuation));
  }
  interaction(id:string) {
    const row=this.store.db.prepare('SELECT body,state,continuation FROM interactions WHERE id=?').get(id) as {body:string;state:string;continuation:string}|undefined;
    if (!row) throw new SafeError('NOT_FOUND','Interaction not found',404);
    return {interaction:JSON.parse(row.body) as Interaction,state:row.state,continuation:JSON.parse(row.continuation) as unknown};
  }
  resolve(i:Interaction,state:string) {
    const result=this.store.db.prepare("UPDATE interactions SET state=?,body=? WHERE id=? AND state='pending'").run(state,JSON.stringify(i),i.id);
    if (!result.changes) throw new SafeError('STALE','Interaction is no longer pending',409);
  }
  get(id:string): Run {
    const row=this.store.db.prepare('SELECT body FROM runs WHERE id=?').get(id) as {body:string}|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Run not found',404);
    const run=JSON.parse(row.body) as Run;
    const link=this.store.db.prepare('SELECT conversation_id FROM conversation_runs WHERE run_id=?').get(id) as {conversation_id:string}|undefined;
    return link?{...run,conversationId:link.conversation_id}:run;
  }
  events(id:string,after:number): RunEvent[] {
    this.get(id);
    return (this.store.db.prepare('SELECT body FROM events WHERE run_id=? AND seq>? ORDER BY seq LIMIT 500').all(id,after) as {body:string}[]).map(r=>JSON.parse(r.body) as RunEvent);
  }
  transaction(fn:()=>void) { this.store.transaction(fn); }
  insert(run:Run,snapshot:unknown) {
    this.store.db.prepare('INSERT INTO runs VALUES (?,?,?,?,?)').run(run.id,run.workflowId,run.status,JSON.stringify(snapshot),JSON.stringify(run));
    if(run.conversationId) this.store.db.prepare('INSERT INTO conversation_runs VALUES (?,?)').run(run.id,run.conversationId);
  }
  save(run:Run) {
    this.store.db.prepare('UPDATE runs SET status=?,body=? WHERE id=?').run(run.status,JSON.stringify(run),run.id);
  }
  event(id:string,type:string,nodeId:string|undefined,data:Record<string,unknown>) {
    const row=this.store.db.prepare('SELECT COALESCE(MAX(seq),0)+1 AS seq FROM events WHERE run_id=?').get(id) as {seq:number};
    const ev:RunEvent={seq:row.seq,at:new Date().toISOString(),type,...(nodeId?{nodeId}:{}),data};
    this.store.db.prepare('INSERT INTO events VALUES (?,?,?)').run(id,ev.seq,JSON.stringify(ev));
  }
  artifact(runId:string,nodeId:string,port:string,value:ArtifactValue) {
    this.store.db.prepare('INSERT INTO artifacts VALUES (?,?,?,?,?)').run(value.id!,runId,nodeId,port,JSON.stringify(value));
  }
  pins(workflowId:string) {
    return Object.fromEntries((this.store.db.prepare('SELECT node_id,run_id FROM pins WHERE workflow_id=?').all(workflowId) as {node_id:string;run_id:string}[]).map(r=>[r.node_id,r.run_id]));
  }
  setPin(workflowId:string,nodeId:string,runId?:string) {
    if (!runId) this.store.db.prepare('DELETE FROM pins WHERE workflow_id=? AND node_id=?').run(workflowId,nodeId);
    else this.store.db.prepare('INSERT INTO pins VALUES (?,?,?) ON CONFLICT(workflow_id,node_id) DO UPDATE SET run_id=excluded.run_id').run(workflowId,nodeId,runId);
  }
}
