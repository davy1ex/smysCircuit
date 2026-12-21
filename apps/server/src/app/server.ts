import {MarkdownWorkingCopies} from '../modules/markdown-artifacts/working-copies.ts';
import {artifactCreateSchema,artifactUpdateSchema} from '../modules/markdown-artifacts/library.ts';
import {measureContextUsage} from '@circuits/contracts';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {authorizationSchema,scopeSchema,workflowSchema,normalizeUsage,measuredCost,conversationStateSchema} from '@circuits/contracts';
import {isConventionalChat} from '@circuits/contracts/conversation-graph';
import type { WorkflowRecord, InferenceMetrics,RunScope } from '@circuits/contracts';
import { createRegistry } from '@circuits/components';
import type { RegistryPort } from '@circuits/component-sdk';
import type {ResearchGateway} from '../modules/research/gateway.ts';
import {SearchProviders} from '../modules/research/providers.ts';
import { Store } from '../shared/store.ts';
import {WorkspaceLifecycle} from '../modules/chat-workspace/lifecycle.ts';
import {ChatWorkspaceService} from '../modules/chat-workspace/service.ts';
import {chatCreateSchema,chatReturnSchema,chatCollectionSchema} from '@circuits/contracts';
import { SafeError, safeMessage } from '../shared/errors.ts';
import { Providers } from '../modules/providers/infrastructure/provider.ts';
import type { RuntimeClock } from '../modules/providers/infrastructure/runtime-limits.ts';
import { validateGraph, migrateWorkflow } from '../modules/workflows/domain/graph.ts';
import { Engine } from '../modules/execution/application/engine.ts';
import {ServerConversationPreparation} from '../modules/execution/application/conversation-preparation.ts';
import { SqliteRunRepository } from '../modules/execution/infrastructure/sqlite.ts';
import { clearExecutionData, previewExecutionData } from '../modules/execution/infrastructure/clear-data.ts';
import {KnowledgeLibrary} from '../modules/knowledge/infrastructure/library.ts';
import {WorkflowLibrary} from '../modules/workflows/infrastructure/library.ts';
import {files,readTemplate,templateCard} from '../modules/workflows/templates/catalog.ts';
import {createHash} from 'node:crypto';
import {ComponentPresets} from '../modules/component-presets/library.ts';
import {SettingsLibrary} from '../modules/settings/library.ts';
import { PromptLibrary } from '../modules/prompts/infrastructure/library.ts';

