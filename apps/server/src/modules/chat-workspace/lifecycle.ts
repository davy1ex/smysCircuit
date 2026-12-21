import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import {randomUUID,createHash} from 'node:crypto';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';
import type {ConversationRepository} from './repository.ts';

export class WorkspaceLifecycle {
  constructor(private store:Store,private chats:ConversationRepository) {}
  private get db(){return this.store.db;}
  navigation() {
    const projects=this.db.prepare('SELECT * FROM workspace_projects ORDER BY name').all();
    const pipelines=this.db.prepare(`SELECT w.id,w.revision,w.definition,json_extract(w.definition,'$.name') AS name,p.project_id AS projectId
      FROM workflows w LEFT JOIN workspace_pipelines p ON p.workflow_id=w.id ORDER BY name`).all();
    const conversations=this.db.prepare('SELECT id,name,workflow_id AS workflowId,revision,parent,lifecycle FROM conversations ORDER BY rowid DESC').all() as
      {id:string;name:string;workflowId:string;revision:number;parent:string|null;lifecycle:string}[];
    return {projects,pipelines:(pipelines as unknown as {id:string;revision:number;definition:string;name:string;projectId:string|null}[]).map(({definition,...p})=>({...p,chatCompatible:isConventionalChat(JSON.parse(definition))})),conversations:conversations.map(c=>({...c,parentId:c.parent?JSON.parse(c.parent).chatId:null,parent:undefined}))};
  }
  project(name:string,id?:string) {
    if(id) {
      if(!this.db.prepare('UPDATE workspace_projects SET name=? WHERE id=?').run(name,id).changes) throw new SafeError('NOT_FOUND','Project not found',404);
    } else this.db.prepare('INSERT INTO workspace_projects VALUES (?,?)').run(randomUUID(),name);
    return this.navigation();
  }
  assign(workflowId:string,projectId:string|null) {
    if(!this.db.prepare('SELECT 1 FROM workflows WHERE id=?').get(workflowId)) throw new SafeError('NOT_FOUND','Pipeline not found',404);
    if(projectId && !this.db.prepare('SELECT 1 FROM workspace_projects WHERE id=?').get(projectId)) throw new SafeError('NOT_FOUND','Project not found',404);
    if(projectId) this.db.prepare('INSERT OR REPLACE INTO workspace_pipelines VALUES (?,?)').run(workflowId,projectId);
    else this.db.prepare('DELETE FROM workspace_pipelines WHERE workflow_id=?').run(workflowId);
    return this.navigation();
  }
  update(id:string,patch:{name?:string;lifecycle?:'active'|'archived'}) {
    const c=this.chats.get(id);
    this.db.prepare('UPDATE conversations SET name=coalesce(?,name),lifecycle=coalesce(?,lifecycle) WHERE id=?')
      .run(patch.name ?? null,patch.lifecycle ?? null,c.id);
    return this.navigation();
  }
  deletion(id:string) {
    const root=this.chats.get(id);
    const rows=this.db.prepare('SELECT id,name,parent FROM conversations').all() as {id:string;name:string;parent:string|null}[];
    const ids=new Set([root.id]);
    for(let changed=true;changed;) {
      changed=false;
      for(const row of rows) if(row.parent && ids.has(JSON.parse(row.parent).chatId) && !ids.has(row.id)) {ids.add(row.id);changed=true;}
    }
    const items=rows.filter(r=>ids.has(r.id)).map(({id,name})=>({id,name})).sort((a,b)=>a.id.localeCompare(b.id));
    const runs=(this.db.prepare(`SELECT r.id,r.status FROM runs r JOIN conversation_runs c ON c.run_id=r.id`).all() as {id:string;status:string}[])
      .filter(r=>!!this.db.prepare('SELECT conversation_id FROM conversation_runs WHERE run_id=?').get(r.id) &&
        ids.has((this.db.prepare('SELECT conversation_id FROM conversation_runs WHERE run_id=?').get(r.id) as {conversation_id:string}).conversation_id));
    const active=runs.some(r=>['queued','running','waiting_for_human'].includes(r.status));
    const token=createHash('sha256').update(JSON.stringify([items,runs.sort((a,b)=>a.id.localeCompare(b.id))])).digest('hex');
    const runIds=new Set(runs.map(r=>r.id));
    const counts={events:0,artifacts:0,interactions:0};
    for(const runId of runIds) for(const table of ['events','artifacts','interactions'] as const)
      counts[table]+=(this.db.prepare('SELECT count(*) AS n FROM '+table+' WHERE run_id=?').get(runId) as {n:number}).n;
    return {items,runCount:runs.length,counts,active,token};
  }
  delete(id:string,token:string) {
    this.store.transaction(()=>{
      const p=this.deletion(id);
      if(p.active) throw new SafeError('BUSY','Finish or stop active conversation turns first',409);
      if(p.token!==token) throw new SafeError('STALE','Conversation tree changed. Review deletion again.',409);
      for(const item of p.items) {
        const runIds=(this.db.prepare('SELECT run_id FROM conversation_runs WHERE conversation_id=?').all(item.id) as {run_id:string}[]).map(r=>r.run_id);
        for(const runId of runIds) {
          if(this.db.prepare('SELECT 1 FROM pins WHERE run_id=?').get(runId)) throw new SafeError('CONFLICT','A workflow pin references this conversation run',409);
          for(const table of ['events','artifacts','interactions'] as const) this.db.prepare('DELETE FROM '+table+' WHERE run_id=?').run(runId);
          this.db.prepare('DELETE FROM profile_applications WHERE run_id=?').run(runId);
          this.db.prepare('DELETE FROM runs WHERE id=?').run(runId);
        }
        this.db.prepare('INSERT OR REPLACE INTO conversation_tombstones VALUES (?,?)').run(item.id,item.name);
        this.db.prepare('DELETE FROM conversation_returns WHERE conversation_id=?').run(item.id);
        for(const alias of this.db.prepare('SELECT legacy_id FROM conversation_aliases WHERE conversation_id=?').all(item.id) as {legacy_id:string}[])
          this.db.prepare('INSERT OR REPLACE INTO conversation_tombstones VALUES (?,?)').run(alias.legacy_id,item.name);
        this.db.prepare('DELETE FROM conversation_aliases WHERE conversation_id=?').run(item.id);
        this.db.prepare('DELETE FROM conversations WHERE id=?').run(item.id);
      }
    });
    return this.navigation();
  }
  storage() {
    const scalar=(sql:string)=>this.db.prepare(sql).get() as Record<string,number>;
    return {database:scalar('SELECT page_count * page_size AS bytes FROM pragma_page_count(), pragma_page_size()'),
      events:this.db.prepare(`SELECT coalesce(json_extract(body,'$.type'),'unknown') AS type,count(*) AS count,
        sum(length(cast(body AS blob))) AS bytes FROM events GROUP BY 1 ORDER BY bytes DESC`).all(),
      artifacts:this.db.prepare(`SELECT coalesce(json_extract(body,'$.type'),'unknown') AS type,count(*) AS count,
        sum(length(cast(body AS blob))) AS bytes FROM artifacts GROUP BY 1 ORDER BY bytes DESC`).all()};
  }
}
