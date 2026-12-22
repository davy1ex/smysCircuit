import {randomUUID,createHash} from 'node:crypto';
import {knowledgeDocumentFields} from '@circuits/contracts';
import {z} from 'zod';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';

const bodySchema=z.object({name:z.string().trim().min(1).max(160),content:z.string().max(200000)}).strict();
const originSchema=z.object({chatId:z.string().max(200).optional(),runId:z.string().max(200).optional(),eventId:z.string().max(200).optional()}).strict();
export const artifactCreateSchema=bodySchema.extend({origin:originSchema.optional(),sensitivity:z.enum(['normal','private']).default('private')}).strict();
export const artifactUpdateSchema=bodySchema.extend({expectedRevision:z.number().int().positive(),origin:originSchema.optional(),restoredFrom:z.number().int().positive().optional()}).strict();
export type MarkdownArtifact={id:string;name:string;revision:number;content:string;createdAt:string;updatedAt:string;sensitivity:'normal'|'private';origin?:z.infer<typeof originSchema>};
export type ArtifactPin={artifactId:string;revision:number};
type VersionRow={id:string;name:string;revision:number;content:string;created_at:string;updated_at:string;origin:string|null;sensitivity:'normal'|'private'};

export function migrateMarkdownArtifacts(store:Store) {
  if(!store.db.prepare('SELECT 1 FROM migrations WHERE version=20').get()) {
  store.transaction(()=>store.db.exec(`
    CREATE TABLE markdown_artifacts(id TEXT PRIMARY KEY,revision INTEGER NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL);
    CREATE TABLE markdown_versions(artifact_id TEXT NOT NULL REFERENCES markdown_artifacts(id),revision INTEGER NOT NULL,
      name TEXT NOT NULL,content TEXT NOT NULL,created_at TEXT NOT NULL,origin TEXT,restored_from INTEGER,
      PRIMARY KEY(artifact_id,revision));
    CREATE TABLE conversation_markdown(conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      artifact_id TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(conversation_id,artifact_id),
      FOREIGN KEY(artifact_id,revision) REFERENCES markdown_versions(artifact_id,revision));
    INSERT INTO migrations VALUES(20);`));
  }
  if(!store.db.prepare('SELECT 1 FROM migrations WHERE version=21').get()) store.transaction(()=>store.db.exec(`
    ALTER TABLE markdown_artifacts ADD COLUMN sensitivity TEXT NOT NULL DEFAULT 'private';
    INSERT INTO migrations VALUES(21);`));
}
export class MarkdownLibrary {
  onVersion?:(id:string,revision:number)=>void;
  constructor(private store:Store) {migrateMarkdownArtifacts(store);}
  get(id:string,revision?:number):MarkdownArtifact {
    const row=this.store.db.prepare(`SELECT a.id,a.sensitivity,v.name,v.revision,v.content,a.created_at,v.created_at AS updated_at,v.origin
      FROM markdown_artifacts a JOIN markdown_versions v ON v.artifact_id=a.id AND v.revision=coalesce(?,a.revision) WHERE a.id=?`).get(revision??null,id) as VersionRow|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Markdown version not found',404);
    return {id:row.id,name:row.name,revision:row.revision,content:row.content,createdAt:row.created_at,updatedAt:row.updated_at,sensitivity:row.sensitivity,...(row.origin?{origin:JSON.parse(row.origin)}:{})};
  }
  list() {return (this.store.db.prepare('SELECT id FROM markdown_artifacts ORDER BY updated_at DESC,rowid DESC').all() as {id:string}[]).map(r=>this.get(r.id));}
  history(id:string) {
    this.get(id);
    return (this.store.db.prepare('SELECT revision,restored_from FROM markdown_versions WHERE artifact_id=? ORDER BY revision DESC').all(id) as {revision:number;restored_from:number|null}[])
      .map(r=>({...this.get(id,r.revision),restoredFrom:r.restored_from}));
  }
  create(raw:unknown) {
    const v=artifactCreateSchema.parse(raw),id=randomUUID(),at=new Date().toISOString();
    this.store.transaction(()=>{
      this.store.db.prepare('INSERT INTO markdown_artifacts(id,revision,created_at,updated_at,sensitivity) VALUES (?,?,?,?,?)').run(id,1,at,at,v.sensitivity);
      this.store.db.prepare('INSERT INTO markdown_versions VALUES (?,?,?,?,?,?,?)').run(id,1,v.name,v.content,at,v.origin?JSON.stringify(v.origin):null,null);
      this.onVersion?.(id,1);
    });
    return this.get(id);
  }
  update(id:string,raw:unknown,afterInsert?:()=>void) {
    const v=artifactUpdateSchema.parse(raw),at=new Date().toISOString();
    this.store.transaction(()=>{
      this.get(id);
      if(v.restoredFrom) this.get(id,v.restoredFrom);
      if(!this.store.db.prepare('UPDATE markdown_artifacts SET revision=revision+1,updated_at=? WHERE id=? AND revision=?').run(at,id,v.expectedRevision).changes)
        throw new SafeError('STALE','Document changed. Review the latest version before saving.',409);
      this.store.db.prepare('INSERT INTO markdown_versions VALUES (?,?,?,?,?,?,?)').run(id,v.expectedRevision+1,v.name,v.content,at,v.origin?JSON.stringify(v.origin):null,v.restoredFrom??null);
      this.onVersion?.(id,v.expectedRevision+1);
      afterInsert?.();
    });
    return this.get(id);
  }
  pins(conversationId:string):ArtifactPin[] {
    return (this.store.db.prepare('SELECT artifact_id AS artifactId,revision FROM conversation_markdown WHERE conversation_id=? ORDER BY rowid').all(conversationId) as ArtifactPin[]);
  }
  pin(conversationId:string,id:string,revision:number) {
    this.get(id,revision);
    const pins=this.pins(conversationId);
    if(pins.length>=10 && !pins.some(p=>p.artifactId===id)) throw new SafeError('LIMIT','A conversation supports up to ten document pins',422);
    this.store.db.prepare('INSERT INTO conversation_markdown VALUES (?,?,?) ON CONFLICT(conversation_id,artifact_id) DO UPDATE SET revision=excluded.revision').run(conversationId,id,revision);
    return this.pins(conversationId);
  }
  unpin(conversationId:string,id:string) {
    this.store.db.prepare('DELETE FROM conversation_markdown WHERE conversation_id=? AND artifact_id=?').run(conversationId,id);
    return this.pins(conversationId);
  }
  resolve(id:string,revision:number) {
    const v=this.get(id,revision),contentHash=createHash('sha256').update(v.content).digest('hex');
    const reference={kind:'artifact' as const,resourceId:id,revision,label:v.name,sensitivity:v.sensitivity};
    return {reference,context:[{...knowledgeDocumentFields(reference,v.content),contentHash,
      provenance:{kind:'artifact' as const,resourceId:id,revision}}]};
  }
}
