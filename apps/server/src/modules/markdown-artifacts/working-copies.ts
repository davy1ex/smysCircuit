import {constants,closeSync,fstatSync,mkdirSync,openSync,readSync,unlinkSync,writeFileSync,lstatSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {join} from 'node:path';
import type {Store} from '../../shared/store.ts';
import {SafeError} from '../../shared/errors.ts';
import type {MarkdownLibrary} from './library.ts';

const hash=(text:string)=>createHash('sha256').update(text).digest('hex');
type CopyRow={id:string;artifact_id:string;base_revision:number;filename:string};
export class MarkdownWorkingCopies {
  private root:string;
  constructor(private store:Store,private library:MarkdownLibrary) {
    this.root=join(store.directory,'markdown');
    mkdirSync(this.root,{recursive:true,mode:0o700});
    const info=lstatSync(this.root);
    if(!info.isDirectory() || (info.mode & 0o077)!==0) throw new SafeError('PERMISSIONS','Markdown directory must have mode 0700',500);
    if(!store.db.prepare('SELECT 1 FROM migrations WHERE version=22').get()) store.transaction(()=>store.db.exec(`
      CREATE TABLE markdown_working_copies(id TEXT PRIMARY KEY,artifact_id TEXT NOT NULL,base_revision INTEGER NOT NULL,filename TEXT NOT NULL UNIQUE,
        FOREIGN KEY(artifact_id,base_revision) REFERENCES markdown_versions(artifact_id,revision));
      INSERT INTO migrations VALUES(22);`));
    // Each approved revision gets a new file. Existing files are never overwritten.
    library.onVersion=(id,revision)=>{this.checkout(id,revision);};
  }
  private row(id:string,copyId:string):CopyRow {
    const row=this.store.db.prepare('SELECT * FROM markdown_working_copies WHERE artifact_id=? AND id=?').get(id,copyId) as CopyRow|undefined;
    if(!row) throw new SafeError('NOT_FOUND','Working copy not found',404);
    return row;
  }
  list(id:string) {
    this.library.get(id);
    return (this.store.db.prepare('SELECT * FROM markdown_working_copies WHERE artifact_id=? ORDER BY rowid DESC').all(id) as CopyRow[])
      .map(r=>({id:r.id,path:join(this.root,r.filename),baseRevision:r.base_revision}));
  }
  checkout(id:string,revision?:number) {
    const doc=this.library.get(id,revision),copyId=randomUUID();
    const slug=doc.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'document';
    const filename=`${slug}-v${doc.revision}-${copyId}.md`,path=join(this.root,filename);
    writeFileSync(path,doc.content,{flag:'wx',mode:0o600});
    try {this.store.db.prepare('INSERT INTO markdown_working_copies VALUES (?,?,?,?)').run(copyId,id,doc.revision,filename);}
    catch(e){unlinkSync(path);throw e;}
    return {id:copyId,path,baseRevision:doc.revision};
  }
  inspect(id:string,copyId:string) {
    const row=this.row(id,copyId),path=join(this.root,row.filename);
    let fd:number;
    try {fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}
    catch {throw new SafeError('FILE','Working copy is missing or cannot be read safely',422);}
    let content:string;
    try {
      const stat=fstatSync(fd);
      if(!stat.isFile() || stat.size>800000) throw new Error('size');
      const buf=Buffer.alloc(800001);let n=0;
      while(n<buf.length) {const count=readSync(fd,buf,n,buf.length-n,null);if(!count)break;n+=count;}
      if(n>800000) throw new Error('size');
      content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf.subarray(0,n));
      if(content.length>200000) throw new Error('size');
    } catch {throw new SafeError('FILE','Working copy must be a regular UTF-8 Markdown file within the document size limit',422);}
    finally {closeSync(fd);}
    const current=this.library.get(id),base=this.library.get(id,row.base_revision);
    return {id:row.id,path,baseRevision:row.base_revision,currentRevision:current.revision,content,hash:hash(content),
      changed:content!==base.content,conflict:current.revision!==row.base_revision};
  }
  import(id:string,copyId:string,input:{expectedRevision:number;hash:string;reviewedConflict?:boolean}) {
    const file=this.inspect(id,copyId),doc=this.library.get(id);
    if(file.hash!==input.hash || doc.revision!==input.expectedRevision || (file.conflict && !input.reviewedConflict))
      throw new SafeError('STALE','File or document changed. Review the working copy again.',409);
    if(!file.changed || file.content===doc.content) throw new SafeError('UNCHANGED','No new file changes to import',409);
    return this.library.update(id,{name:doc.name,content:file.content,expectedRevision:doc.revision},()=>{
      this.store.db.prepare('UPDATE markdown_working_copies SET base_revision=? WHERE id=? AND artifact_id=?').run(doc.revision+1,copyId,id);
    });
  }
}
