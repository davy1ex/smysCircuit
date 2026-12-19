import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,unlinkSync,symlinkSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createApp} from '../../apps/server/src/app/server.ts';
import type {AddressInfo} from 'node:net';
import type {MarkdownArtifact} from '../../apps/server/src/modules/markdown-artifacts/library.ts';

test('real Markdown working copies import only reviewed content and preserve document history',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-md-copy-'));
  let app=createApp({directory}),base='';
  async function listen(){await app.app.listen({host:'127.0.0.1',port:0});base='http://127.0.0.1:'+(app.app.server.address() as AddressInfo).port;}
  async function request<T>(path:string,method='GET',body?:unknown):Promise<T>{
    const r=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
    assert.ok(r.ok,await r.clone().text());return await r.json() as T;
  }
  async function status(path:string,body:unknown){return (await fetch(base+'/api'+path,{method:'POST',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(body)})).status;}
  type Copy={id:string;path:string;baseRevision:number};
  type Inspection=Copy & {currentRevision:number;content:string;hash:string;changed:boolean;conflict:boolean};
  try {
    await listen();
    const doc=await request<MarkdownArtifact>('/markdown-artifacts','POST',{name:'Video outline',content:'# Video\n\n## Opening\nFirst\n\n## Practice\nKeep\n',sensitivity:'normal'});
    const prefix='/markdown-artifacts/'+doc.id+'/working-copies';
    const initialFiles=await request<Copy[]>(prefix);assert.equal(initialFiles.length,1);
    assert.equal(readFileSync(initialFiles[0]!.path,'utf8'),doc.content);
    const copy=await request<Copy>(prefix,'POST',{}),path=prefix+'/'+copy.id;
    assert.equal(readFileSync(copy.path,'utf8'),doc.content);
    assert.equal(statSync(copy.path).mode & 0o077,0);
    writeFileSync(copy.path,doc.content.replace('First','External edit'));
    const preview=await request<Inspection>(path);assert.equal(preview.changed,true);assert.equal(preview.conflict,false);
    writeFileSync(copy.path,preview.content+'More\n');
    assert.equal(await status(path+'/import',{expectedRevision:1,hash:preview.hash}),409);
    const edited=await request<Inspection>(path);
    const v2=await request<MarkdownArtifact>(path+'/import','POST',{expectedRevision:1,hash:edited.hash});
    assert.equal(v2.id,doc.id);assert.equal(v2.revision,2);assert.equal(v2.content,edited.content);
    assert.equal((await request<Inspection>(path)).changed,false);
    const v3=await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id,'PUT',{name:doc.name,content:'# New in SMYS',expectedRevision:2});
    const v3file=(await request<Copy[]>(prefix))[0]!;assert.equal(v3file.baseRevision,3);
    assert.equal(readFileSync(v3file.path,'utf8'),v3.content);
    writeFileSync(copy.path,'# Outside conflict');
    const conflict=await request<Inspection>(path);assert.equal(conflict.conflict,true);
    assert.equal(await status(path+'/import',{expectedRevision:3,hash:conflict.hash}),409);
    const v4=await request<MarkdownArtifact>(path+'/import','POST',{expectedRevision:3,hash:conflict.hash,reviewedConflict:true});
    assert.equal(v4.revision,4);assert.equal(v4.content,'# Outside conflict');
    assert.equal(readFileSync(copy.path,'utf8'),'# Outside conflict');
    const fresh=await request<Copy>(prefix,'POST',{});assert.notEqual(fresh.path,copy.path);
    assert.equal(readFileSync(fresh.path,'utf8'),v4.content);
    writeFileSync(fresh.path,Buffer.from([0xff,0xff]));
    const invalid=await fetch(base+'/api'+prefix+'/'+fresh.id);assert.equal(invalid.status,422);
    unlinkSync(fresh.path);symlinkSync(copy.path,fresh.path);
    assert.equal((await fetch(base+'/api'+prefix+'/'+fresh.id)).status,422);
    await app.app.close();app=createApp({directory});await listen();
    assert.equal((await request<Inspection>(path)).baseRevision,4);
    assert.equal((await request<MarkdownArtifact[]>('/markdown-artifacts/'+doc.id+'/versions')).length,4);
    assert.equal((await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id+'/version?revision=1')).content,doc.content);
    assert.equal((await request<MarkdownArtifact>('/markdown-artifacts/'+doc.id+'/version?revision=3')).content,v3.content);
    const db=new DatabaseSync(join(directory,'circuits.sqlite'),{readOnly:true});
    assert.equal((db.prepare('SELECT count(*) AS n FROM markdown_working_copies WHERE artifact_id=?').get(doc.id) as {n:number}).n,6);db.close();
  } finally {await app.app.close();rmSync(directory,{recursive:true,force:true});}
});
