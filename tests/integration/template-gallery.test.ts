import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import type {WorkflowRecord,Provider,Run,RunPlan,HumanProfile,LocalTextFile} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {files,readTemplate} from '../../apps/server/src/modules/workflows/templates/catalog.ts';
import {validateGraph} from '../../apps/server/src/modules/workflows/domain/graph.ts';
import {createRegistry} from '@circuits/components';
import {fixture} from '../fixtures/provider.ts';

test('gallery reads are inert and creation is atomic, idempotent and explicitly bound',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-templates-')),server=createApp({directory});
  const call=async<T>(method:string,path:string,body?:unknown,status=200):Promise<T>=>{
    const r=await server.app.inject({method:method as 'GET',url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  const counts=()=>['workflows','human_profiles','knowledge_files','runs','template_creations'].map(t=>
    (server.store.db.prepare('SELECT count(*) n FROM '+t).get() as {n:number}).n);
  try {
    const initial=counts();
    for(let i=0;i<3;i++) {
      const cards=await call<{id:string;category:string;preview:unknown}[]>('GET','/template-catalog');
      assert.equal(cards.length,Object.keys(files).length);
      assert.equal(cards.filter(c=>c.category==='Core').length,7);
      await call('GET','/template-resources');
      assert.ok(!JSON.stringify(cards).includes('fictional-profile'));
    }
    assert.deepEqual(counts(),initial);
    for(const id of Object.keys(files)) validateGraph(readTemplate(id),createRegistry(),true);
    await call('POST','/workflow-templates/personal-assistant/instantiate',{},422);
    await call('POST','/workflow-templates/document-analysis/instantiate',{},422);
    assert.deepEqual(counts(),initial);
    const profile=await call<HumanProfile>('POST','/knowledge/profiles',{name:'Fictional profile'},201);
    const section=profile.sections[0]!;
    await call('POST','/workflow-templates/personal-assistant/instantiate',{profileId:profile.id,sectionId:section.id},422);
    const selection={requestId:randomUUID(),profileId:profile.id,sectionId:section.id,allowPrivate:true};
    const first=await call<WorkflowRecord>('POST','/workflow-templates/personal-assistant/instantiate',selection,201);
    const retry=await call<WorkflowRecord>('POST','/workflow-templates/personal-assistant/instantiate',selection,201);
    assert.equal(first.id,retry.id);
    await call('POST','/workflow-templates/personal-assistant/instantiate',{...selection,allowPrivate:false},409);
    const second=await call<WorkflowRecord>('POST','/workflow-templates/personal-assistant/instantiate',{...selection,requestId:randomUUID()},201);
    assert.notEqual(first.id,second.id);assert.notEqual(first.definition.name,second.definition.name);
    await call('PUT','/workflows/'+second.id,{revision:1,graph:{...second.definition,name:'Independent edit'}});
    assert.equal((await call<WorkflowRecord>('GET','/workflows/'+first.id)).definition.name,first.definition.name);
    const before=counts();
    server.store.db.exec("CREATE TRIGGER fail_template BEFORE INSERT ON template_creations BEGIN SELECT RAISE(ABORT,'forced failure'); END");
    const requestId=randomUUID();
    await call('POST','/workflow-templates/writing-style-context/instantiate',{requestId},500);
    assert.deepEqual(counts(),before);
    server.store.db.exec('DROP TRIGGER fail_template');
    await call('POST','/workflow-templates/writing-style-context/instantiate',{requestId},201);
    assert.deepEqual(counts(),before.map((n,i)=>n+(i===0||i===1||i===2||i===4?1:0)));
    const file=await call<LocalTextFile>('POST','/knowledge/files',{name:'fiction.md',content:'Fictional document',sensitivity:'normal'},201);
    const doc=await call<WorkflowRecord>('POST','/workflow-templates/document-analysis/instantiate',{fileId:file.id},201);
    assert.equal(doc.definition.nodes.find(n=>n.type==='core.local-text-file')!.config.fileId,file.id);
    assert.equal((await call<unknown[]>('GET','/workflows/'+doc.id+'/runs')).length,0);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('core workflows execute on local fixtures with distinct comparison bindings',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-core-')),server=createApp({directory});
  const a=await fixture('json',['FIRST_RESPONSE','SECOND_RESPONSE','THIRD_RESPONSE','MODEL_A_RESPONSE']);
  const b=await fixture('json',['MODEL_B_RESPONSE']);
  const call=async<T>(method:string,path:string,body?:unknown,status=200):Promise<T>=>{
    const r=await server.app.inject({method:method as 'GET',url:'/api'+path,headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  try {
    const pa=await call<Provider>('POST','/providers',{alias:'fixture-a',endpoint:a.endpoint,model:'fixture',stream:false},201);
    const pb=await call<Provider>('POST','/providers',{alias:'fixture-b',endpoint:b.endpoint,model:'fixture',stream:false},201);
    const run=async(w:WorkflowRecord)=>{
      const p=await call<RunPlan>('POST','/workflows/'+w.id+'/plan',{});
      const r=await call<Run>('POST','/workflows/'+w.id+'/runs',{mode:'configured',revision:w.revision,approved:true,planHash:p.hash,maxCalls:p.calls},202);
      for(let i=0;i<300;i++) {
        const state=await call<Run>('GET','/runs/'+r.id);
        if(!['queued','running'].includes(state.status)) {assert.equal(state.status,'succeeded',state.error);return state;}
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      throw Error('Run timeout');
    };
    for(const id of ['draft-critique-rewrite','model-comparison']) {
      const w=await call<WorkflowRecord>('POST','/workflow-templates/'+id+'/instantiate',{},201);
      await call('PUT','/workflows/'+w.id+'/provider-bindings/'+(id==='model-comparison'?'demo-a':'demo-model'),{providerId:pa.id});
      if(id==='model-comparison') await call('PUT','/workflows/'+w.id+'/provider-bindings/demo-b',{providerId:pb.id});
      const saved=await call<WorkflowRecord>('GET','/workflows/'+w.id);
      const r=await run(saved);
      assert.equal(r.calls,id==='model-comparison'?2:3);
    }
    assert.equal(a.requests.length,4);assert.equal(b.requests.length,1);
    assert.match(JSON.stringify(a.requests[1]!.body),/FIRST_RESPONSE/);
    assert.match(JSON.stringify(a.requests[2]!.body),/SECOND_RESPONSE/);
    assert.deepEqual(a.requests[3]!.body.messages,b.requests[0]!.body.messages);
    const profile=await call<HumanProfile>('POST','/knowledge/profiles',{name:'Fictional assistant'},201);
    const section=profile.sections[0]!;
    await call('PUT','/knowledge/profiles/'+profile.id,{revision:profile.revision,profile:{name:profile.name,
      sections:profile.sections.map(s=>s.id===section.id?{...s,content:'FICTIONAL_PROFILE_CONTEXT'}:s)}});
    const file=await call<LocalTextFile>('POST','/knowledge/files',{name:'fiction.md',content:'FICTIONAL_DOCUMENT_CONTEXT',sensitivity:'normal'},201);
    for(const [id,selection,sentinel] of [
      ['personal-assistant',{profileId:profile.id,sectionId:section.id,allowPrivate:true},'FICTIONAL_PROFILE_CONTEXT'],
      ['document-analysis',{fileId:file.id},'FICTIONAL_DOCUMENT_CONTEXT']
    ] as const) {
      const w=await call<WorkflowRecord>('POST','/workflow-templates/'+id+'/instantiate',selection,201);
      await call('PUT','/workflows/'+w.id+'/provider-bindings/demo-model',{providerId:pa.id});
      await run(await call<WorkflowRecord>('GET','/workflows/'+w.id));
      assert.match(JSON.stringify(a.requests.at(-1)!.body),new RegExp(sentinel));
    }

  } finally {await server.engine.stop();await server.app.close();await a.close();await b.close();rmSync(directory,{recursive:true,force:true});}
});
