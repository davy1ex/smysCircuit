import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {KnowledgeLibrary} from '../../apps/server/src/modules/knowledge/infrastructure/library.ts';
import {profileChangeSetSchema,profileExportSchema} from '@circuits/contracts';
import {Store} from '../../apps/server/src/shared/store.ts';

test('profiles retain stable section IDs, revisions and explicit deletion across restart',()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-knowledge-'));
  let store=new Store(directory);
  try {
    let lib=new KnowledgeLibrary(store);
    const p=lib.createProfile('Test profile');
    assert.equal(p.sections.length,10);
    assert.ok(p.sections.every(s=>!s.content && s.sensitivity==='private'));
    const section=p.sections[0]!;
    const changed={name:p.name,sections:[...p.sections].reverse().map(s=>s.id===section.id?{...s,name:'Renamed',content:'Fictional identity'}:s)};
    const next=lib.updateProfile(p.id,p.revision,changed);
    assert.equal(next.revision,2);
    assert.throws(()=>lib.updateProfile(p.id,p.revision,changed),/changed/);
    const ref={profileId:p.id,sectionId:section.id,allowPrivate:true};
    assert.equal(lib.resolve('profile',ref).context[0]!.text,'Fictional identity');
    assert.throws(()=>lib.resolve('profile',{...ref,allowPrivate:false}),/private/);
    const exported=lib.exportProfile(p.id);
    const copy=lib.importProfile(exported);
    assert.notEqual(copy.id,p.id);assert.notEqual(copy.sections.at(-1)!.id,section.id);
    store.close();store=new Store(directory);lib=new KnowledgeLibrary(store);
    assert.equal(lib.profile(p.id).revision,2);
    lib.updateProfile(p.id,2,{...changed,sections:changed.sections.filter(s=>s.id!==section.id)});
    assert.throws(()=>lib.resolve('profile',ref),/deleted/);
    lib.deleteProfile(p.id,3);
    assert.throws(()=>lib.resolve('profile',ref),/unavailable/);
    assert.equal(lib.profile(copy.id).sections.length,10);
  } finally {store.close();rmSync(directory,{recursive:true,force:true});}
});

test('file resources enforce bounded text and explicit refresh',()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-files-')),store=new Store(directory);
  try {
    const lib=new KnowledgeLibrary(store);
    const data={name:'notes.md',content:'# Fictional notes',sensitivity:'normal'};
    const file=lib.saveFile(data);
    assert.equal(lib.resolve('file',{fileId:file.id,allowPrivate:false}).context[0]!.contentHash,file.contentHash);
    const updated=lib.saveFile({...data,content:'Updated'},file.id,file.revision);
    assert.notEqual(updated.contentHash,file.contentHash);
    assert.throws(()=>lib.saveFile(data,file.id,file.revision),/changed/);
    for(const bad of [{...data,name:'secret.key'},{...data,name:'../notes.md'},{...data,name:'/tmp/notes.md'},{...data,name:'folder\\notes.md'},{...data,content:'a'.repeat(131073)},{...data,content:'x\0y'}])
      assert.throws(()=>lib.saveFile(bad));
    lib.deleteFile(file.id,updated.revision);
    assert.throws(()=>lib.resolve('file',{fileId:file.id,allowPrivate:false}),/unavailable/);
  } finally {store.close();rmSync(directory,{recursive:true,force:true});}
});


test('profile proposals are bounded inert data with distinct section identities',()=>{
  const proposal={profileId:'profile',expectedRevision:2,changes:[{sectionId:'style',content:'Fictional replacement'}]};
  assert.deepEqual(profileChangeSetSchema.parse(proposal),proposal);
  assert.equal(profileChangeSetSchema.safeParse({...proposal,expectedRevision:0}).success,false);
  assert.equal(profileChangeSetSchema.safeParse({...proposal,changes:[...proposal.changes,...proposal.changes]}).success,false);
  assert.equal(profileChangeSetSchema.safeParse({...proposal,approved:true}).success,false);
  assert.equal(profileExportSchema.safeParse({format:'smys-human-profile',version:1,profile:{name:'Example',sections:[
    {id:'same',name:'A',content:'',sensitivity:'private'},{id:'same',name:'B',content:'',sensitivity:'private'}
  ]}}).success,false);
});

test('profile application is atomic, revision-bound and idempotent',()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-apply-')),store=new Store(directory);
  try {
    const lib=new KnowledgeLibrary(store),p=lib.createProfile('Fictional');
    const s=p.sections[0]!,other=p.sections[1]!;
    const change={sectionId:s.id,name:s.name,operation:'update' as const,existing:'',content:'Fictional identity',
      sensitivity:s.sensitivity,provenance:{kind:'fact' as const,evidence:'Fictional identity',round:1}};
    const proposal={profileId:p.id,expectedRevision:1,changes:[change]};
    const approval={interactionId:'approval-1',runId:'run-1'};
    assert.throws(()=>lib.apply({...proposal,changes:[change,{...change,sectionId:other.id,name:'Wrong'}]},approval));
    assert.equal(lib.profile(p.id).revision,1);
    const result=lib.apply(proposal,approval);
    assert.equal(result.revision,2);
    assert.equal(lib.apply(proposal,approval).alreadyApplied,true);
    assert.throws(()=>lib.apply({...proposal,changes:[{...change,content:'Different'}]},approval),/receipt/);
    assert.throws(()=>lib.apply(proposal,{interactionId:'approval-2',runId:'run-1'}),/changed/);
    assert.equal(lib.profile(p.id).sections[1]!.content,other.content);
  } finally {store.close();rmSync(directory,{recursive:true,force:true});}
});
