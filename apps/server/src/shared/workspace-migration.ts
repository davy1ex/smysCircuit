import type {DatabaseSync} from 'node:sqlite';
export function migrateWorkspace(db:DatabaseSync) {
  if(db.prepare('SELECT 1 FROM migrations WHERE version=19').get()) return;
  db.exec(`BEGIN IMMEDIATE;
    CREATE TABLE workspace_projects(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE workspace_pipelines(workflow_id TEXT PRIMARY KEY REFERENCES workflows(id) ON DELETE CASCADE,
      project_id TEXT NOT NULL REFERENCES workspace_projects(id));
    ALTER TABLE conversations ADD COLUMN lifecycle TEXT NOT NULL DEFAULT 'active';
    CREATE TABLE conversation_tombstones(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE conversation_response_evidence(conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      event_id TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(conversation_id,event_id));
    INSERT INTO migrations VALUES(19); COMMIT;`);
}
