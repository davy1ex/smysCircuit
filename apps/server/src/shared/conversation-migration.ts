import type {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {conversationStateSchema} from '@circuits/contracts';
import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import type {Workflow,ConversationState} from '@circuits/contracts';

type Row={id:string;revision:number;definition:string};
type Legacy={seed?:ConversationState;privateState?:boolean;parent?:{chatId:string};origins?:{sources:{chatId:string}[]}[]};
const initial=(g:Workflow)=>conversationStateSchema.parse(JSON.parse(String(g.nodes.find(n=>n.id==='initial')?.config.value ?? '{}')));
function comparable(g:Workflow) {
  const copy=structuredClone(g);
  copy.name='';
  copy.viewport={x:0,y:0,zoom:1};
  const node=copy.nodes.find(n=>n.id==='initial');
  if(node) node.config={};
  return JSON.stringify(copy);
}
// The legacy creator copied the graph, changed its name and cleared initial history.
// Require that exact signature and matching bindings before removing a graph.
export function migrateConversations(db:DatabaseSync) {
  if(db.prepare('SELECT 1 FROM migrations WHERE version=17').get()) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.exec(`
      CREATE TABLE workflow_versions (workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL, definition TEXT NOT NULL, PRIMARY KEY(workflow_id,revision));
      INSERT INTO workflow_versions SELECT id,revision,definition FROM workflows;
      CREATE TRIGGER workflow_version_insert AFTER INSERT ON workflows BEGIN
        INSERT INTO workflow_versions VALUES(new.id,new.revision,new.definition);
      END;
      CREATE TRIGGER workflow_version_update AFTER UPDATE OF revision ON workflows WHEN new.revision != old.revision BEGIN
        INSERT INTO workflow_versions VALUES(new.id,new.revision,new.definition);
      END;
      CREATE TABLE conversations (id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, revision INTEGER NOT NULL,
        name TEXT NOT NULL, seed TEXT NOT NULL, private_state INTEGER NOT NULL, parent TEXT, origins TEXT NOT NULL,
        viewport TEXT, FOREIGN KEY(workflow_id,revision) REFERENCES workflow_versions(workflow_id,revision));
      CREATE TABLE conversation_bindings (conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        alias TEXT NOT NULL, provider_id TEXT NOT NULL REFERENCES providers(id), PRIMARY KEY(conversation_id,alias));
      CREATE TABLE conversation_aliases (legacy_id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id), follow_setup INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE conversation_runs (run_id TEXT PRIMARY KEY REFERENCES runs(id) ON DELETE CASCADE,
        conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE);
      CREATE INDEX conversation_runs_by_chat ON conversation_runs(conversation_id);
      CREATE TABLE conversation_returns (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES conversations(id),
        anchor_run TEXT, body TEXT NOT NULL);
    `);
    const rows=db.prepare('SELECT * FROM workflows ORDER BY rowid').all() as Row[];
    const graphs=new Map<string,Workflow>();
    for(const row of rows) {
      try {const g=JSON.parse(row.definition) as Workflow; if(isConventionalChat(g)) {initial(g);graphs.set(row.id,g);}} catch {/* Non-chat legacy definitions remain untouched. */}
    }
    const locals=new Map((db.prepare('SELECT * FROM chat_workspace').all() as {workflow_id:string;body:string}[])
      .map(r=>[r.workflow_id,JSON.parse(r.body) as Legacy]));
    const bindings=(id:string)=>JSON.stringify(db.prepare('SELECT alias,provider_id FROM provider_bindings WHERE workflow_id=? ORDER BY alias').all(id));
    const byId=new Map(rows.map(r=>[r.id,r]));
    const root=(id:string,seen=new Set<string>()):string|undefined=>{
      if(seen.has(id)) return undefined;
      seen.add(id);
      const local=locals.get(id), source=local?.parent?.chatId ?? local?.origins?.[0]?.sources?.[0]?.chatId;
      const row=byId.get(id), graph=graphs.get(id), original=source && graphs.get(source);
      if(source && seen.has(source)) return undefined;
      if(!source || !row || row.revision!==1 || !graph || !original ||
        comparable(graph)!==comparable(original) || bindings(id)!==bindings(source)) return id;
      const state=initial(graph);
      if(state.events.length || state.ended || Object.keys(graph.nodes.find(n=>n.id==='initial')!.config).some(k=>k!=='value')) return id;
      if(db.prepare('SELECT 1 FROM pins WHERE workflow_id=? LIMIT 1').get(id) ||
        db.prepare("SELECT 1 FROM runs WHERE workflow_id=? AND coalesce(json_extract(body,'$.scope.chatTurn'),0)!=1 LIMIT 1").get(id)) return id;
      return root(source,seen);
    };
    const roots=new Map([...graphs.keys()].map(id=>[id,root(id) ?? id]));
    const ids=new Map([...graphs.keys()].map(id=>[id,randomUUID()]));
    for(const [oldId,g] of graphs) {
      const target=roots.get(oldId)!, targetRow=byId.get(target)!;
      const local=locals.get(oldId);
      const parent=local?.parent ? {...local.parent,chatId:ids.get(local.parent.chatId) ?? local.parent.chatId} : null;
      const origins=(local?.origins ?? []).map(o=>({...o,sources:o.sources.map(s=>({...s,chatId:ids.get(s.chatId) ?? s.chatId}))}));
      const id=ids.get(oldId)!;
      db.prepare('INSERT INTO conversations VALUES (?,?,?,?,?,?,?,?,?)').run(id,target,targetRow.revision,g.name,
        JSON.stringify(local?.seed ?? initial(g)),Number(local?.privateState ?? (g.nodes.find(n=>n.id==='initial')?.config.sensitivity==='private')),
        parent?JSON.stringify({...local?.parent,...parent}):null,JSON.stringify(origins),JSON.stringify(g.viewport));
      db.prepare('INSERT INTO conversation_aliases(legacy_id,conversation_id) VALUES (?,?)').run(oldId,id);
      db.prepare('INSERT INTO conversation_bindings SELECT ?,alias,provider_id FROM provider_bindings WHERE workflow_id=?').run(id,oldId);
      db.prepare("INSERT INTO conversation_runs SELECT id,? FROM runs WHERE workflow_id=? AND json_extract(body,'$.scope.chatTurn')=1").run(id,oldId);
      for(const r of db.prepare('SELECT * FROM chat_returns WHERE workflow_id=?').all(oldId) as {id:string;anchor_run:string|null;body:string}[]) {
        db.prepare('INSERT INTO conversation_returns VALUES (?,?,?,?)').run(r.id,id,r.anchor_run,r.body);
      }
    }
    // Historical runs retain their original workflow_id and immutable snapshots.
    for(const [id,target] of roots) if(id!==target) {
      db.prepare('DELETE FROM provider_bindings WHERE workflow_id=?').run(id);
      db.prepare('DELETE FROM chat_returns WHERE workflow_id=?').run(id);
      db.prepare('DELETE FROM chat_workspace WHERE workflow_id=?').run(id);
      db.prepare('DELETE FROM workflows WHERE id=?').run(id);
    }
    db.prepare('INSERT INTO migrations VALUES (17)').run();
    const errors=db.prepare('PRAGMA foreign_key_check').all();
    if(errors.length) throw new Error('Conversation migration failed foreign key validation');
    db.exec('COMMIT');
  } catch(e) {db.exec('ROLLBACK');throw e;}
}

// Older installations may already have the first conversation schema.
export function migrateConversationSetup(db:DatabaseSync) {
  if(db.prepare('SELECT 1 FROM migrations WHERE version=18').get()) return;
  db.exec('BEGIN IMMEDIATE');
  try {
    const columns=db.prepare('PRAGMA table_info(conversation_aliases)').all() as {name:string}[];
    if(!columns.some(c=>c.name==='follow_setup'))
      db.exec('ALTER TABLE conversation_aliases ADD COLUMN follow_setup INTEGER NOT NULL DEFAULT 0');
    db.exec('INSERT INTO migrations VALUES (18); COMMIT');
  } catch(e) {db.exec('ROLLBACK');throw e;}
}
