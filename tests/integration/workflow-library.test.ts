import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import type {Workflow,WorkflowCard,WorkflowRecord,Run,RunPlan,Provider} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';
import {fixture} from '../fixtures/provider.ts';
import {createRegistry} from '@circuits/components';
import {projectPreview} from '../../apps/server/src/modules/workflows/infrastructure/library.ts';

test('large preview retains geometry and topology without private fields',()=>{
  const nodes=Array.from({length:100},(_,i)=>({id:'private-id-'+i,type:i===99?'unknown.component':'core.text',version:'1.0.0',
    position:{x:(i%10)*400,y:Math.floor(i/10)*300},size:{width:300,height:200},label:'PRIVATE_LARGE_SENTINEL',config:{text:'PRIVATE_LARGE_SENTINEL'}}));
  const graph={name:'PRIVATE_LARGE_SENTINEL',nodes,groups:[{position:{x:-20,y:-20},size:{width:4000,height:3000},color:'amber',title:'PRIVATE_LARGE_SENTINEL'}],
    edges:nodes.slice(1).map((n,i)=>({source:nodes[i]!.id,target:n.id,enabled:true})),loops:[{members:[nodes[0]!.id,nodes[1]!.id]}]};
  const preview=projectPreview(graph,createRegistry());
  assert.equal(preview.nodes.length,100);assert.equal(preview.edges.length,99);
  assert.equal(preview.groups.length,1);assert.equal(preview.loops.length,1);
  assert.equal(preview.nodes[99]!.unknown,true);assert.ok(!JSON.stringify(preview).includes('PRIVATE_LARGE_SENTINEL'));
  assert.ok(!JSON.stringify(preview).includes('private-id-'));
  assert.equal(projectPreview({...graph,nodes:[{id:'bad'}]},createRegistry()).state,'unavailable');
  assert.equal(projectPreview({...graph,nodes:[]},createRegistry()).state,'empty');
});

