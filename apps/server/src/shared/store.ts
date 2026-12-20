import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync, readFileSync, writeFileSync, openSync, closeSync, unlinkSync, existsSync, lstatSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import {migrateWorkspace} from './workspace-migration.ts';
import { SafeError } from './errors.ts';
import {migrateConversations,migrateConversationSetup} from './conversation-migration.ts';

export class Store {
  readonly db: DatabaseSync;
  private key: Buffer;
  private lock: string;
  constructor(readonly directory: string) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    const info=lstatSync(directory);
    if (!info.isDirectory() || (info.mode & 0o077)!==0 || (process.getuid && statSync(directory).uid!==process.getuid()))
      throw new SafeError('PERMISSIONS','Data directory must be owned by this user with mode 0700',500);
    this.lock = join(directory, 'instance.lock');
    const acquire = () => { const fd = openSync(this.lock, 'wx', 0o600); try { writeFileSync(fd, String(process.pid)); } finally { closeSync(fd); } };
    try { acquire(); } catch {
      const pid = Number(readFileSync(this.lock, 'utf8'));
      if (!Number.isSafeInteger(pid) || pid <= 0) throw new SafeError('LOCKED', 'Invalid instance lock', 409);
      try { process.kill(pid, 0); throw new SafeError('LOCKED', 'Another server owns this data directory', 409); }
      catch (e) { if (e instanceof SafeError || (e as NodeJS.ErrnoException).code !== 'ESRCH') throw e; }
      unlinkSync(this.lock); acquire();
    }
    try {
      const keyPath = join(directory, 'vault.key');
      const dbPath = join(directory, 'circuits.sqlite');
      if (!existsSync(keyPath)) {
        if (existsSync(dbPath)) throw new SafeError('VAULT', 'Vault key missing. Restore the matching key from backup.', 500);
        writeFileSync(keyPath, randomBytes(32), { flag: 'wx', mode: 0o600 });
      }
      this.key = readFileSync(keyPath);
      if (this.key.length !== 32) throw new SafeError('VAULT', 'Invalid vault key', 500);
      chmodSync(keyPath, 0o600);
      this.db = new DatabaseSync(dbPath);
      chmodSync(dbPath, 0o600);
      this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
        CREATE TABLE IF NOT EXISTS migrations (version INTEGER PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS workflows (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, definition TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS providers (id TEXT PRIMARY KEY, alias TEXT UNIQUE NOT NULL, endpoint TEXT NOT NULL, model TEXT NOT NULL, stream INTEGER NOT NULL, revision INTEGER NOT NULL, secret TEXT);
        CREATE TABLE IF NOT EXISTS provider_trust (provider_id TEXT PRIMARY KEY REFERENCES providers(id), endpoint TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS provider_bindings (workflow_id TEXT NOT NULL REFERENCES workflows(id), alias TEXT NOT NULL, provider_id TEXT NOT NULL REFERENCES providers(id), PRIMARY KEY(workflow_id,alias));
        CREATE TABLE IF NOT EXISTS provider_probes (id TEXT PRIMARY KEY, provider_id TEXT NOT NULL REFERENCES providers(id), revision INTEGER NOT NULL, calls INTEGER NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL, status TEXT NOT NULL, snapshot TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id), node_id TEXT NOT NULL, port TEXT NOT NULL, body TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS pins (workflow_id TEXT NOT NULL REFERENCES workflows(id), node_id TEXT NOT NULL, run_id TEXT NOT NULL REFERENCES runs(id), PRIMARY KEY(workflow_id,node_id));
        CREATE TABLE IF NOT EXISTS prompts (id TEXT PRIMARY KEY, name TEXT NOT NULL, content TEXT NOT NULL, revision INTEGER NOT NULL, builtin INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS events (run_id TEXT NOT NULL REFERENCES runs(id), seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(run_id,seq));
        UPDATE provider_probes SET status='interrupted' WHERE status='running';
        INSERT OR IGNORE INTO migrations VALUES (1);
        INSERT OR IGNORE INTO migrations VALUES (2);`);
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=4').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE IF NOT EXISTS interactions (id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id), workflow_id TEXT NOT NULL, node_id TEXT NOT NULL, state TEXT NOT NULL, body TEXT NOT NULL, continuation TEXT NOT NULL);
          CREATE UNIQUE INDEX IF NOT EXISTS one_pending_interaction ON interactions(run_id) WHERE state='pending';
          INSERT INTO migrations VALUES (4);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=6').get()) {
        this.transaction(()=>this.db.exec(`
          ALTER TABLE providers ADD COLUMN runtime_limits TEXT;
          INSERT INTO migrations VALUES (6);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=8').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE IF NOT EXISTS human_profiles (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL);
          CREATE TABLE IF NOT EXISTS knowledge_files (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL);
          INSERT INTO migrations VALUES (8);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=9').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE IF NOT EXISTS profile_applications (interaction_id TEXT PRIMARY KEY, run_id TEXT NOT NULL, proposal TEXT NOT NULL, result TEXT NOT NULL);
          INSERT INTO migrations VALUES (9);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=10').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE workflow_library (
            workflow_id TEXT PRIMARY KEY REFERENCES workflows(id) ON DELETE CASCADE,
            description TEXT NOT NULL DEFAULT '', favorite INTEGER NOT NULL DEFAULT 0,
            modified_at TEXT, opened_at TEXT, preview_revision INTEGER, preview TEXT
          );
          INSERT INTO workflow_library(workflow_id,description)
            SELECT id,CASE WHEN json_valid(definition) THEN coalesce(json_extract(definition,'$.description.summary'),'') ELSE '' END FROM workflows;
          CREATE TRIGGER workflow_library_insert AFTER INSERT ON workflows BEGIN
            INSERT INTO workflow_library(workflow_id,description,modified_at)
            VALUES(new.id,coalesce(json_extract(new.definition,'$.description.summary'),''),strftime('%Y-%m-%dT%H:%M:%fZ','now'));
          END;
          CREATE TRIGGER workflow_library_modified AFTER UPDATE OF revision ON workflows
          WHEN new.revision != old.revision BEGIN
            UPDATE workflow_library SET modified_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),
              preview_revision=NULL,preview=NULL WHERE workflow_id=new.id;
          END;
          INSERT INTO migrations VALUES (10);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=11').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE template_creations (request_id TEXT PRIMARY KEY,workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,fingerprint TEXT NOT NULL);
          INSERT INTO migrations VALUES (11);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=12').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE application_settings (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, overrides TEXT NOT NULL);
          INSERT INTO application_settings VALUES (1,0,'{}');
          INSERT INTO migrations VALUES (12);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=13').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE default_provider (id INTEGER PRIMARY KEY CHECK(id=1), provider_id TEXT NOT NULL REFERENCES providers(id));
          INSERT INTO migrations VALUES (13);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=15').get()) {
        this.transaction(()=>this.db.exec(`ALTER TABLE provider_probes ADD COLUMN metrics TEXT; INSERT INTO migrations VALUES (15);`));
      }
      this.db.exec("UPDATE provider_probes SET metrics=json_set(metrics,'$.status','interrupted') WHERE status='interrupted' AND json_valid(metrics)");
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=16').get()) {
        this.transaction(()=>this.db.exec(`
          CREATE TABLE chat_workspace (workflow_id TEXT PRIMARY KEY REFERENCES workflows(id) ON DELETE CASCADE, body TEXT NOT NULL);
          CREATE TABLE chat_returns (id TEXT PRIMARY KEY, workflow_id TEXT NOT NULL REFERENCES workflows(id) ON DELETE CASCADE, anchor_run TEXT, body TEXT NOT NULL);
          INSERT INTO migrations VALUES (16);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=14').get()) {
        this.transaction(()=>this.db.exec(`ALTER TABLE providers ADD COLUMN model_price TEXT; INSERT INTO migrations VALUES (14);`));
      }
      if (!this.db.prepare('SELECT version FROM migrations WHERE version=7').get()) {
        this.transaction(()=>this.db.exec(`
          ALTER TABLE providers ADD COLUMN generation_profile TEXT;
          INSERT INTO migrations VALUES (7);`));
      }
      this.db.exec("CREATE TABLE IF NOT EXISTS research_provider (id INTEGER PRIMARY KEY CHECK(id=1), secret TEXT NOT NULL)");
      this.db.exec("CREATE TABLE IF NOT EXISTS search_settings (id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL)");
      migrateConversations(this.db);
      migrateConversationSetup(this.db);
      migrateWorkspace(this.db);
    } catch (e) { unlinkSync(this.lock); throw e; }
  }
  encrypt(secret: string, id: string, endpoint: string) {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    cipher.setAAD(Buffer.from(id + '\n' + endpoint));
    const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
  }
  decrypt(secret: string, id: string, endpoint: string) {
    try {
      const data = Buffer.from(secret, 'base64');
      const cipher = createDecipheriv('aes-256-gcm', this.key, data.subarray(0, 12));
      cipher.setAAD(Buffer.from(id + '\n' + endpoint));
      cipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
    } catch { throw new SafeError('VAULT', 'Cannot decrypt provider credential', 500); }
  }
  transaction(fn: () => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try { fn(); this.db.exec('COMMIT'); } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  close() { this.db.close(); unlinkSync(this.lock); }
}