export function createApp(options: { directory: string; devOrigin?: string; webRoot?: string; registry?: RegistryPort; providerTimeoutMs?:number; providerClock?:RuntimeClock; researchGateway?:ResearchGateway }) {
  const store = new Store(options.directory);
  const registry = options.registry ?? createRegistry();
  let providers: Providers;
  try { providers=new Providers(store,options.providerTimeoutMs,options.providerClock); } catch (e) { store.close(); throw e; }
  const runRepository = new SqliteRunRepository(store);
  const knowledge = new KnowledgeLibrary(store);
  const library = new WorkflowLibrary(store,registry);
  const settings=new SettingsLibrary(store);
  const chats=new ChatWorkspaceService(store,runRepository,workflow);
  const research=new SearchProviders(store);
  const conversationPreparation=new ServerConversationPreparation(runRepository,(w,s)=>chats.prepare(w,s),
    (w,id,recovering)=>{const c=chats.conversations.get(id);if(c.workflowId!==w.id || (!recovering && c.revision!==w.revision)) throw new SafeError('SCOPE','Conversation graph does not match',422);return c.id;},
    (id,alias,allowDefault)=>providers.resolveBinding(chats.conversations.bindings(id)[alias],alias,allowDefault));
  const engine = new Engine(runRepository,registry,providers,knowledge,()=>settings.read().overrides,conversationPreparation,options.researchGateway ?? research);
  const prompts = new PromptLibrary(store);
  const componentPresets=new ComponentPresets(store,registry);
  const app = Fastify({ logger: false, bodyLimit: 1048576 });
  let probing = false;
  function writable() { if (engine.busy || probing) throw new SafeError('BUSY','An execution or probe is active',409); }
  function workflow(id: string): WorkflowRecord {
    const row = store.db.prepare('SELECT * FROM workflows WHERE id=?').get(id) as {id:string;revision:number;definition:string} | undefined;
    if (!row) throw new SafeError('NOT_FOUND','Workflow not found',404);
    return { ...row, definition: migrateWorkflow(JSON.parse(row.definition)) };
  }
  const conversations=chats.conversations;
  const workspace=new WorkspaceLifecycle(store,conversations);
  function editorConversation(id:string) {
    const c=conversations.find(id);
    return c && (c.id===id || !store.db.prepare('SELECT 1 FROM workflows WHERE id=?').get(id)) ? c : undefined;
  }
  function editorGraph(id:string) {
    const c=editorConversation(id);
    return c ? conversations.graph(c) : workflow(id);
  }
  function executionInput(id:string,scope?:RunScope) {
    const c=editorConversation(id) ?? (scope?.chatTurn ? conversations.find(id) : undefined);
    if(scope?.conversationId && (!c || conversations.get(scope.conversationId).id!==c.id))
      throw new SafeError('SCOPE','Conversation does not belong to this editor',422);
    if(scope?.chatTurn) {
      if(c && (store.db.prepare('SELECT lifecycle FROM conversations WHERE id=?').get(c.id) as {lifecycle:string}).lifecycle==='archived') throw new SafeError('ARCHIVED','Restore this conversation before running a turn',409);
      if(!c) throw new SafeError('CHAT','Create a conversation first',422);
      return {graph:conversations.graph(c),scope:{...scope,conversationId:c.id}};
    }
    if(scope?.conversationId) throw new SafeError('SCOPE','Conversation identity requires a chat turn',422);
    return {graph:editorGraph(id),scope};
  }
  function setupChat(id:string) {
    if(!store.db.prepare('SELECT 1 FROM conversation_aliases WHERE legacy_id=? AND follow_setup=1').get(id)) return undefined;
    const c=conversations.find(id);return c && !conversations.latest(c.id)?c:undefined;
  }
  function ensureDefaultChat(id:string) {
    const graph=workflow(id);
    if(isConventionalChat(graph.definition) && !conversations.find(id)) {
      const initial=graph.definition.nodes.find(n=>n.id==='initial')!;
      const seed=conversationStateSchema.parse(JSON.parse(String(initial.config.value)));
      const c=conversations.create(graph,graph.definition.name,{seed});
      store.db.prepare('INSERT INTO conversation_aliases VALUES (?,?,1)').run(id,c.id);
    }
  }
  if (!store.db.prepare('SELECT version FROM migrations WHERE version=3').get()) {
    if (!store.db.prepare('SELECT id FROM workflows LIMIT 1').get()) {
      const graph = JSON.parse(readFileSync(resolve('examples/workflows/01-hello-intelligence.json'),'utf8'));
      validateGraph(graph,registry,true);
      store.db.prepare('INSERT INTO workflows VALUES (?,?,?)').run(randomUUID(),1,JSON.stringify(graph));
    }
    store.db.prepare('INSERT INTO migrations VALUES (3)').run();
  }
  app.addHook('onRequest', async (req,reply) => {
    const address = app.server.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const hosts = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
    if (options.devOrigin) hosts.add(new URL(options.devOrigin).host);
    const host = req.headers.host ?? '';
    const origin = req.headers.origin;
    const origins = new Set(['http://127.0.0.1:' + port, 'http://localhost:' + port, ...(options.devOrigin ? [options.devOrigin] : [])]);
    if (!hosts.has(host) || (origin && !origins.has(origin)) || (req.method !== 'GET' && req.method !== 'HEAD' && (!origin || !origins.has(origin)))) {
      return reply.code(403).send({ code:'ORIGIN', message:'Untrusted host or origin', requestId:req.id });
    }
    reply.header('X-Content-Type-Options','nosniff').header('X-Frame-Options','DENY')
      .header('Referrer-Policy','no-referrer')
      .header('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  });
  app.setErrorHandler((err, req, reply) => {
    const safe = err instanceof SafeError ? err : undefined;
    const statusCode = (err as {statusCode?:number}).statusCode;
    const status = safe?.status ?? (statusCode && statusCode < 500 ? statusCode : err instanceof z.ZodError ? 422 : 500);
    reply.code(status).send({ code:safe?.code ?? 'INVALID', message:safe?.message ?? (status < 500 ? 'Invalid request' : 'Operation failed safely'), requestId:req.id });
  });
  app.get('/api/settings',async()=>settings.read());
  app.put('/api/settings',async req=>settings.update(req.body));
  app.get('/api/settings/export',async()=>settings.export());
  app.get('/api/settings/storage',async()=>({engine:'SQLite',local:true,version:1}));
  app.get('/api/health', async () => ({ status:'ok', busy:engine.busy || probing }));
  app.get('/api/execution/active', async () => {
    const rows=store.db.prepare("SELECT r.id,r.workflow_id,r.status,c.conversation_id,a.legacy_id FROM runs r LEFT JOIN conversation_runs c ON c.run_id=r.id LEFT JOIN conversation_aliases a ON a.conversation_id=c.conversation_id AND a.legacy_id=r.workflow_id WHERE r.status IN ('queued','running','waiting_for_human') ORDER BY r.rowid DESC").all() as
      {id:string;workflow_id:string;status:string;conversation_id:string|null;legacy_id:string|null}[];
    const runs=rows.map(r=>({id:r.id,workflowId:r.workflow_id,status:r.status,...(r.conversation_id?{conversationId:r.conversation_id}:{}),...(r.legacy_id?{workspaceId:r.legacy_id}:{})}));
    return {run:runs[0] ?? null,runs,probing};
  });
  app.get('/api/component-presets',async()=>componentPresets.list());
  app.post('/api/component-presets',async(req,reply)=>reply.code(201).send(componentPresets.create(req.body)));
  app.put('/api/component-presets/:id',async req=>componentPresets.rename(z.object({id:z.string()}).parse(req.params).id,req.body));
  app.delete('/api/component-presets/:id',async req=>{
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    componentPresets.delete(z.object({id:z.string()}).parse(req.params).id,revision);return {ok:true};
  });
  app.get('/api/components', async () => registry.catalog());
  app.get('/api/data-types', async () => registry.types.catalog());
  const examples=files;
  app.get('/api/example-catalog', async () => Object.keys(files).map(id=>({id,name:readTemplate(id).name,description:readTemplate(id).description})));
  app.get('/api/template-resources',async()=>({
    profiles:knowledge.profiles().map(p=>({id:p.id,name:p.name,sections:p.sections.map(s=>({id:s.id,name:s.name,sensitivity:s.sensitivity}))})),
    files:knowledge.files().map(f=>({id:f.id,name:f.name,sensitivity:f.sensitivity}))
  }));
  app.get('/api/template-catalog',async()=>Object.keys(files).map(id=>templateCard(id,registry)));
  app.get('/api/examples/:id', async req => {
    const {id}=z.object({id:z.string()}).parse(req.params);
    if(!Object.hasOwn(files,id)) throw new SafeError('NOT_FOUND','Example not found',404);
    return readTemplate(id);
  });
  app.post('/api/knowledge/interview-template',async req=>{
    const {profileTargetSchema}=await import('@circuits/contracts');
    const config=profileTargetSchema.parse(req.body);
    knowledge.profile(config.profileId);
    // Resolve now to verify the private-source selection before creating a document.
    knowledge.resolve('profile-snapshot',config);
    const graph=JSON.parse(readFileSync(resolve('examples/workflows/19-know-thyself.json'),'utf8'));
    graph.nodes.find((n:{type:string})=>n.type==='core.profile-snapshot').config=config;
    return graph;
  });
  // Opening a knowledge demo explicitly creates fresh fictional resources.
  app.post('/api/knowledge/examples/:id',async req=>{
    const {id}=z.object({id:z.enum(['personal-context-laboratory','digital-conscience','writing-style-context'])}).parse(req.params);
    const graph=JSON.parse(readFileSync(resolve('examples/workflows/'+examples[id]+'.json'),'utf8'));
    const fixture=JSON.parse(readFileSync(resolve('examples/knowledge/fictional-profile.json'),'utf8'));
    const profile=knowledge.createProfile(fixture.profile.name,fixture.profile);
    const file=id==='writing-style-context' ? knowledge.saveFile({
      name:'fictional-posts.md',content:readFileSync(resolve('examples/knowledge/fictional-posts.md'),'utf8'),sensitivity:'private'
    }) : undefined;
    for(const n of graph.nodes) {
      if(n.config.profileId==='fictional-profile') n.config.profileId=profile.id;
      if(n.config.fileId==='fictional-file' && file) n.config.fileId=file.id;
    }
    return graph;
  });
  app.get('/api/workflow-library',async()=>library.cards());
  const titleSchema=z.string().trim().min(1).max(200);
  app.get('/api/workspace/navigation',async()=>workspace.navigation());
  app.post('/api/workspace/projects',async req=>workspace.project(z.object({name:titleSchema}).strict().parse(req.body).name));
  app.patch('/api/workspace/projects/:id',async req=>workspace.project(z.object({name:titleSchema}).strict().parse(req.body).name,params.parse(req.params).id));
  app.put('/api/workspace/pipelines/:id/project',async req=>workspace.assign(params.parse(req.params).id,z.object({projectId:z.string().nullable()}).strict().parse(req.body).projectId));
  app.patch('/api/chats/:id',async req=>workspace.update(params.parse(req.params).id,z.object({name:titleSchema.optional(),lifecycle:z.enum(['active','archived']).optional()}).strict().parse(req.body)));
  app.get('/api/chats/:id/deletion',async req=>workspace.deletion(params.parse(req.params).id));
  app.delete('/api/chats/:id',async req=>workspace.delete(params.parse(req.params).id,z.object({token:z.string().min(1)}).strict().parse(req.body).token));
  app.get('/api/workspace/storage',async()=>workspace.storage());
  app.get('/api/chats',async()=>conversations.list());
  app.get('/api/chat-graphs',async()=>(store.db.prepare('SELECT id FROM workflows ORDER BY rowid').all() as {id:string}[])
    .map(r=>workflow(r.id)).filter(w=>isConventionalChat(w.definition)).map(w=>({id:w.id,name:w.definition.name,revision:w.revision})));
  app.post('/api/chats',async(req,reply)=>{
    const {workflowId,name}=z.object({workflowId:z.string().min(1),name:z.string().trim().min(1).max(200).optional()}).strict().parse(req.body);
    const graph=workflow(workflowId);
    const names=new Set(conversations.list().map(c=>c.name));
    const base=graph.definition.name;
    let title=name ?? base;
    if(!name) for(let i=2;names.has(title);i++) title=base.slice(0,193)+' ('+i+')';
    const c=conversations.create(graph,title);
    return reply.code(201).send(conversations.workspace(c.id));
  });
  app.get('/api/chats/:id/workspace',async req=>conversations.workspace(z.object({id:z.string()}).parse(req.params).id));
  app.post('/api/chats/:id/adopt',async req=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    const c=conversations.get(id),latest=workflow(c.workflowId);
    if(latest.revision!==revision) throw new SafeError('STALE','Graph revision changed',409);
    if(store.db.prepare("SELECT 1 FROM conversation_runs c JOIN runs r ON r.id=c.run_id WHERE c.conversation_id=? AND r.status IN ('queued','running','waiting_for_human')").get(c.id))
      throw new SafeError('BUSY','Finish this conversation turn before changing its graph',409);
    conversations.adopt(c.id,revision);
    return conversations.workspace(c.id);
  });
  app.get('/api/chats/:id/material',async req=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    const {runId,committed}=z.object({runId:z.string().optional(),committed:z.literal('1').optional()}).parse(req.query);
    return chats.material(id,runId,committed==='1');
  });
  app.post('/api/chats/:id/create',async(req,reply)=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    const input=chatCreateSchema.parse(req.body);
    return reply.code(201).send(chats.create(id,input,{},name=>name));
  });
  app.post('/api/chats/:id/return',async req=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    return chats.returnToParent(id,chatReturnSchema.parse(req.body));
  });
  app.post('/api/chats/:id/collect',async(req,reply)=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    const input=chatCollectionSchema.parse(req.body);
    if(input.providerId) providers.row(input.providerId);
    return reply.code(201).send(chats.collect(id,input));
  });
  app.get('/api/workflow-library/:id',async req=>library.cards(z.object({id:z.string()}).parse(req.params).id)[0] ??
    (()=>{throw new SafeError('NOT_FOUND','Workflow not found',404);})());
  app.patch('/api/workflow-library/:id',async req=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    const patch=z.object({description:z.string().trim().max(500).optional(),favorite:z.boolean().optional(),opened:z.literal(true).optional()}).strict().parse(req.body);
    return library.update(id,patch);
  });
  // Instantiate existing examples and their optional fictional resources as one transaction.
  app.post('/api/workflow-templates/:id/instantiate',async(req,reply)=>{
    const {id}=z.object({id:z.string()}).parse(req.params);
    if(!Object.hasOwn(files,id)) throw new SafeError('NOT_FOUND','Example not found',404);
    const input=z.object({requestId:z.string().uuid().optional(),profileId:z.string().min(1).optional(),
      sectionId:z.string().min(1).optional(),fileId:z.string().min(1).optional(),allowPrivate:z.boolean().optional()}).strict().parse(req.body ?? {});
    const fingerprint=createHash('sha256').update(JSON.stringify([id,input])).digest('hex');
    let newId='';
    store.transaction(()=>{
      if(input.requestId) {
        const receipt=store.db.prepare('SELECT workflow_id,fingerprint FROM template_creations WHERE request_id=?').get(input.requestId) as {workflow_id:string;fingerprint:string}|undefined;
        if(receipt) {
          if(receipt.fingerprint!==fingerprint) throw new SafeError('CONFLICT','Creation request changed',409);
          newId=receipt.workflow_id;return;
        }
      }
      const graph=readTemplate(id);
      if(id==='personal-assistant') {
        if(!input.profileId || !input.sectionId) throw new SafeError('SELECTION','Select a profile and section first',422);
        const profile=knowledge.profile(input.profileId);
        const section=profile.sections.find(s=>s.id===input.sectionId);
        if(!section || (section.sensitivity==='private' && !input.allowPrivate)) throw new SafeError('SELECTION','Select and authorize the profile section',422);
        graph.nodes.find(n=>n.type==='core.human-profile')!.config={profileId:profile.id,sectionId:section.id,allowPrivate:input.allowPrivate===true};
      }
      if(id==='document-analysis') {
        if(!input.fileId) throw new SafeError('SELECTION','Select a local document first',422);
        const file=knowledge.files().find(f=>f.id===input.fileId);
        if(!file || (file.sensitivity==='private' && !input.allowPrivate)) throw new SafeError('SELECTION','Select and authorize the document',422);
        graph.nodes.find(n=>n.type==='core.local-text-file')!.config={fileId:file.id,allowPrivate:input.allowPrivate===true};
      }
      if(['personal-context-laboratory','digital-conscience','writing-style-context','context-usage-laboratory'].includes(id)) {
        const fixture=JSON.parse(readFileSync(resolve('examples/knowledge/fictional-profile.json'),'utf8'));
        const profile=knowledge.createProfile(fixture.profile.name,fixture.profile);
        const file=id==='writing-style-context' ? knowledge.saveFile({
          name:'fictional-posts.md',content:readFileSync(resolve('examples/knowledge/fictional-posts.md'),'utf8'),sensitivity:'private'
        }) : undefined;
        for(const n of graph.nodes) {
          if(n.config.profileId==='fictional-profile') n.config.profileId=profile.id;
          if(n.config.fileId==='fictional-file' && file) n.config.fileId=file.id;
        }
      }
      graph.name=library.freeName(graph.name);
      const {graph:definition}=validateGraph(graph,registry,false,true);
      newId=randomUUID();
      store.db.prepare('INSERT INTO workflows VALUES (?,?,?)').run(newId,1,JSON.stringify(definition));
      if(input.requestId) store.db.prepare('INSERT INTO template_creations VALUES (?,?,?)').run(input.requestId,newId,fingerprint);
    });
    ensureDefaultChat(newId);
    return reply.code(201).send(workflow(newId));
  });
  app.get('/api/workflows', async () => (store.db.prepare('SELECT id FROM workflows ORDER BY rowid').all() as {id:string}[]).map(r => workflow(r.id)));
  app.post('/api/workflows', async (req,reply) => {
    const {graph,uniqueName}=z.object({graph:z.unknown(),uniqueName:z.boolean().optional()}).parse(req.body);
    const {graph:definition}=validateGraph(graph,registry,false,true);
    if(uniqueName) definition.name=library.freeName(definition.name);
    const id = randomUUID();
    store.db.prepare('INSERT INTO workflows VALUES (?,?,?)').run(id,1,JSON.stringify(definition));
    ensureDefaultChat(id);
    return reply.code(201).send(workflow(id));
  });
  const params = z.object({ id:z.string() });
  app.get('/api/workflows/:id', async req => {const id=params.parse(req.params).id;return editorConversation(id)?conversations.workspace(id):workflow(id);});
  app.get('/api/workflows/:id/execution-data', async req => {
    const id=params.parse(req.params).id;
    workflow(id);
    return previewExecutionData(store,id);
  });
  app.delete('/api/workflows/:id/execution-data', async req => {
    const id=params.parse(req.params).id;
    const {confirmation,token}=z.object({confirmation:z.string(),token:z.string().regex(/^[a-f0-9]{64}$/)}).strict().parse(req.body);
    workflow(id);
    if (confirmation!==id) throw new SafeError('CONFIRMATION','Workflow confirmation does not match',422);
    // Cancellation can mark a run terminal before the engine has finished unwinding.
    if (engine.busy) throw new SafeError('BUSY','Wait for the execution engine to finish before clearing data',409);
    clearExecutionData(store,id,token);
    return {ok:true};
  });
  app.post('/api/workflows/:id/duplicate', async (req,reply) => {
    const sourceId=params.parse(req.params).id,c=editorConversation(sourceId);
    const source=editorGraph(sourceId);
    const {revision,name,allocateName,unbound}=z.object({revision:z.number().int().positive(),name:z.string().min(1).max(200),allocateName:z.boolean().optional(),unbound:z.boolean().optional()}).strict().parse(req.body);
    if(source.revision!==revision) throw new SafeError('STALE','Workflow changed. Reload before duplicating.',409);
    const bindings=c?conversations.bindings(c.id):providers.bindings(source.id);
    const id=randomUUID();
    const definition=structuredClone({...source.definition,name:allocateName?library.freeName(name):name});
    if(unbound) for(const n of definition.nodes) {
      if(n.type==='core.human-profile') n.config={...n.config,profileId:'',sectionId:'',allowPrivate:false};
      if(n.type==='core.profile-snapshot') n.config={...n.config,profileId:'',allowPrivate:false};
      if(n.type==='core.local-text-file') n.config={...n.config,fileId:'',allowPrivate:false};
      if(Array.isArray(n.config.documents)) n.config={...n.config,documents:n.config.documents.filter(d=>
        !d || typeof d!=='object' || (d as {sensitivity?:unknown}).sensitivity!=='private')};
      if(n.type==='core.memory') n.config={...n.config,messages:[]};
    }
    store.transaction(()=>{
      store.db.prepare('INSERT INTO workflows VALUES (?,?,?)').run(id,1,JSON.stringify(definition));
      store.db.prepare('UPDATE workflow_library SET description=(SELECT description FROM workflow_library WHERE workflow_id=?) WHERE workflow_id=?').run(source.id,id);
      if(!unbound) for(const [alias,providerId] of Object.entries(bindings)) providers.bind(id,alias,providerId);
    });
    ensureDefaultChat(id);
    const created=setupChat(id);
    if(created && !unbound) conversations.setBindings(created.id,bindings);
    return reply.code(201).send(workflow(id));
  });
  app.delete('/api/workflows/:id', async req => {
    const id=params.parse(req.params).id;
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    const current=workflow(id);
    if(store.db.prepare('SELECT 1 FROM conversations WHERE workflow_id=? LIMIT 1').get(id)) throw new SafeError('CONFLICT','Workflow is used by conversations',409);
    if(current.revision!==revision) throw new SafeError('STALE','Workflow changed. Reload before deleting.',409);
    if(store.db.prepare("SELECT id FROM runs WHERE workflow_id=? AND status IN ('queued','running','waiting_for_human')").get(id))
      throw new SafeError('BUSY','Wait for this workflow execution to finish before deleting it',409);
    store.transaction(()=>{
      store.db.prepare('DELETE FROM pins WHERE workflow_id=?').run(id);
      store.db.prepare('DELETE FROM events WHERE run_id IN (SELECT id FROM runs WHERE workflow_id=?)').run(id);
      store.db.prepare('DELETE FROM artifacts WHERE run_id IN (SELECT id FROM runs WHERE workflow_id=?)').run(id);
      store.db.prepare('DELETE FROM interactions WHERE workflow_id=?').run(id);
      store.db.prepare('DELETE FROM runs WHERE workflow_id=?').run(id);
      store.db.prepare('DELETE FROM provider_bindings WHERE workflow_id=?').run(id);
      store.db.prepare('DELETE FROM workflows WHERE id=?').run(id);
    });
    return {ok:true};
  });
  // Viewport edits carry their own presentation state and do not change the execution revision.
  app.put('/api/workflows/:id/viewport', async req => {
    const id=params.parse(req.params).id;
    const {revision,viewport}=z.object({revision:z.number().int().positive(),viewport:workflowSchema.shape.viewport}).strict().parse(req.body);
    const old=editorGraph(id);
    if(old.revision!==revision) throw new SafeError('STALE','Workflow changed. Reload before saving the viewport.',409);
    if(editorConversation(id)) {conversations.viewport(id,viewport);return conversations.workspace(id);}
    const definition={...old.definition,viewport};
    store.db.prepare('UPDATE workflows SET definition=? WHERE id=? AND revision=?').run(JSON.stringify(definition),id,revision);
    return workflow(id);
  });
  app.put('/api/workflows/:id', async req => {
    const id = params.parse(req.params).id;
    const { revision, graph, providerBindings } = z.object({ revision:z.number().int(), graph:z.unknown(), providerBindings:z.record(z.string(),z.string()).optional() }).parse(req.body);
    const c=editorConversation(id),old=editorGraph(id),target=old.id;
    const latest=workflow(target);
    if(old.revision!==revision) throw new SafeError('STALE','Conversation revision changed',409);
    const {graph:definition}=validateGraph(graph,registry,false,true);
    const conversationName=definition.name,viewport=definition.viewport;
    const comparable=(g:typeof definition)=>JSON.stringify({...g,name:'',viewport:{x:0,y:0,zoom:1}});
    const oldDefinition=validateGraph(old.definition,registry,false,true).graph;
    if(providerBindings) for (const [alias,providerId] of Object.entries(providerBindings)) {
      if (!definition.bindings.some(b => b.kind==='provider' && b.alias===alias)) throw new SafeError('BINDING','Undeclared provider binding',422);
      providers.row(providerId);
    }
    if(c && comparable(definition)===comparable(oldDefinition)) {
      store.transaction(()=>{
        if(providerBindings) conversations.setBindings(c.id,providerBindings);
        store.db.prepare('UPDATE conversations SET name=? WHERE id=?').run(conversationName,c.id);
        conversations.viewport(c.id,viewport);
      });
      return conversations.workspace(c.id);
    }
    if(latest.revision!==revision) throw new SafeError('STALE','Workflow changed. Adopt its latest revision before saving graph changes.',409);
    if(c) {definition.name=latest.definition.name;definition.viewport=latest.definition.viewport;}
    store.transaction(()=>{
      store.db.prepare('UPDATE workflows SET revision=revision+1,definition=? WHERE id=? AND revision=?').run(JSON.stringify(definition),target,revision);
      if(providerBindings) {
        if(c) conversations.setBindings(c.id,providerBindings);
        else {
          store.db.prepare('DELETE FROM provider_bindings WHERE workflow_id=?').run(target);
          for (const [alias,providerId] of Object.entries(providerBindings)) providers.bind(target,alias,providerId);
        }
      }
      if(c) {
        conversations.adopt(c.id,revision+1);
        conversations.viewport(c.id,viewport);
        store.db.prepare('UPDATE conversations SET name=? WHERE id=?').run(conversationName,c.id);
      } else if(isConventionalChat(definition)) {
        // The implicit CW.1 conversation follows setup edits until its first turn.
        const initialChat=setupChat(target);
        if(initialChat) {
          conversations.adopt(initialChat.id,revision+1);
          if(providerBindings) conversations.setBindings(initialChat.id,providerBindings);
        }
      }
    });
    return c ? conversations.workspace(c.id) : workflow(target);
  });
  app.get('/api/research/provider',async()=>research.settings());
  app.put('/api/research/provider',async req=>{
    writable();
    const input=z.union([
      z.object({key:z.string().min(1).max(500).nullable(),trustEndpoint:z.literal(true).optional()}).strict(),
      z.object({provider:z.enum(['brave','searxng']),endpoint:z.string().max(2048).optional(),trustEndpoint:z.literal(true).optional()}).strict()
    ]).parse(req.body);
    if('key' in input) {
      if(input.key && !input.trustEndpoint) throw new SafeError('CONSENT','Trust the Brave Search destination first',403);
      return research.configureBrave(input.key);
    }
    if(input.provider==='brave' && input.endpoint!==undefined) throw new SafeError('WEB_SETUP','Base URL applies only to SearXNG',422);
    if(input.provider==='searxng' && !input.trustEndpoint) throw new SafeError('CONSENT','Trust the SearXNG destination first',403);
    return research.select(input.provider,input.endpoint);
  });
  app.post('/api/research/provider/test',async req=>{
    writable();
    const input=z.object({provider:z.literal('searxng')}).strict().parse(req.body);
    if(input.provider!=='searxng') throw new SafeError('WEB_SETUP','Unsupported provider',422);
    probing=true;
    try {return await research.testSearxng(new AbortController().signal);}
    finally {probing=false;}
  });
  app.get('/api/providers', async () => providers.list());
  const markdown=knowledge.markdown;
  const workingCopies=new MarkdownWorkingCopies(store,markdown);
  const artifactParams=z.object({id:z.string().min(1).max(100)});
  const versionQuery=z.object({revision:z.coerce.number().int().positive()});
  app.get('/api/markdown-artifacts',async()=>markdown.list());
  app.post('/api/markdown-artifacts',async(req,reply)=>{
    const input=artifactCreateSchema.parse(req.body);
    if(input.origin?.chatId) {
      const material=chats.material(input.origin.chatId,input.origin.runId);
      if(material.privateState) input.sensitivity='private';
      if(input.origin.eventId && !material.state.events.some(e=>e.id===input.origin?.eventId))
        throw new SafeError('SOURCE','Source message not found',422);
    } else if(input.origin?.runId) runRepository.get(input.origin.runId);
    return reply.code(201).send(markdown.create(input));
  });
  const copyParams=z.object({id:z.string().min(1).max(100),copyId:z.string().min(1).max(100)});
  app.get('/api/markdown-artifacts/:id/working-copies',async req=>workingCopies.list(artifactParams.parse(req.params).id));
  app.post('/api/markdown-artifacts/:id/working-copies',async (req,reply)=>reply.code(201).send(workingCopies.checkout(artifactParams.parse(req.params).id)));
  app.get('/api/markdown-artifacts/:id/working-copies/:copyId',async req=>{
    const p=copyParams.parse(req.params);return workingCopies.inspect(p.id,p.copyId);
  });
  app.post('/api/markdown-artifacts/:id/working-copies/:copyId/import',async req=>{
    const p=copyParams.parse(req.params);
    const input=z.object({expectedRevision:z.number().int().positive(),hash:z.string().regex(/^[a-f0-9]{64}$/),reviewedConflict:z.boolean().optional()}).strict().parse(req.body);
    return workingCopies.import(p.id,p.copyId,input);
  });
  app.get('/api/markdown-artifacts/:id',async req=>markdown.get(artifactParams.parse(req.params).id));
  app.get('/api/markdown-artifacts/:id/versions',async req=>markdown.history(artifactParams.parse(req.params).id));
  app.get('/api/markdown-artifacts/:id/version',async req=>markdown.get(artifactParams.parse(req.params).id,versionQuery.parse(req.query).revision));
  app.put('/api/markdown-artifacts/:id',async req=>{
    const input=artifactUpdateSchema.parse(req.body);
    if(input.restoredFrom) throw new SafeError('INPUT','Use the restore action',422);
    if(input.origin?.chatId) {
      const material=chats.material(input.origin.chatId,input.origin.runId);
      if(material.privateState && markdown.get(artifactParams.parse(req.params).id).sensitivity!=='private')
        throw new SafeError('PRIVATE_SELECTION','Private content requires a private document',403);
      if(input.origin.eventId && !material.state.events.some(e=>e.id===input.origin?.eventId))
        throw new SafeError('SOURCE','Source message not found',422);
    } else if(input.origin?.runId) {
      const run=runRepository.get(input.origin.runId);
      const privateOutput=run.attempts.some(a=>Object.values(a.outputs ?? {}).some(v=>v.metadata?.sensitivity==='private'));
      if(privateOutput && markdown.get(artifactParams.parse(req.params).id).sensitivity!=='private')
        throw new SafeError('PRIVATE_SELECTION','Private content requires a private document',403);
    }
    return markdown.update(artifactParams.parse(req.params).id,input);
  });
  app.post('/api/markdown-artifacts/:id/restore',async req=>{
    const id=artifactParams.parse(req.params).id;
    const input=z.object({revision:z.number().int().positive(),expectedRevision:z.number().int().positive()}).strict().parse(req.body);
    const old=markdown.get(id,input.revision);
    return markdown.update(id,{name:old.name,content:old.content,expectedRevision:input.expectedRevision,restoredFrom:old.revision});
  });
  app.get('/api/chats/:id/markdown',async req=>markdown.pins(conversations.get(artifactParams.parse(req.params).id).id));
  app.put('/api/chats/:id/markdown/:artifactId',async req=>{
    const p=z.object({id:z.string(),artifactId:z.string()}).parse(req.params);
    const v=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    return markdown.pin(conversations.get(p.id).id,p.artifactId,v.revision);
  });
  app.delete('/api/chats/:id/markdown/:artifactId',async req=>{
    const p=z.object({id:z.string(),artifactId:z.string()}).parse(req.params);
    return markdown.unpin(conversations.get(p.id).id,p.artifactId);
  });
  app.get('/api/knowledge/profiles',async()=>knowledge.profiles());
  app.post('/api/knowledge/profiles',async(req,reply)=>{
    const {name}=z.object({name:z.string().min(1).max(160)}).strict().parse(req.body);
    return reply.code(201).send(knowledge.createProfile(name));
  });
  app.put('/api/knowledge/profiles/:id',async req=>{
    const {revision,profile}=z.object({revision:z.number().int().positive(),profile:z.unknown()}).strict().parse(req.body);
    return knowledge.updateProfile(params.parse(req.params).id,revision,profile);
  });
  app.delete('/api/knowledge/profiles/:id',async req=>{
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    knowledge.deleteProfile(params.parse(req.params).id,revision);return {ok:true};
  });
  app.get('/api/knowledge/profiles/:id/export',async req=>knowledge.exportProfile(params.parse(req.params).id));
  app.post('/api/knowledge/import',async(req,reply)=>reply.code(201).send(knowledge.importProfile(req.body)));
  app.get('/api/knowledge/files',async()=>knowledge.files());
  app.post('/api/knowledge/files',async(req,reply)=>reply.code(201).send(knowledge.saveFile(req.body)));
  app.put('/api/knowledge/files/:id',async req=>{
    const {revision,file}=z.object({revision:z.number().int().positive(),file:z.unknown()}).strict().parse(req.body);
    return knowledge.saveFile(file,params.parse(req.params).id,revision);
  });
  app.delete('/api/knowledge/files/:id',async req=>{
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    knowledge.deleteFile(params.parse(req.params).id,revision);return {ok:true};
  });
  app.get('/api/prompts', async () => prompts.list());
  app.post('/api/prompts', async (req,reply) => reply.code(201).send(prompts.save(req.body)));
  app.put('/api/prompts/:id', async req => prompts.save(req.body,params.parse(req.params).id));
  app.delete('/api/prompts/:id', async req => {
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    prompts.delete(params.parse(req.params).id,revision);return {ok:true};
  });
  app.get('/api/workflows/:id/pins', async req => {
    const id=params.parse(req.params).id; const graph=editorGraph(id);return editorConversation(id)?{}:engine.pins(graph.id);
  });
  app.put('/api/workflows/:id/pins/:nodeId', async req => {
    writable();
    const {id,nodeId}=z.object({id:z.string(),nodeId:z.string()}).parse(req.params);
    const {runId}=z.object({runId:z.string().optional()}).strict().parse(req.body);
    if(editorConversation(id)) throw new SafeError('PIN','Chat workspace does not use pins',422);
    engine.pin(workflow(id),nodeId,runId);return engine.pins(id);
  });
  app.post('/api/providers', async (req,reply) => { writable(); return reply.code(201).send(providers.save(req.body)); });
  app.put('/api/providers/:id', async req => { writable(); return providers.save(req.body,params.parse(req.params).id); });
  app.get('/api/workflows/:id/provider-bindings', async req => {
    const id=params.parse(req.params).id,c=editorConversation(id);return c?conversations.bindings(c.id):providers.bindings(editorGraph(id).id);
  });
  app.put('/api/workflows/:id/provider-bindings/:alias', async req => {
    const {id,alias}=z.object({id:z.string(),alias:z.string()}).parse(req.params);
    const current=editorGraph(id),target=current.id;
    const {providerId}=z.object({providerId:z.string()}).parse(req.body);
    if (!current.definition.bindings.some(b=>b.kind==='provider' && b.alias===alias))
      throw new SafeError('BINDING','Undeclared provider binding',422);
    let result:Record<string,string>={};
    store.transaction(()=>{
      const c=editorConversation(id);
      if(c) {
        providers.row(providerId);result={...conversations.bindings(c.id),[alias]:providerId};conversations.setBindings(c.id,result);
      } else {
        const previous=providers.bindings(target)[alias];
        result=providers.bind(target,alias,providerId);
        if(previous!==providerId) {
          store.db.prepare('UPDATE workflows SET revision=revision+1 WHERE id=?').run(target);
          const defaultChat=setupChat(target);
          if(defaultChat) {
            conversations.setBindings(defaultChat.id,{...conversations.bindings(defaultChat.id),[alias]:providerId});
            conversations.adopt(defaultChat.id,current.revision+1);
          }
        }
      }
    });
    return result;
  });
  app.put('/api/providers/:id/default', async req => {
    writable();
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    const id=params.parse(req.params).id;
    if(providers.row(id).revision!==revision) throw new SafeError('STALE','Provider changed',409);
    return providers.setDefault(id);
  });
  app.delete('/api/providers/:id/default', async req => {
    writable();
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    const id=params.parse(req.params).id;
    if(providers.row(id).revision!==revision) throw new SafeError('STALE','Provider changed',409);
    return providers.clearDefault(id);
  });
  app.post('/api/providers/:id/models', async req => {
    writable();
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    return providers.discover(params.parse(req.params).id,revision);
  });
  app.post('/api/provider-model-discovery', async req => {
    writable();
    const {endpoint,key,trustEndpoint}=z.object({endpoint:z.string().url().max(2048),key:z.string().min(1).max(4096).optional(),trustEndpoint:z.boolean().optional()}).strict().parse(req.body);
    return providers.discoverDraft(endpoint,key,trustEndpoint);
  });
  app.post('/api/providers/:id/trust', async req => {
    writable();
    const {approved,revision,endpoint}=z.object({approved:z.literal(true),revision:z.number().int(),endpoint:z.string()}).strict().parse(req.body);
    void approved;
    return providers.trust(params.parse(req.params).id,revision,endpoint);
  });
  app.get('/api/providers/:id/probes', async req=>{
    const id=params.parse(req.params).id; providers.row(id);
    return (store.db.prepare('SELECT id,status,at,calls,metrics FROM provider_probes WHERE provider_id=? ORDER BY at DESC LIMIT 10').all(id) as
      {id:string;status:string;at:string;calls:number;metrics:string|null}[]).map(r=>({...r,metrics:r.metrics?JSON.parse(r.metrics) as InferenceMetrics:undefined}));
  });
  app.post('/api/providers/:id/probe', async req => {
    writable();
    const id = params.parse(req.params).id;
    const row = providers.row(id);
    const auth = z.object({ approved:z.literal(true), revision:z.number().int(), endpoint:z.string(), model:z.string(), maxCalls:z.literal(1), sensitivity:z.literal('non-sensitive') }).strict().parse(req.body);
    if (auth.revision !== row.revision || auth.endpoint !== row.endpoint || auth.model !== row.model) throw new SafeError('STALE','Provider changed',409);
    const profile = providers.alias(row.alias);
    if (!profile.trusted) throw new SafeError('TRUST_REQUIRED','Trust this external destination in provider settings first',403);
    const probeId=randomUUID();
    store.db.prepare('INSERT INTO provider_probes (id,provider_id,revision,calls,status,at) VALUES (?,?,?,?,?,?)').run(probeId,id,row.revision,0,'running',new Date().toISOString());
    probing = true;
    let metrics:InferenceMetrics|undefined;
    let start:number|undefined;
    const save=()=>store.db.prepare('UPDATE provider_probes SET metrics=? WHERE id=?').run(metrics?JSON.stringify(metrics):null,probeId);
    try {
      await providers.infer(profile,'','Reply with OK.',new AbortController().signal,() => {
        if(profile.stream && metrics && start!==undefined && metrics.firstTokenMs===undefined) metrics.firstTokenMs=performance.now()-start;
      },(u,final)=>{
        if(metrics) {metrics.usage=normalizeUsage(u);metrics.usageSource='provider';if(final) metrics.usageComplete=true;}
      },(payload) => {
        start=performance.now();
        metrics={providerId:profile.id,providerName:profile.alias,requestedModel:profile.model,status:'running',
          startedAt:new Date().toISOString(),timingSource:'client',contextUsage:measureContextUsage(payload,{windowTokens:profile.runtimeLimits.contextWindowTokens}),...(profile.price?{price:{...profile.price}}:{})};
        store.db.prepare('UPDATE provider_probes SET calls=1 WHERE id=?').run(probeId);save();
      },{onModel:model=>{if(metrics) metrics.reportedModel=model;}});
      if(metrics) metrics.status='succeeded';
      store.db.prepare('UPDATE provider_probes SET status=? WHERE id=?').run('succeeded',probeId);
      return { status:'ok', calls:1 };
    } catch (e) {
      if(metrics) metrics.status='failed';
      store.db.prepare('UPDATE provider_probes SET status=? WHERE id=?').run('failed',probeId);
      if(e instanceof SafeError) throw e;
      throw new SafeError('PROBE',safeMessage(e),502);
    } finally {
      if(metrics && start!==undefined) {
        metrics.elapsedMs=Math.max(0,performance.now()-start);
        const ms=metrics.firstTokenMs===undefined?metrics.elapsedMs:metrics.elapsedMs-metrics.firstTokenMs;
        if(metrics.usage?.output!==undefined && ms>0) metrics.tokensPerSecond=metrics.usage.output*1000/ms;
        metrics.cost=measuredCost(metrics.usage,metrics.price);save();
      }
      probing = false;
    }
  });
  function expectedWorkflow(id:string, revision?:number) {
    const current=workflow(id);
    if (revision!==undefined && current.revision!==revision) throw new SafeError('WORKFLOW_STALE','Workflow changed in another editor',409);
    return current;
  }
  app.post('/api/workflows/:id/plan', async req => {
    const {revision,scope}=z.object({revision:z.number().int().positive().optional(),scope:scopeSchema.optional()}).strict().parse(req.body ?? {});
    const input=executionInput(params.parse(req.params).id,scope);
    if(revision!==undefined && input.graph.revision!==revision) throw new SafeError('WORKFLOW_STALE','Workflow changed',409);
    return engine.plan(input.graph,input.scope);
  });
  // Planning resolves local resources and validates the graph without contacting providers.
  app.post('/api/workflows/:id/readiness', async req => {
    const {revision}=z.object({revision:z.number().int().positive()}).strict().parse(req.body);
    const current=expectedWorkflow(params.parse(req.params).id,revision);
    try {
      const plan=engine.plan(current);
      return {ready:true,calls:plan.calls};
    } catch(error) {
      if(error instanceof SafeError) return {ready:false,code:error.code,message:error.message};
      throw error;
    }
  });
  app.post('/api/workflows/:id/runs', async (req,reply) => {
    if (probing) throw new SafeError('BUSY','Provider probe is active',409);
    const auth = authorizationSchema.parse(req.body);
    const input=executionInput(params.parse(req.params).id,'mode' in auth ? auth.scope : undefined);
    if('mode' in auth && input.graph.revision!==auth.revision) throw new SafeError('WORKFLOW_STALE','Workflow changed',409);
    const authorization='mode' in auth ? {...auth,scope:input.scope} : auth;
    await engine.checkSearchReadiness(input.graph,authorization);
    const latest=executionInput(params.parse(req.params).id,'mode' in auth ? auth.scope : undefined);
    if(latest.graph.revision!==input.graph.revision) throw new SafeError('WORKFLOW_STALE','Workflow changed during readiness check',409);
    return reply.code(202).send(engine.start(latest.graph,authorization));
  });
  app.get('/api/workflows/:id/runs', async req => {
    const id = params.parse(req.params).id; const c=editorConversation(id);
    if(c) return (store.db.prepare('SELECT r.id FROM runs r JOIN conversation_runs c ON c.run_id=r.id WHERE c.conversation_id=? ORDER BY r.rowid DESC LIMIT 50').all(c.id) as {id:string}[]).map(r=>engine.get(r.id));
    workflow(id);
    const defaultChat=conversations.find(id);
    return (store.db.prepare('SELECT r.id FROM runs r LEFT JOIN conversation_runs c ON c.run_id=r.id WHERE r.workflow_id=? AND (c.run_id IS NULL OR c.conversation_id=?) ORDER BY r.rowid DESC LIMIT 50')
      .all(id,defaultChat?.id ?? '') as {id:string}[]).map(r=>engine.get(r.id));
  });
  app.get('/api/runs/:id', async req => engine.get(params.parse(req.params).id));
  app.post('/api/workflows/:id/runs/:runId/interactions/:interactionId', async req => {
    const {id,runId,interactionId}=z.object({id:z.string(),runId:z.string(),interactionId:z.string()}).parse(req.params);
    const c=editorConversation(id),run=engine.get(runId);
    if(c && !conversations.belongs(runId,c.id)) throw new SafeError('INTERACTION','Run belongs to another conversation',409);
    return engine.act(c?run.workflowId:id,runId,interactionId,req.body);
  });
  app.post('/api/runs/:id/cancel', async req => engine.cancel(params.parse(req.params).id));
  app.get('/api/runs/:id/graph', async req => {
    const id=params.parse(req.params).id;
    engine.get(id);
    const snapshot=runRepository.snapshot(id) as {workflow:WorkflowRecord};
    return snapshot.workflow.definition;
  });
  app.get('/api/runs/:id/nodes/:nodeId', async req => {
    const { id,nodeId } = z.object({id:z.string(),nodeId:z.string()}).parse(req.params);
    const attempt = engine.get(id).attempts.find(a => a.nodeId === nodeId);
    if (!attempt) throw new SafeError('NOT_FOUND','Node attempt not found',404);
    return attempt;
  });
  app.get('/api/runs/:id/nodes/:nodeId/config', async req => {
    const {id,nodeId}=z.object({id:z.string(),nodeId:z.string()}).parse(req.params);
    if(!engine.get(id).attempts.some(a=>a.nodeId===nodeId)) throw new SafeError('NOT_FOUND','Node attempt not found',404);
    const snapshot=runRepository.snapshot(id) as {workflow:WorkflowRecord};
    const node=snapshot.workflow.definition.nodes.find(n=>n.id===nodeId);
    if(!node) throw new SafeError('NOT_FOUND','Snapshot node not found',404);
    return {nodeId:node.id,type:node.type,version:node.version,config:node.config};
  });
  app.get('/api/artifacts/:id', async req => {
    const row = store.db.prepare('SELECT body FROM artifacts WHERE id=?').get(params.parse(req.params).id) as {body:string} | undefined;
    if (!row) throw new SafeError('NOT_FOUND','Artifact not found',404);
    return JSON.parse(row.body);
  });
  app.get('/api/runs/:id/events', async (req,reply) => {
    const id = params.parse(req.params).id;
    const query = z.object({afterSeq:z.coerce.number().int().min(0).default(0)}).parse(req.query);
    const last = Number(req.headers['last-event-id'] ?? 0);
    let seq = Math.max(query.afterSeq, Number.isSafeInteger(last) ? last : 0);
    engine.get(id);
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, { 'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', 'Connection':'keep-alive', 'X-Accel-Buffering':'no' });
    const lastReasoning=new Map<string,string>();
    const tick = () => {
      if (res.destroyed || res.writableEnded) return;
      try {
        for(const reasoning of Object.values(engine.liveReasonings(id))) {
          const encoded=JSON.stringify(reasoning);
          if(encoded===lastReasoning.get(reasoning.attemptId)) continue;
          res.write('event: transient-reasoning\ndata: '+encoded+'\n\n');
          lastReasoning.set(reasoning.attemptId,encoded);
        }
        const events = engine.events(id,seq);
        for (const ev of events) { res.write('id: ' + ev.seq + '\ndata: ' + JSON.stringify(ev) + '\n\n'); seq = ev.seq; }
        if (events.length < 500 && !['queued','running','waiting_for_human'].includes(engine.get(id).status)) { clearInterval(timer); res.end(); }
      } catch (error) {
        clearInterval(timer);
        // A completed or cancelled run can be deleted while its stream is open.
        if (error instanceof SafeError && error.code==='NOT_FOUND') res.end();
        else res.destroy();
      }
    };
    const timer = setInterval(tick,100);
    res.on('close', () => clearInterval(timer)); tick();
  });
  if (options.webRoot && existsSync(options.webRoot)) {
    void app.register(fastifyStatic, { root:resolve(options.webRoot), prefix:'/' });
  }
  app.addHook('onClose', async () => {
    if ((engine.busy && !engine.waiting) || probing) throw new Error('Wait for active work before closing');
    store.close();
  });
  return { app, engine, store, componentPresets };
}