test('library preserves identity, projects safe geometry and rolls back Knowledge creation',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-library-'));
  let server=createApp({directory});
  const call=async<T>(method:string,url:string,body?:unknown,status=200):Promise<T>=>{
    const r=await server.app.inject({method:method as 'GET',url:'/api'+url,
      headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  const count=(table:string)=>Number((server.store.db.prepare('SELECT count(*) n FROM '+table).get() as {n:number}).n);
  try {
    const [original]=await call<WorkflowRecord[]>('GET','/workflows');assert.ok(original);
    const blank={formatVersion:1,name:'Untitled circuit',nodes:[],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}};
    const first=await call<WorkflowRecord>('POST','/workflows',{graph:blank,uniqueName:true},201);
    const second=await call<WorkflowRecord>('POST','/workflows',{graph:blank,uniqueName:true},201);
    assert.equal(first.definition.name,'Untitled circuit');assert.equal(second.definition.name,'Untitled circuit (2)');
    await call('DELETE','/workflows/'+first.id,{revision:1});await call('DELETE','/workflows/'+second.id,{revision:1});
    const secret='PRIVATE_SENTINEL_c006';
    const graph=structuredClone(original.definition);
    graph.nodes[0]!.config={...graph.nodes[0]!.config,text:secret};
    graph.nodes[0]!.label=secret;
    const saved=await call<WorkflowRecord>('PUT','/workflows/'+original.id,{revision:original.revision,graph});
    const card=await call<WorkflowCard>('GET','/workflow-library/'+original.id);
    assert.ok(!JSON.stringify(card.preview).includes(secret));
    const cached=server.store.db.prepare('SELECT preview FROM workflow_library WHERE workflow_id=?').get(original.id) as {preview:string};
    assert.ok(!cached.preview.includes(secret));
    assert.equal(card.preview.nodes.length,3);
    const opened=await call<WorkflowCard>('PATCH','/workflow-library/'+original.id,{opened:true,favorite:true,description:'A project description'});
    assert.ok(opened.openedAt);assert.equal(opened.favorite,true);
    const viewport=await call<WorkflowRecord>('PUT','/workflows/'+original.id+'/viewport',{revision:saved.revision,viewport:{x:50,y:90,zoom:1}});
    assert.equal(viewport.revision,saved.revision);
    const after=await call<WorkflowCard>('GET','/workflow-library/'+original.id);
    assert.equal(after.modifiedAt,opened.modifiedAt);
    const copies=await Promise.all([1,2].map(()=>call<WorkflowRecord>('POST','/workflows/'+original.id+'/duplicate',
      {revision:saved.revision,name:saved.definition.name,allocateName:true,unbound:true},201)));
    assert.notEqual(copies[0]!.id,copies[1]!.id);
    assert.deepEqual(copies.map(c=>c.definition.name),['Hello Intelligence (2)','Hello Intelligence (3)']);
    const copy=await call<WorkflowCard>('GET','/workflow-library/'+copies[0]!.id);
    assert.equal(copy.description,'A project description');assert.equal(copy.favorite,false);
    const changed=structuredClone(copies[0]!.definition);changed.nodes[0]!.position.x+=400;
    await call('PUT','/workflows/'+copies[0]!.id,{revision:1,graph:changed});
    const updated=await call<WorkflowCard>('GET','/workflow-library/'+copies[0]!.id);
    assert.notDeepEqual(updated.preview,copy.preview);
    assert.deepEqual((await call<WorkflowRecord>('GET','/workflows/'+original.id)).definition.nodes,saved.definition.nodes);
    const before=[count('workflows'),count('human_profiles'),count('knowledge_files')];
    server.store.db.exec("CREATE TRIGGER fail_project BEFORE INSERT ON workflows BEGIN SELECT RAISE(ABORT,'test failure'); END");
    await call('POST','/workflow-templates/writing-style-context/instantiate',{},500);
    assert.deepEqual([count('workflows'),count('human_profiles'),count('knowledge_files')],before);
    server.store.db.exec('DROP TRIGGER fail_project');
    const template=await call<WorkflowRecord>('POST','/workflow-templates/writing-style-context/instantiate',{},201);
    assert.deepEqual([count('workflows'),count('human_profiles'),count('knowledge_files')],before.map(n=>n+1));
    const unbound=await call<WorkflowRecord>('POST','/workflows/'+template.id+'/duplicate',
      {revision:1,name:template.definition.name,allocateName:true,unbound:true},201);
    for(const node of unbound.definition.nodes) {
      if(node.type==='core.human-profile') {assert.equal(node.config.profileId,'');assert.equal(node.config.sectionId,'');}
      if(node.type==='core.local-text-file') assert.equal(node.config.fileId,'');
    }
    assert.deepEqual([count('human_profiles'),count('knowledge_files')],before.slice(1).map(n=>n+1));
    await call('DELETE','/workflows/'+unbound.id,{revision:1});
    await server.app.close();server=createApp({directory});
    const restored=await call<WorkflowCard>('GET','/workflow-library/'+original.id);
    assert.equal(restored.favorite,true);assert.equal(restored.description,'A project description');
    await call('DELETE','/workflows/'+copies[0]!.id,{revision:2});
    assert.equal(count('workflows'),3);
    const contextGraph=await call<Workflow>('GET','/examples/context-laboratory');
    const context=contextGraph.nodes.find(n=>n.type==='core.context');assert.ok(context);
    context.config.documents=[{sourceId:'private',label:'Private',text:secret,sensitivity:'private'},
      {sourceId:'normal',label:'Normal',text:'Public',sensitivity:'normal'}];
    const source=await call<WorkflowRecord>('POST','/workflows',{graph:contextGraph},201);
    const sanitized=await call<WorkflowRecord>('POST','/workflows/'+source.id+'/duplicate',
      {revision:1,name:source.definition.name,allocateName:true,unbound:true},201);
    const documents=sanitized.definition.nodes.find(n=>n.id===context.id)!.config.documents;
    assert.deepEqual(documents,[{sourceId:'normal',label:'Normal',text:'Public',sensitivity:'normal'}]);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('legacy database migration preserves graph, ID and history references',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-library-old-'));
  let server=createApp({directory});
  const row=server.store.db.prepare('SELECT * FROM workflows').get() as {id:string;revision:number;definition:string};
  const history={id:'legacy-run',workflow_id:row.id,status:'succeeded',snapshot:'{"fixture":true}',body:'{"fixture":true}'};
  server.store.db.prepare('INSERT INTO runs (id,workflow_id,status,snapshot,body) VALUES (?,?,?,?,?)')
    .run(history.id,history.workflow_id,history.status,history.snapshot,history.body);
  await server.app.close();
  const db=new DatabaseSync(join(directory,'circuits.sqlite'));
  db.exec('DROP TRIGGER workflow_library_insert; DROP TRIGGER workflow_library_modified; DROP TABLE workflow_library; DELETE FROM migrations WHERE version=10;');
  db.close();
  server=createApp({directory});
  try {
    const current=server.store.db.prepare('SELECT * FROM workflows').get() as typeof row;
    assert.deepEqual({...current},{...row});
    assert.deepEqual({...server.store.db.prepare('SELECT * FROM runs WHERE id=?').get(history.id)},history);
    const meta=server.store.db.prepare('SELECT * FROM workflow_library WHERE workflow_id=?').get(row.id) as {modified_at:null;opened_at:null};
    assert.equal(meta.modified_at,null);assert.equal(meta.opened_at,null);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});

test('ten fixture runs remain history for one project',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'smys-library-runs-')),server=createApp({directory}),f=await fixture('json');
  const call=async<T>(method:string,url:string,body?:unknown,status=200):Promise<T>=>{
    const r=await server.app.inject({method:method as 'GET',url:'/api'+url,
      headers:{host:'127.0.0.1:0',origin:'http://127.0.0.1:0'},payload:body as object});
    assert.equal(r.statusCode,status,r.body);return r.json() as T;
  };
  try {
    const [w]=await call<WorkflowRecord[]>('GET','/workflows');assert.ok(w);
    const p=await call<Provider>('POST','/providers',{alias:'library-fixture',endpoint:f.endpoint,model:'fixture',stream:false},201);
    await call('PUT','/workflows/'+w.id+'/provider-bindings/demo-model',{providerId:p.id});
    const current=await call<WorkflowRecord>('GET','/workflows/'+w.id);
    for(let i=0;i<10;i++) {
      const plan=await call<RunPlan>('POST','/workflows/'+w.id+'/plan',{});
      const run:Run=await call<Run>('POST','/workflows/'+w.id+'/runs',
        {mode:'configured',revision:current.revision,approved:true,planHash:plan.hash,maxCalls:plan.calls},202);
      let done=false;
      for(let j=0;j<200;j++) {
        const r:Run=await call<Run>('GET','/runs/'+run.id);
        if(!['queued','running'].includes(r.status)) {assert.equal(r.status,'succeeded',r.error);done=true;break;}
        await new Promise(resolve=>setTimeout(resolve,10));
      }
      assert.ok(done);
    }
    const runs=await call<Run[]>('GET','/workflows/'+w.id+'/runs');
    assert.equal(runs.length,10);assert.equal(new Set(runs.map(r=>r.id)).size,10);
    assert.equal((await call<WorkflowCard[]>('GET','/workflow-library')).length,1);
    assert.equal(f.requests.length,10);
  } finally {await server.app.close();await f.close();rmSync(directory,{recursive:true,force:true});}
});
