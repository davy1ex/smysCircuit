import {issueRunPolicy,verifyRunPolicy,effectiveLoopLimit,admits,plannedCalls} from './run-policy.ts';
import type {RunPolicy} from './run-policy.ts';
import {requiresConversationPreparation} from './conversation-preparation.ts';
import type {ConversationPreparation} from './conversation-preparation.ts';
import {supportsModelTools,normalizeUsage,measuredCost,measureContextUsage} from '@circuits/contracts';
import type {ResearchGateway} from '../../research/gateway.ts';
import type {KnowledgeResolver,ResolvedKnowledge} from '../../knowledge/domain/port.ts';
import {resolveGeneration,manifestForNode,effectiveBudget,defaultSampling} from '@circuits/contracts';
import type {LiveReasoning,LiveReasonings} from '@circuits/contracts';
import { createHash, randomUUID } from 'node:crypto';
import type { ArtifactValue, Attempt, Provider, Run, RunPlan, Authorization, WorkflowRecord, Workflow, RunScope, CircuitNode, Interaction } from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type { RegistryPort } from '@circuits/component-sdk';
import { contextSchema, makeContextDocument, humanActionSchema, runtimeLimitsSchema, DEFAULT_BUDGET, dependsOnLoop, validateChoice, interactionSpecSchema, profileProposalSchema, approvedProfileProposal, profileReviewActionSchema } from '@circuits/contracts';
import type { RunRepository } from '../domain/repository.ts';
import { SafeError, safeMessage } from '../../../shared/errors.ts';
import type { ProviderGateway } from '../../providers/application/port.ts';
import { validateGraph } from '../../workflows/domain/graph.ts';

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
// Historical C002 artifacts used a string for context. Upgrade only the
// in-memory delivery, retaining the original committed identity and source.
async function resolveArtifact(value:ArtifactValue):Promise<ArtifactValue> {
  if (value.type!=='context' || typeof value.value!=='string') return value;
  const doc=await makeContextDocument({sourceId:'legacy:'+ (value.source?.nodeId ?? value.id ?? 'context'),
    label:'Context',text:value.value,sensitivity:value.metadata?.sensitivity ?? 'normal'});
  return {...value,value:[doc]};
}
function privateValue(v:ArtifactValue):boolean {
  return v.metadata?.sensitivity==='private' || (v.type==='context' && typeof v.value!=='string' && contextSchema.parse(v.value).some(d=>d.sensitivity==='private'));
}
function remoteEndpoint(endpoint:string) {
  return !['localhost','127.0.0.1'].includes(new URL(endpoint).hostname);
}
const now = () => new Date().toISOString();
type Continuation = {order:CircuitNode[]; reused:[string,Attempt][]; replay?:Record<string,ArtifactValue[]>; fingerprints:Record<string,string>; index:number};
type Snapshot = { settings?:Record<string,import('@circuits/contracts').SettingValue>; knowledge?:Record<string,ResolvedKnowledge>; workflow: WorkflowRecord; providers: Provider[]; bindings: Record<string,Provider>; plan: RunPlan; authorization: Authorization };
function hasHumanBoundary(graph:Workflow,registry:RegistryPort,id:string,seen=new Set<string>()):boolean {
  if(seen.has(id)) return false;
  seen.add(id);
  const node=graph.nodes.find(n=>n.id===id);
  return !!node && (registry.get(node.type,node.version)?.manifest.behavior==='human' ||
    graph.edges.filter(e=>e.target===id).some(e=>hasHumanBoundary(graph,registry,e.source,seen)));
}
export class Engine {
  private active=new Map<string,{id:string;controller:AbortController;waiting?:string;policy:RunPolicy}>();
  private reasoningLive=new Map<string,LiveReasonings>();
  liveReasonings(id:string):LiveReasonings {return this.reasoningLive.get(id) ?? {};}
  liveReasoning(id:string):LiveReasoning|undefined {return Object.values(this.liveReasonings(id)).at(-1);}
  constructor(private repo: RunRepository, private registry: RegistryPort, private providers: ProviderGateway, private knowledge?:KnowledgeResolver, private readSettings:()=>Record<string,import('@circuits/contracts').SettingValue>=()=>({}), private conversation?:ConversationPreparation,private research?:ResearchGateway) {
    for (const run of this.repo.unfinished()) {
      if (run.status==='waiting_for_human') {
        const interaction=run.attempts.find(a=>a.status==='waiting_for_human')?.interaction;
        if (!interaction) throw new SafeError('RECOVERY','Invalid waiting execution state',500);
        const snap=this.repo.snapshot(run.id) as Snapshot;
        const policy=this.recoverPolicy(snap.workflow,run);
        this.active.set(run.id,{id:run.id,controller:new AbortController(),waiting:interaction.id,policy});
        continue;
      }
      run.status = 'interrupted'; run.endedAt = now(); run.error = 'Server stopped before execution finished';
      for (const a of run.attempts) if (a.status === 'running' || a.status === 'queued') { a.status = 'interrupted'; a.endedAt = now(); if(a.metrics) a.metrics.status='interrupted'; }
      this.repo.transaction(() => { this.repo.save(run); this.repo.event(run.id, 'run.terminal', undefined, { status: run.status }); });
    }
  }
  private recoverPolicy(workflow:WorkflowRecord,run:Run):RunPolicy {
    if(run.scope && this.conversation) return verifyRunPolicy(this.conversation.policy(workflow,{...run.scope,...(run.conversationId?{conversationId:run.conversationId}:{})},run.id));
    return issueRunPolicy(workflow.definition,{kind:'exclusive'});
  }
  get busy() { return this.active.size>0; }
  get waiting() { return this.busy && [...this.active.values()].every(a=>!!a.waiting); }
  async stop(preserveWaiting=false) {
    for(const a of [...this.active.values()]) if(!preserveWaiting || !a.waiting) this.cancel(a.id);
    while([...this.active.values()].some(a=>!preserveWaiting || !a.waiting)) await new Promise(resolve => setTimeout(resolve, 20));
  }
  get(id:string) { return this.repo.get(id); }
  events(id:string,after:number) { return this.repo.events(id,after); }
  pins(workflowId:string) { return this.repo.pins(workflowId); }
  private hasKnowledgeAncestor(graph:Workflow,id:string,seen=new Set<string>()):boolean {
    if(seen.has(id)) return false;
    seen.add(id);
    const n=graph.nodes.find(n=>n.id===id);
    return !!n && (!!this.registry.get(n.type,n.version)?.manifest.resourceSource ||
      graph.edges.filter(e=>e.enabled && e.target===id).some(e=>this.hasKnowledgeAncestor(graph,e.source,seen)));
  }
  pin(workflow:WorkflowRecord,nodeId:string,runId?:string) {
    if (!runId) { this.repo.setPin(workflow.id,nodeId); return; }
    const node=workflow.definition.nodes.find(n=>n.id===nodeId);
    const def=node && this.registry.get(node.type,node.version);
    const run=this.repo.get(runId);
    const attempt=run.attempts.find(a=>a.nodeId===nodeId);
    if (!def || this.hasKnowledgeAncestor(workflow.definition,nodeId) || this.hasKnowledgeAncestor((this.repo.snapshot(runId) as Snapshot).workflow.definition,nodeId) || dependsOnLoop(workflow.definition,nodeId) || dependsOnLoop((this.repo.snapshot(runId) as Snapshot).workflow.definition,nodeId) || hasHumanBoundary(workflow.definition,this.registry,nodeId) ||
      hasHumanBoundary((this.repo.snapshot(runId) as Snapshot).workflow.definition,this.registry,nodeId) ||
      def.manifest.behavior==='sink' || def.manifest.outputs.length!==1 ||
      run.workflowId!==workflow.id || attempt?.status!=='succeeded' || !attempt.fingerprint ||
      attempt.component?.type!==node?.type || attempt.component?.version!==node?.version ||
      !def.manifest.outputs.every(p=>attempt.outputs?.[p.id]?.type===p.type))
      throw new SafeError('PIN','Only committed compatible single outputs can be pinned',422);
    this.repo.setPin(workflow.id,nodeId,runId);
  }
  private prepare(workflow:WorkflowRecord, scope:RunScope = {mode:'workflow'}) {
    const needsConversation=requiresConversationPreparation(scope);
    if(needsConversation) {
      if(!this.conversation) throw new SafeError('SCOPE','Conversation preparation is unavailable',422);
      workflow=this.conversation.prepare(workflow,scope);
    }
    const bound=(alias:string,allowDefault=false)=>this.conversation?.provider?.(scope,alias,allowDefault) ?? this.providers.bound(workflow.id,alias,allowDefault);
    const policy=verifyRunPolicy(this.conversation?.policy(workflow,scope) ?? issueRunPolicy(workflow.definition,{kind:'exclusive'}));
    const settings=this.readSettings();
    const {graph,order:all} = validateGraph(workflow.definition,this.registry,false);
    if(all.some(n=>this.registry.get(n.type,n.version)?.manifest.loopState && !graph.loops?.some(l=>l.stateNode===n.id)))
      throw new SafeError('LOOP','Loop State must belong to a bounded loop',422);
    if(scope.mode!=='workflow' && dependsOnLoop(graph,scope.nodeId ?? ''))
      throw new SafeError('SCOPE','Loop results require a complete workflow run',422);
    const nodes=new Map(all.map(n=>[n.id,n]));
    if (scope.mode!=='workflow' && (!scope.nodeId || !nodes.has(scope.nodeId)))
      throw new SafeError('SCOPE','Select a valid target node',422);
    const pins=scope.usePins===false ? {} : this.repo.pins(workflow.id);
    const reused=new Map<string,Attempt>();
    const selected=new Set<string>();
    const incoming=(id:string)=>graph.edges.filter(e=>e.enabled && e.target===id).sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id));
    const hasHumanAncestor=(id:string)=>hasHumanBoundary(graph,this.registry,id);
    const pinned=(id:string)=>{
      const runId=pins[id];
      if(runId && dependsOnLoop(graph,id)) throw new SafeError('PIN','Loop results cannot be pinned',422);
      if (!runId) return false;
      if (hasHumanAncestor(id) || dependsOnLoop((this.repo.snapshot(runId) as Snapshot).workflow.definition,id) || hasHumanBoundary((this.repo.snapshot(runId) as Snapshot).workflow.definition,this.registry,id))
        throw new SafeError('INPUT','Pins beyond a human interaction cannot authorize a new run',422);
      const a=this.repo.get(runId).attempts.find(a=>a.nodeId===id);
      const n=nodes.get(id), def=n && this.registry.get(n.type,n.version);
      if (!a || a.status!=='succeeded' || !def || a.component?.type!==n?.type || a.component?.version!==n?.version || !def.manifest.outputs.every(p=>a.outputs?.[p.id]?.type===p.type))
        throw new SafeError('PIN','Pinned output is incompatible: '+id,422);
      reused.set(id,a); return true;
    };
    const visit=(id:string)=>{
      if (selected.has(id)) return;
      selected.add(id);
      if (pinned(id)) return;
      for (const e of incoming(id)) visit(e.source);
    };
    if (scope.mode==='workflow') for (const n of all) {
      if (!graph.edges.some(e=>e.enabled && e.source===n.id) &&
        !this.registry.get(n.type,n.version)?.manifest.resourceSource) visit(n.id);
    }
    else if (scope.mode==='upstream') visit(scope.nodeId!);
    else {
      selected.add(scope.nodeId!);
      if (scope.mode==='node') for (const e of incoming(scope.nodeId!)) pinned(e.source);
    }
    const order=all.filter(n=>selected.has(n.id));
    // Plan only provably active network branches. Unknown conditions remain
    // conservative and still require authorization.
    const staticallyInactive=new Set<string>();
    const unavailablePorts=new Set<string>();
    if(scope.mode==='workflow' && !Object.keys(pins).length) for(const n of order) {
      const edges=incoming(n.id);
      const missing=edges.filter(e=>staticallyInactive.has(e.source) || unavailablePorts.has(e.source+'/'+e.sourcePort));
      const oneActive=this.registry.get(n.type,n.version)?.manifest.inputPolicy==='one-active';
      if(edges.length && (oneActive ? missing.length===edges.length : missing.length>0)) {
        staticallyInactive.add(n.id);continue;
      }
      if(n.type.startsWith('core.route-') && n.version==='1.0.0') {
        const condition=edges.find(e=>e.targetPort==='condition');
        const source=condition && nodes.get(condition.source);
        if(source?.type==='core.boolean' && condition?.sourcePort==='boolean' && typeof source.config.value==='boolean')
          unavailablePorts.add(n.id+'/'+(source.config.value?'false':'true'));
      }
    }

    const bindings:Record<string,Provider>={};
    const profiles=new Map<string,Provider>();
    const resolvedKnowledge:Record<string,ResolvedKnowledge>={};
    const resolveKnowledge=(n:CircuitNode):ResolvedKnowledge|undefined=>{
      const kind=this.registry.get(n.type,n.version)?.manifest.resourceSource;
      if(!kind) return undefined;
      if(!this.knowledge) throw new SafeError('RESOURCE_MISSING','Knowledge storage unavailable',422);
      return resolvedKnowledge[n.id] ??= this.knowledge.resolve(kind,n.config);
    };
    const fingerprintCache=new Map<string,string>();
    const fingerprint=(n:CircuitNode):string=>{
      const cached=fingerprintCache.get(n.id); if(cached) return cached;
      const def=this.registry.get(n.type,n.version)!;
      const providers=def.manifest.fields.filter(f=>f.kind==='provider' && !(f.overriddenBy && incoming(n.id).some(e=>e.targetPort===f.overriddenBy)))
        .map(f=>{ const alias=String(n.config[f.key] ?? ''); return [alias,bound(alias,true)]; });
      const value=digest({node:{id:n.id,type:n.type,version:n.version,config:n.config},providers,knowledge:resolveKnowledge(n),
        inputs:incoming(n.id).map(e=>[e.id,e.source,e.sourcePort,e.targetPort,e.order,
          pins[e.source] ? this.repo.get(pins[e.source]!).attempts.find(a=>a.nodeId===e.source)?.outputs : fingerprint(nodes.get(e.source)!)])});
      fingerprintCache.set(n.id,value);return value;
    };
    const fingerprints:Record<string,string>={};
    const sourceRun=scope.runId ? this.repo.get(scope.runId) : undefined;
    if (sourceRun && sourceRun.workflowId!==workflow.id) throw new SafeError('SCOPE','Source run belongs to another workflow',422);
    let replay:Record<string,ArtifactValue[]>|undefined;
    if ((scope.mode==='node' || scope.mode==='replay') && hasHumanAncestor(scope.nodeId!))
      throw new SafeError('SCOPE','Run Upstream to obtain a new human decision for this node',422);
    if (scope.mode==='replay') {
      if(sourceRun && hasHumanBoundary((this.repo.snapshot(sourceRun.id) as Snapshot).workflow.definition,this.registry,scope.nodeId!))
        throw new SafeError('SCOPE','Run Upstream to obtain a new human decision for this node',422);
      const a=sourceRun?.attempts.find(a=>a.nodeId===scope.nodeId);
      const target=nodes.get(scope.nodeId!);
      if (!a || a.status!=='succeeded' || (a.component
        ? a.component.type!==target?.type || a.component.version!==target?.version
        : !a.request)) throw new SafeError('INPUT','Select a compatible successful node snapshot',422);
      replay=structuredClone(a.inputs);
    }
    if (scope.mode==='node') for (const e of incoming(scope.nodeId!)) {
      if (reused.has(e.source)) continue;
      if(sourceRun && hasHumanBoundary((this.repo.snapshot(sourceRun.id) as Snapshot).workflow.definition,this.registry,e.source))
        throw new SafeError('INPUT','Run Upstream to obtain a new human decision',422);
      const a=sourceRun?.attempts.find(a=>a.nodeId===e.source);
      if (!a || a.status!=='succeeded' || a.fingerprint!==fingerprint(nodes.get(e.source)!))
        throw new SafeError('INPUT','Missing or stale upstream input for '+e.targetPort+'. Run Upstream or pin an output.',422);
      reused.set(e.source,a);
    }
    let calls=0, derived=false;
    const sources:RunPlan['sources']=[];
    const ancestors=new Set<string>();
    for (const n of order) {
      const def=this.registry.get(n.type,n.version)!;
      if (reused.has(n.id)) continue;
      resolveKnowledge(n);
      const ports=manifestForNode(def.manifest,n).inputs;
      const edges=incoming(n.id);
      if (replay && n.id===scope.nodeId) {
        for (const [port,values] of Object.entries(replay)) {
          const p=ports.find(p=>p.id===port);
          if (!p || (!p.multiple && values.length>1) || values.some(v=>v.type!==p.type))
            throw new SafeError('INPUT','Recorded inputs are incompatible',422);
        }
      }
      for (const p of ports) if (p.required && !(replay ? replay[p.id]?.length : edges.some(e=>e.targetPort===p.id)))
        throw new SafeError('INPUT','Missing input: '+n.label+' / '+p.id,422);
      const isDerived=edges.some(e=>ancestors.has(e.source));
      if (def.manifest.capabilities.includes('llm')) {
        const loop=graph.loops?.find(l=>l.members.includes(n.id));
        calls+=plannedCalls(policy,loop); if(isDerived) derived=true; ancestors.add(n.id); }
      else if(isDerived) ancestors.add(n.id);
      fingerprints[n.id]=replay ? digest({node:n,replay}) : fingerprint(n);
      for (const f of def.manifest.fields) {
        if (f.overriddenBy && (replay ? !!replay[f.overriddenBy]?.length : edges.some(e=>e.targetPort===f.overriddenBy))) continue;
        if (f.kind==='provider') {
          const alias=String(n.config[f.key] ?? '');
          if (alias && !graph.bindings.some(b=>b.kind==='provider' && b.alias===alias)) throw new SafeError('BINDING','Declare a provider binding for '+n.label,422);
          const p=bound(alias,true);profiles.set(p.id,p);bindings[alias]=p;
        }
        if (f.kind==='text') sources.push({nodeId:n.id+'/'+f.label,text:String(n.config[f.key] ?? '')});
      }
    }
    // Explicit model references in recorded inputs are local aliases, never credentials.
    for (const n of order) {
      if (reused.has(n.id)) continue;
      const def=this.registry.get(n.type,n.version)!;
      for (const f of def.manifest.fields.filter(f=>f.kind==='provider' && f.overriddenBy)) {
        const values=replay ? replay[f.overriddenBy!] : undefined;
        const edge=replay ? undefined : incoming(n.id).find(e=>e.targetPort===f.overriddenBy);
        const value=values?.[0] ?? (edge ? reused.get(edge.source)?.outputs?.[edge.sourcePort] : undefined);
        if (value) {
          if (value.type!=='model-ref' || typeof value.value!=='string') throw new SafeError('PROVIDER','Invalid model reference',422);
          const p=bound(value.value);bindings[value.value]=p;profiles.set(p.id,p);
        }
      }
    }
    if (calls>20 && !graph.loops?.length) throw new SafeError('LIMIT','Maximum 20 model calls per run',422);
    calls=Math.min(calls,(graph.budget ?? effectiveBudget(settings)).maxModelCalls);
    const privateNodes=new Set<string>();
    for (const [id,a] of reused) if(Object.values(a.outputs ?? {}).some(privateValue)) privateNodes.add(id);
    const privateLabels=new Map<string,Set<string>>();
    const transferLabels=new Set<string>();
    const labelsForValues=(values:ArtifactValue[])=>values.filter(privateValue).flatMap(v=>
      v.type==='context' && typeof v.value!=='string' ? contextSchema.parse(v.value).filter(d=>d.sensitivity==='private').map(d=>d.label) :
        [v.source?.nodeId ?? 'Private input']);
    for(const [id,a] of reused) privateLabels.set(id,new Set(labelsForValues(Object.values(a.outputs ?? {}))));
    let requiresPrivateTransfer=false;
    for (const n of order) {
      if(reused.has(n.id)) continue;
      const privateInput=replay && n.id===scope.nodeId ? Object.values(replay).flat().some(privateValue)
        : incoming(n.id).some(e=>privateNodes.has(e.source));
      const docs=n.config.documents;
      const privateConfig=resolvedKnowledge[n.id]?.reference.sensitivity==='private' || n.config.sensitivity==='private' ||
        (Array.isArray(docs) && docs.some(d=>d && typeof d==='object' && d.sensitivity==='private'));
      if(privateInput || privateConfig) privateNodes.add(n.id);
      const labels=new Set<string>(replay && n.id===scope.nodeId
        ? labelsForValues(Object.values(replay).flat())
        : incoming(n.id).flatMap(e=>[...(privateLabels.get(e.source) ?? [])]));
      if(privateConfig) {
        const ref=resolvedKnowledge[n.id]?.reference;
        if(ref) labels.add(ref.label+' · r'+ref.revision);
        else if(Array.isArray(docs)) for(const d of docs) {
          if(d && typeof d==='object' && d.sensitivity==='private') labels.add(String(d.label ?? n.label));
        }
        else labels.add(n.label);
      }
      privateLabels.set(n.id,labels);
      if(privateInput && this.registry.get(n.type,n.version)!.manifest.capabilities.includes('llm') &&
        [...profiles.values()].some(p=>remoteEndpoint(p.endpoint))) {
        requiresPrivateTransfer=true;
        for(const label of labels) transferLabels.add(label);
      }
    }
    const destinations=[...profiles.values()].sort((a,b)=>a.id.localeCompare(b.id));
    const reuseIdentity=[...reused].map(([id,a])=>[id,a.outputs]);
    const knowledge=Object.values(resolvedKnowledge).map(r=>r.reference);
    const webOperations=order.filter(n=>!reused.has(n.id) && !staticallyInactive.has(n.id)).flatMap(n=>{
      const caps=this.registry.get(n.type,n.version)!.manifest.capabilities;
      const provider=n.config.provider==='brave' || n.config.provider==='searxng' ? n.config.provider : undefined;
      const destination=this.research?.describe?.(provider);
      return caps.includes('web-search') ? [n.label+' · '+(destination ? destination.provider+' ('+(destination.endpoint || 'not configured')+')' : 'Brave Search (https://api.search.brave.com)')] :
        caps.includes('web-read') ? [n.label+' · up to '+String(n.config.maxPages)+' public HTTPS pages'] : [];
    });
    const hash=digest({webOperations,workflow,scope,destinations,bindings,calls,sources,derived,requiresPrivateTransfer,reuseIdentity,replay,fingerprints,resolvedKnowledge,budget:graph.budget ?? effectiveBudget(settings),sampling:defaultSampling(settings)});
    const plan:RunPlan={hash,calls,destinations,sources,derived,...(webOperations.length?{webOperations}:{}),...(knowledge.length?{knowledge}:{}),...(requiresPrivateTransfer?{requiresPrivateTransfer:true,privateSources:[...transferLabels]}:{})};
    return {plan,order,bindings,reused,replay,fingerprints,settings,workflow,staticallyInactive,policy};
  }
  plan(workflow:WorkflowRecord,scope?:RunScope):RunPlan { return this.prepare(workflow,scope).plan; }
  async checkSearchReadiness(workflow:WorkflowRecord,auth:Authorization) {
    if(!this.research?.checkReady || !('mode' in auth) || !auth.webApproved) return;
    const prepared=this.prepare(workflow,auth.scope);
    if(auth.planHash!==prepared.plan.hash || auth.maxCalls!==prepared.plan.calls) return;
    const providers=new Set<import('@circuits/contracts').SearchProvider>();
    for(const n of prepared.order) {
      if(prepared.reused.has(n.id) || !this.registry.get(n.type,n.version)?.manifest.capabilities.includes('web-search')) continue;
      const provider=n.config.provider==='brave' || n.config.provider==='searxng' ? n.config.provider : this.research.describe?.().provider;
      if(provider && this.research.configured?.(provider)) providers.add(provider);
    }
    for(const provider of providers) await this.research.checkReady(provider,AbortSignal.timeout(15000));
  }
  start(workflow: WorkflowRecord, auth: Authorization): Run {
    const scope='mode' in auth ? auth.scope : undefined;
    const admission=this.conversation?.policy(workflow,scope ?? {mode:'workflow'}) ?? issueRunPolicy(workflow.definition,{kind:'exclusive'});
    if(!admits(admission,[...this.active.values()].map(a=>a.policy)))
      throw new SafeError('BUSY', 'An execution is already active for this conversation or workspace', 409);
    const prepared=this.prepare(workflow,scope);
    const {conversationId}=prepared.policy.association;
    const {plan,order,bindings}=prepared;
    if ('sensitivity' in auth && auth.sensitivity === 'local' && plan.destinations.some(p => !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(p.endpoint))) throw new SafeError('CONSENT','Local-only input cannot be sent to a remote provider',403);
    if(order.some(n=>!prepared.staticallyInactive.has(n.id) && this.registry.get(n.type,n.version)?.manifest.capabilities.includes('web-search') &&
      this.research?.configured?.(n.config.provider==='brave' || n.config.provider==='searxng' ? n.config.provider : undefined)===false))
      throw new SafeError('WEB_SETUP','Configure and test the selected search provider in Models & Providers before running research.',422);
    if(plan.webOperations?.length && (!('mode' in auth) || !auth.webApproved)) throw new SafeError('CONSENT','Authorize web access for this plan first',403);
    if(plan.requiresPrivateTransfer && !auth.privateTransferApproved)
      throw new SafeError('CONSENT','Authorize private data transfer to the configured external destination first',403);
    if (auth.planHash !== plan.hash || auth.maxCalls !== plan.calls) throw new SafeError('STALE', 'Plan changed. Review it again.', 409);
    if ('mode' in auth && order.some(n => {
      const m=this.registry.get(n.type,n.version)!.manifest;
      if(m.behavior==='network') return m.capabilities.length!==1 || !['web-search','web-read'].includes(m.capabilities[0] ?? '') || !['core.web-search','core.inspect-sources'].includes(m.typeId);
      return m.behavior==='human' ? !this.registry.get(n.type,n.version)?.resume || m.capabilities.length!==0 : m.behavior==='sink' ? (!m.profileWrite && m.renderer!=='markdown') || m.capabilities.length!==0
        : m.behavior==='pure' ? m.capabilities.length!==0
        : m.behavior!=='inference' || m.capabilities.length!==1 || m.capabilities[0]!=='llm';
    })) throw new SafeError('CONSENT','This component requires separate authorization',403);
    const run: Run = { id: randomUUID(), workflowId: workflow.id, ...(conversationId?{conversationId}:{}), revision: workflow.revision, status: 'queued',
      attempts: order.map(n => {
        const loop=workflow.definition.loops?.find(l=>l.members.includes(n.id));
        return {id:randomUUID(),nodeId:n.id,label:n.label,component:{type:n.type,version:n.version},
          ...(loop?{loopId:loop.id,iteration:1}:{}),status:'queued',inputs:{}};
      }), calls:0,activeMs:0,startedAt:now() };
    if(workflow.definition.groups) run.groups=structuredClone(workflow.definition.groups);
    if (scope) run.scope=scope;
    const knowledge:Record<string,ResolvedKnowledge>={};
    for(const n of order) {
      const kind=this.registry.get(n.type,n.version)?.manifest.resourceSource;
      if(kind && !prepared.reused.has(n.id)) {
        if(!this.knowledge) throw new SafeError('RESOURCE_MISSING','Knowledge storage unavailable',422);
        knowledge[n.id]=this.knowledge.resolve(kind,n.config);
      }
    }
    const snapshot: Snapshot = { settings:prepared.settings, knowledge, workflow:structuredClone(prepared.workflow), providers: plan.destinations, bindings, plan, authorization:auth };
    this.repo.transaction(() => {
      this.repo.insert(run,snapshot);
      this.repo.event(run.id,'run.queued',undefined,{});
    });
    for(const id of this.reasoningLive.keys()) {
      if(this.active.has(id) || !conversationId) continue;
      try {
        if(this.repo.get(id).conversationId===conversationId) this.reasoningLive.delete(id);
      } catch(error) {
        if(error instanceof SafeError && error.code==='NOT_FOUND') this.reasoningLive.delete(id);
        else throw error;
      }
    }
    // Transient presentation data is bounded and never written to run history.
    for(const id of this.reasoningLive.keys()) {
      if(this.reasoningLive.size<32) break;
      if(!this.active.has(id)) this.reasoningLive.delete(id);
    }
    const controller = new AbortController();
    this.launch(run,snapshot,controller,prepared);
    return structuredClone(run);
  }
  private launch(run:Run,snap:Snapshot,controller:AbortController,prepared:ReturnType<Engine['prepare']>,index=0) {
    const owner={id:run.id,controller,policy:prepared.policy,waiting:undefined as string|undefined};
    this.active.set(run.id,owner);
    setImmediate(() => {
      void this.execute(run,snap,controller,prepared,index).finally(() => {
        if (this.active.get(run.id)===owner && !owner.waiting) this.active.delete(run.id);

      });
    });
  }
  cancel(id:string) {
    const active=this.active.get(id);
    if (active) {
      if (active.waiting) {
        const run=this.repo.get(id);
        const row=this.repo.interaction(active.waiting);
        const i=row.interaction;
        i.action={action:'cancel'}; i.actedAt=now();
        const a=run.attempts.find(a=>i.attemptId ? a.id===i.attemptId : a.nodeId===i.nodeId)!;
        a.interaction=i; a.status='cancelled'; a.endedAt=now();
        run.status='cancelled'; run.endedAt=now(); run.error='Cancelled by operator';
        for(const pending of run.attempts) if(pending.status==='queued') pending.status='skipped';
        this.repo.transaction(()=>{
          this.repo.resolve(i,'cancelled'); this.repo.save(run);
          this.repo.event(id,'human.cancelled',i.nodeId,{interactionId:i.id});
          this.repo.event(id,'run.terminal',undefined,{status:run.status,error:run.error});
        });
        this.active.delete(id);
      } else active.controller.abort();
    }
    return this.get(id);
  }
  async act(workflowId:string,runId:string,interactionId:string,raw:unknown):Promise<Run> {
    const action=humanActionSchema.parse(raw);
    const row=this.repo.interaction(interactionId);
    const i=row.interaction;
    const run=this.repo.get(runId);
    if(i.workflowId!==workflowId || i.runId!==runId) throw new SafeError('INTERACTION','Interaction belongs to another workflow or run',409);
    if(row.state!=='pending' || run.status!=='waiting_for_human' || this.active.get(runId)?.waiting!==i.id)
      throw new SafeError('STALE','Interaction is no longer pending',409);
    const mode=i.request.mode;
    if(action.action==='refresh-profile') {
      if(!i.request.profileReview || !this.knowledge) throw new SafeError('ACTION','Profile review is unavailable',422);
      let edited;
      try {edited=approvedProfileProposal(i.request.profileReview,{action:'review-profile',changes:action.changes});}
      catch {throw new SafeError('ACTION','Invalid profile selection',422);}
      const proposal=this.knowledge.rebase(edited);
      const next:Interaction={...i,id:randomUUID(),at:now(),request:{...i.request,
        value:{type:'core.structured-json@1.0.0',value:proposal},profileReview:proposal}};
      const attempt=run.attempts.find(a=>a.id===i.attemptId)!;
      attempt.interaction=next;
      this.repo.transaction(()=>{
        this.repo.resolve(i,'superseded');this.repo.suspend(next,row.continuation);this.repo.save(run);
        this.repo.event(runId,'human.refreshed',i.nodeId,{previousId:i.id,interactionId:next.id});
      });
      this.active.get(runId)!.waiting=next.id;
      return run;
    }
    if(i.request.profileReview) {
      if(action.action!=='cancel' && action.action!=='reject') {
        if(action.action!=='review-profile') throw new SafeError('ACTION','Explicit profile review required',422);
        try {approvedProfileProposal(i.request.profileReview,action);} catch {throw new SafeError('ACTION','Invalid profile selection',422);}
        if(!this.knowledge || this.knowledge.rebase(i.request.profileReview).expectedRevision!==i.request.profileReview.expectedRevision)
          throw new SafeError('STALE','Profile changed. Refresh the review against the current profile.',409);
      }
    } else if(action.action==='review-profile') throw new SafeError('ACTION','Profile review is not available',422);
    else if (i.request.specification ? (action.action!=='cancel'  && (action.action!=='choose' || !validateChoice(i.request.specification,action))) : !(action.action==='cancel' || (mode==='response' ? action.action==='submit' :
      action.action==='approve' || action.action==='reject' || (mode==='review' && action.action==='edit'))))
      throw new SafeError('ACTION','Action is not valid for this interaction',422);
    if(action.action==='cancel' || action.action==='reject') {
      i.action=action; i.actedAt=now();
      const a=run.attempts.find(a=>i.attemptId ? a.id===i.attemptId : a.nodeId===i.nodeId)!;
      a.interaction=i; a.status='cancelled'; a.endedAt=now();
      run.status='cancelled'; run.endedAt=now(); run.error=action.action==='reject'?'Rejected by operator':'Cancelled by operator';
      for(const pending of run.attempts) if(pending.status==='queued') pending.status='skipped';
      this.repo.transaction(()=>{
        this.repo.resolve(i,action.action==='reject'?'rejected':'cancelled'); this.repo.save(run);
        this.repo.event(runId,action.action==='reject'?'human.rejected':'human.cancelled',i.nodeId,{interactionId:i.id});
        this.repo.event(runId,'run.terminal',undefined,{status:run.status,error:run.error});
      });
      this.active.delete(runId); return run;
    }
    // Reserve the transition before awaiting a component implementation.
    const active=this.active.get(runId)!;
    active.waiting=undefined;
    try {
      const snap=this.repo.snapshot(runId) as Snapshot;
      const continuation=row.continuation as Continuation;
      const n=continuation.order[continuation.index]!;
      const def=this.registry.get(n.type,n.version);
      if(!def?.resume || def.manifest.behavior!=='human') throw new SafeError('COMPONENT','Interaction component is unavailable',409);
      const attempt=run.attempts.find(a=>i.attemptId ? a.id===i.attemptId : a.nodeId===i.nodeId)!;
      const result=await def.resume({nodeId:n.id,interactionId:i.id,iteration:i.iteration,config:n.config,inputs:attempt.inputs,signal:active.controller.signal,services:{}},i.request,action);
      if(active.controller.signal.aborted) throw new SafeError('CANCELLED','Cancelled',409);
      const committed=await this.commitValues(run,n,attempt,def.manifest.outputs,result);
      if(active.controller.signal.aborted) throw new SafeError('CANCELLED','Cancelled',409);
      i.action=action; i.actedAt=now(); attempt.interaction=i;
      this.repo.transaction(()=>{
        this.repo.resolve(i,'accepted');
        this.repo.event(runId,'human.response',i.nodeId,{interactionId:i.id});
        this.repo.event(runId,action.action==='edit'?'human.edited':action.action==='approve'?'human.approved':'human.submitted',i.nodeId,{interactionId:i.id});
        this.persistCommit(run,attempt,committed);
        run.status='running'; this.repo.save(run);
        this.repo.event(runId,'run.resumed',i.nodeId,{interactionId:i.id});
      });
      const prepared={...continuation,policy:active.policy,staticallyInactive:new Set<string>(),reused:new Map(continuation.reused),replay:continuation.replay,plan:snap.plan,bindings:snap.bindings,settings:snap.settings ?? {},workflow:snap.workflow};
      this.launch(run,snap,active.controller,prepared,continuation.index+1);
      return run;
    } catch(e) {
      if(this.active.get(runId)===active) {
        active.waiting=i.id;
        if(active.controller.signal.aborted) this.cancel(runId);
      }
      throw e;
    }
  }
  private async commitValues(run:Run,n:CircuitNode,attempt:Attempt,ports:import('@circuits/contracts').Port[],result:Record<string,ArtifactValue>) {
    if(Object.keys(result).some(id=>!ports.some(p=>p.id===id))) throw new SafeError('OUTPUT','Invalid component output');
    const committed:Record<string,ArtifactValue>={};
    for(const p of ports) {
      const value=result[p.id];
      if(!value && p.required===false) continue;
      if(!value || value.type!==p.type || !this.registry.types.validate(p.type,value.value)) throw new SafeError('OUTPUT','Invalid component output type');
      if(Buffer.byteLength(JSON.stringify(value.value) ?? '')>262144) throw new SafeError('LIMIT','Component output exceeds 256 KiB');
      if(p.type==='context') for(const doc of contextSchema.parse(value.value)) {
        if((await makeContextDocument({sourceId:doc.sourceId,label:doc.label,text:doc.text,sensitivity:doc.sensitivity})).contentHash!==doc.contentHash)
          throw new SafeError('OUTPUT','Invalid context content hash');
      }
      const inputs=Object.values(attempt.inputs).flat();
      const isPrivate=value.metadata?.sensitivity==='private' || inputs.some(privateValue) || (p.type==='context' && contextSchema.parse(value.value).some(d=>d.sensitivity==='private'));
      committed[p.id]={type:p.type,value:structuredClone(value.value),id:randomUUID(),
        source:{nodeId:n.id,port:p.id,runId:run.id,attemptId:attempt.id,
          ...(attempt.loopId?{loopId:attempt.loopId,iteration:attempt.iteration}:{})},
        metadata:{sensitivity:isPrivate?'private':'normal',derivedFrom:inputs.flatMap(v=>v.id?[v.id]:[]),
          ...(value.metadata?.projection && Number.isSafeInteger(value.metadata.projection.visible) &&
            value.metadata.projection.visible>0 && value.metadata.projection.visible<=100 ? {projection:{visible:value.metadata.projection.visible}} : {})}};
    }
    return committed;
  }
  private persistCommit(run:Run,attempt:Attempt,committed:Record<string,ArtifactValue>) {
    for(const [port,value] of Object.entries(committed)) this.repo.artifact(run.id,attempt.nodeId,port,value);
    attempt.outputs=committed; attempt.status='succeeded'; attempt.endedAt=now(); delete attempt.partial;
    this.repo.save(run); this.repo.event(run.id,'artifact.committed',attempt.nodeId,{outputs:committed,attemptId:attempt.id,iteration:attempt.iteration,loopId:attempt.loopId});
    this.repo.event(run.id,'node.terminal',attempt.nodeId,{status:'succeeded',attemptId:attempt.id,iteration:attempt.iteration,loopId:attempt.loopId});
  }
  private async execute(run: Run, snap: Snapshot, controller: AbortController, prepared:ReturnType<Engine['prepare']>,startIndex=0) {
    const signal = controller.signal;
    const graph = snap.workflow.definition;
    const {order,reused,replay,fingerprints}=prepared;
    const outputs = new Map<string,Record<string,ArtifactValue>>();
    for (const [id,a] of reused) if(a.outputs) {
      const resolved:Record<string,ArtifactValue>={};
      for (const [port,value] of Object.entries(a.outputs)) resolved[port]=await resolveArtifact(value);
      outputs.set(id,resolved);
    }
    if(startIndex) for(const a of run.attempts) {
      if(a.outputs && (a.status==='succeeded' || a.status==='skipped')) outputs.set(a.nodeId,a.outputs);
      else if(a.loopId) outputs.delete(a.nodeId);
    }
    const began=Date.now();
    const budget=graph.budget ?? (snap.settings ? effectiveBudget(snap.settings) : DEFAULT_BUDGET);
    const remaining=budget.activeSeconds*1000-(run.activeMs ?? 0);
    const timeout=setTimeout(()=>controller.abort(new SafeError('LIMIT','Active execution duration exhausted')),Math.max(0,remaining));
    let accounted=false;
    const account=()=>{
      if(!accounted) {run.activeMs=(run.activeMs ?? 0)+Date.now()-began;accounted=true;}
    };
    const check=()=>{
      if(!signal.aborted && Date.now()-began>=remaining) controller.abort(new SafeError('LIMIT','Active execution duration exhausted'));
      if(signal.aborted) throw signal.reason instanceof SafeError ? signal.reason : new SafeError('CANCELLED','Cancelled');
    };
    let current: Attempt | undefined;
    let suspended=false;
    try {
      if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
      run.status = 'running'; this.repo.save(run);
      if(!startIndex) this.repo.event(run.id,'run.started',undefined,{});
      for (let index=startIndex;index<=order.length;index++) {
        check();
        const previousNode=order[index-1];
        const ending=previousNode && graph.loops?.find(l=>l.members.includes(previousNode.id) && !l.members.includes(order[index]?.id ?? ''));
        if(ending) {
          const progress=run.loops?.[ending.id];
          if(!progress || progress.reason) throw new SafeError('LOOP','Invalid loop continuation');
          const done=outputs.get(ending.condition.nodeId)?.[ending.condition.port];
          const state=outputs.get(ending.stateSource.nodeId)?.[ending.stateSource.port];
          if(done?.type!=='core.boolean@1.0.0' || typeof done.value!=='boolean' || state?.type!=='core.structured-json@1.0.0')
            throw new SafeError('LOOP','Loop condition or state is inactive or invalid');
          const limit=effectiveLoopLimit(prepared.policy,ending.id,ending.maxIterations);
          if(done.value || progress.iteration>=limit.iterations || ending.stopOnModelBudget && run.calls>=budget.maxModelCalls) {
            progress.reason=done.value?'condition':progress.iteration>=limit.iterations?limit.reason:'model_budget';
            progress.previous=state;
            this.repo.event(run.id,'loop.terminal',undefined,{loopId:ending.id,iteration:progress.iteration,reason:progress.reason});
            this.repo.save(run);
          } else {
            // Yield at the boundary so Stop and budget timers can run before
            // another iteration, including bodies made entirely of pure nodes.
            await new Promise<void>(resolve=>setImmediate(resolve));
            check();
            progress.previous=state;progress.iteration++;
            for(const id of ending.members) {
              outputs.delete(id);
              const node=order.find(n=>n.id===id)!;
              run.attempts.push({id:randomUUID(),nodeId:id,label:node.label,component:{type:node.type,version:node.version},
                loopId:ending.id,iteration:progress.iteration,status:'queued',inputs:{}});
            }
            this.repo.event(run.id,'loop.iteration',undefined,{loopId:ending.id,iteration:progress.iteration,maxIterations:ending.maxIterations,members:ending.members});
            this.repo.save(run);
            index=order.findIndex(n=>ending.members.includes(n.id));
          }
        }
        if(index===order.length) break;
        const n=order[index]!;
        const loop=graph.loops?.find(l=>l.members.includes(n.id));
        if(loop && !run.loops?.[loop.id]) {
          run.loops ??= {};
          run.loops[loop.id]={iteration:1,maxIterations:loop.maxIterations};
          this.repo.event(run.id,'loop.iteration',undefined,{loopId:loop.id,iteration:1,maxIterations:loop.maxIterations,members:loop.members});
          this.repo.save(run);
        }
        const def = this.registry.get(n.type,n.version)!;
        const attempt = run.attempts.filter(a => a.nodeId === n.id).at(-1)!;
        const reuse=reused.get(n.id);
        if (reuse) {
          attempt.status='skipped'; attempt.pinnedFrom={runId:Object.values(reuse.outputs ?? {})[0]?.source?.runId ?? '',artifactId:Object.values(reuse.outputs ?? {})[0]?.id ?? ''};
          attempt.fingerprint=reuse.fingerprint; attempt.outputs=outputs.get(n.id);
          this.repo.save(run);this.repo.event(run.id,'node.reused',n.id,{provenance:attempt.pinnedFrom});continue;
        }
        attempt.fingerprint=fingerprints[n.id];
        attempt.component={type:n.type,version:n.version};
        const incomingEdges=graph.edges.filter(e=>e.enabled && e.target===n.id);
        const missing=incomingEdges.filter(e=>!outputs.get(e.source)?.[e.sourcePort]);
        const isReplay=!!replay && run.scope?.nodeId===n.id;
        const inactive=!isReplay && (def.manifest.inputPolicy==='one-active'
          ? missing.length===incomingEdges.length : missing.length>0);
        if(inactive) {
          attempt.status='inactive'; attempt.endedAt=now();
          this.repo.save(run); this.repo.event(run.id,'node.terminal',n.id,{status:'inactive'});
          continue;
        }
        current = attempt; attempt.status = 'running'; attempt.startedAt = now();
        this.repo.event(run.id,'node.started',n.id,{attemptId:attempt.id,loopId:attempt.loopId,iteration:attempt.iteration});
        if (replay && run.scope?.nodeId===n.id) {
          for (const [port,values] of Object.entries(replay)) attempt.inputs[port]=await Promise.all(values.map(resolveArtifact));
        }
        else if(loop?.stateNode===n.id && (run.loops?.[loop.id]?.iteration ?? 1)>1) {
          attempt.inputs.initial=[run.loops![loop.id]!.previous!];
        }
        else for (const e of graph.edges.filter(e => e.enabled && e.target === n.id).sort((a,b) => a.order-b.order || a.id.localeCompare(b.id))) {
          const value = outputs.get(e.source)?.[e.sourcePort];
          if (!value && def.manifest.inputPolicy==='one-active') continue;
          if (!value) throw new SafeError('INPUT','Missing committed input');
          const port=manifestForNode(def.manifest,n).inputs.find(p=>p.id===e.targetPort);
          if (!port || !this.registry.types.compatible(value.type,port.type) || !this.registry.types.validate(port.type,value.value))
            throw new SafeError('INPUT','Invalid committed input');
          (attempt.inputs[e.targetPort] ??= []).push(value);
        }
        this.repo.save(run); this.repo.event(run.id,'inputs.resolved',n.id,{ inputs: attempt.inputs });
        let inferenceCount = 0;
        const services = def.manifest.capabilities.includes('llm') ? { infer: async (req: import('@circuits/component-sdk').InferenceRequest) => {
          check();
          if (++inferenceCount > 1 || run.calls >= snap.plan.calls) throw new SafeError('LIMIT','Model call limit exceeded');
          const recordedProfile = snap.bindings[req.profileAlias];
          if (!recordedProfile) throw new SafeError('PROVIDER','Provider not approved');
          const profile={...recordedProfile,runtimeLimits:recordedProfile.runtimeLimits ?? runtimeLimitsSchema.parse({})};
          if(remoteEndpoint(profile.endpoint) && Object.values(attempt.inputs).flat().some(privateValue) && !snap.authorization.privateTransferApproved)
            throw new SafeError('CONSENT','Private data transfer requires separate authorization',403);
          try {
            attempt.generation=resolveGeneration({dialect:profile.dialect ?? 'generic',reasoningModel:profile.reasoningModel,
              legacyMax:profile.runtimeLimits.maxOutputTokens,defaults:defaultSampling(snap.settings ?? {}),profile:profile.generationDefaults,
              local:req.localGeneration,connected:req.connectedGeneration});
          } catch(e) {throw new SafeError('GENERATION',e instanceof Error?e.message:'Invalid generation settings',422);}
          attempt.provider=profile;
          this.repo.save(run);
          let callStart:number|undefined;
          let buffered = '', last = Date.now(), eventCount = 0;
          let timer: ReturnType<typeof setTimeout> | undefined;
          const flush = () => {
            if (timer) { clearTimeout(timer); timer=undefined; }
            if (!buffered) return;
            attempt.partial = (attempt.partial ?? '') + buffered;
            this.repo.event(run.id,'response.delta',n.id,{ text: buffered });
            buffered = ''; last = Date.now(); eventCount++; this.repo.save(run);
          };
          try {
            const response=await this.providers.infer(profile,req.system,req.input,signal,
              s => {
                if (signal.aborted || attempt.status!=='running' || run.status!=='running') return;
                if(profile.stream && attempt.metrics && callStart!==undefined && attempt.metrics.firstTokenMs===undefined)
                  attempt.metrics.firstTokenMs=Math.max(0,performance.now()-callStart);
                if (!attempt.firstContentAt) { attempt.firstContentAt=now(); this.repo.event(run.id,'response.first-content',n.id,{}); }
                buffered += s;
                if (eventCount < 4000) {
                  if (Date.now()-last > 40 || buffered.length > 4096) flush();
                  else if (!timer) timer=setTimeout(flush,40);
                }
              },
              (u,final) => { if (signal.aborted || attempt.status!=='running' || run.status!=='running') return; attempt.usage = u;
                if(attempt.metrics) {
                  if(attempt.metrics.usageComplete && !final) return;
                  // A final snapshot must not inherit fields from an earlier partial one.
                  attempt.metrics.usage=final && !attempt.metrics.usageComplete
                    ? normalizeUsage(u) : {...attempt.metrics.usage,...normalizeUsage(u)};
                  attempt.metrics.usageSource='provider';
                  if(final) attempt.metrics.usageComplete=true;
                }
                this.repo.event(run.id,'usage.reported',n.id,{ usage:u }); },
              (payload,runtime) => {
                if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
                callStart=performance.now();
                attempt.metrics={providerId:profile.id,providerName:profile.alias,requestedModel:profile.model,
                  status:'running',startedAt:now(),timingSource:'client',...(profile.price?{price:{...profile.price}}:{})};
                const sources:Record<string,{nodeId?:string;port:string;private?:boolean}[]>={};
                for(const [port,values] of Object.entries(attempt.inputs)) {
                  sources[port]=values.flatMap(v=>{
                    const source={nodeId:v.source?.nodeId,port,private:v.metadata?.sensitivity==='private'};
                    if(port==='context' && Array.isArray(v.value)) return v.value.map(()=>source);
                    return [source];
                  });
                }
                attempt.contextUsage=measureContextUsage(payload,{context:req.context,memory:req.memory,
                  windowTokens:profile.runtimeLimits.contextWindowTokens,sources,
                  projection:attempt.inputs.input?.[0]?.metadata?.projection ? {
                    visible:attempt.inputs.input[0].metadata.projection.visible,
                    sent:1+(attempt.inputs.memory?.[0]?.source?.attemptId &&
                      attempt.inputs.memory[0].source.attemptId===attempt.inputs.input[0].source?.attemptId ? (req.memory?.length ?? 0) : 0)
                  } : undefined});
                run.calls++; attempt.request = payload; attempt.provider=profile; attempt.requestRuntime=runtime; this.repo.save(run);
                this.repo.event(run.id,'request.sent',n.id,{ payload, runtimeLimits:profile.runtimeLimits,requestRuntime:runtime });
              }, {context:req.context,memory:req.memory,generation:attempt.generation,structured:req.structured,
                tools:supportsModelTools(profile.dialect) ? req.tools : undefined,
                onModel:model=>{if(!signal.aborted && attempt.status==='running' && attempt.metrics) attempt.metrics.reportedModel=model;},
                onReasoning:text=>{
                  if(signal.aborted || attempt.status!=='running' || run.status!=='running' || !attempt.id) return;
                  const live=this.reasoningLive.get(run.id) ?? {};
                  const previous=live[attempt.id]?.text ?? '';
                  live[attempt.id]={runId:run.id,attemptId:attempt.id,nodeId:n.id,text:(previous+text).slice(0,65536)};
                  this.reasoningLive.set(run.id,live);
                }});
            if(attempt.metrics) attempt.metrics.status='succeeded';
            if(req.tools?.length && supportsModelTools(profile.dialect)) {
              try {
                const reply=JSON.parse(response) as {kind:string;name?:string;arguments?:string};
                if(reply.kind==='tool') this.repo.event(run.id,'model.tool-selected',n.id,{name:reply.name,
                  ...(Object.values(attempt.inputs).flat().some(privateValue)?{}:{arguments:reply.arguments})});
              } catch {/* The component validates the reply. */}
            }
            if(req.structured) { attempt.rawResponse=response; this.repo.save(run); }
            return req.tools?.length && !supportsModelTools(profile.dialect) ? JSON.stringify({kind:'text',text:response}) : response;
          } catch(e) {
            if(attempt.metrics) attempt.metrics.status=e instanceof SafeError && e.code==='CANCELLED' ? 'cancelled' : 'failed';
            throw e;
          } finally {
            if(attempt.metrics && callStart!==undefined) {
              const m=attempt.metrics;
              m.elapsedMs=Math.max(0,performance.now()-callStart);
              // Client-observed throughput includes transport and buffering delays.
              const generationMs=m.firstTokenMs===undefined ? m.elapsedMs : m.elapsedMs-m.firstTokenMs;
              if(m.usage?.output!==undefined && generationMs>0) m.tokensPerSecond=m.usage.output*1000/generationMs;
              m.cost=measuredCost(m.usage,m.price);
              this.repo.event(run.id,'inference.measured',n.id,{metrics:m});
              this.repo.save(run);
            }
            flush();
          }
        }} : def.manifest.profileWrite ? {applyProfileChanges:(proposal:import('@circuits/contracts').ProfileProposal)=>{
          const input=attempt.inputs.approved?.[0],source=input?.source;
          if(!input?.id || !source || source.runId!==run.id || !source.attemptId || !this.knowledge)
            throw new SafeError('APPROVAL','A current profile review is required',403);
          const origin=run.attempts.find(a=>a.id===source.attemptId && a.nodeId===source.nodeId);
          const node=order.find(n=>n.id===source.nodeId);
          const approval=origin?.interaction;
          if(!node || !this.registry.get(node.type,node.version)?.manifest.profileApproval || !approval ||
            origin?.outputs?.[source.port]?.id!==input.id || approval.runId!==run.id ||
            approval.action?.action!=='review-profile' || !approval.request.profileReview)
            throw new SafeError('APPROVAL','A current profile review is required',403);
          const stored=this.repo.interaction(approval.id);
          const action=profileReviewActionSchema.parse(stored.interaction.action);
          const expected=approvedProfileProposal(stored.interaction.request.profileReview!,action);
          if(stored.state!=='accepted' || stored.interaction.runId!==run.id ||
            JSON.stringify(expected)!==JSON.stringify(profileProposalSchema.parse(proposal)))
            throw new SafeError('APPROVAL','Approved changes do not match',403);
          const result=this.knowledge.apply(expected,{interactionId:approval.id,runId:run.id});
          this.repo.event(run.id,'profile.applied',n.id,{interactionId:approval.id,result});
          return result;
        }} : (def.manifest.resourceSource ? {knowledge:snap.knowledge?.[n.id]?.context} : {});
        const webServices = def.manifest.behavior==='network' && this.research ? {
          ...(def.manifest.capabilities.includes('web-search') ? {webSearch:async (config:import('@circuits/contracts').SearchConfig, s:AbortSignal)=>{
            if(Object.values(attempt.inputs).flat().some(privateValue)) throw new SafeError('CONSENT','Private inputs cannot be sent to web search',403);
            const counts=run.webCalls ??= {search:0,read:0};
            if(++counts.search>5) throw new SafeError('LIMIT','Web search budget exceeded');
            this.repo.save(run);return this.research!.search(config,s);
          }} : {}),
          ...(def.manifest.capabilities.includes('web-read') ? {webRead:async (url:string,s:AbortSignal)=>{
            const counts=run.webCalls ??= {search:0,read:0};
            if(++counts.read>20) throw new SafeError('LIMIT','Page read budget exceeded');
            this.repo.save(run);return this.research!.read(url,s);
          }} : {})
        } : {};
        const outputConnections:Record<string,{type:string;port:string;ready:boolean}[]>={};
        for(const e of graph.edges.filter(e=>e.enabled && e.source===n.id)) {
          const target=graph.nodes.find(t=>t.id===e.target);
          if(target) {
            const ready=graph.edges.filter(other=>other.enabled && other.target===target.id && other.source!==n.id)
              .every(other=>!!outputs.get(other.source)?.[other.sourcePort]);
            (outputConnections[e.sourcePort] ??= []).push({type:target.type,port:e.targetPort,ready});
          }
        }
        const ctx={outputConnections,nodeId:n.id,iteration:loop ? run.loops?.[loop.id]?.iteration : undefined,config:n.config,inputs:attempt.inputs,signal,services:{...services,...webServices}};
        if (def.requestInteraction) {
          if(def.manifest.behavior!=='human' || !def.resume)
            throw new SafeError('COMPONENT','Component cannot suspend');
          const request=await def.requestInteraction(ctx);
          if(signal.aborted) throw new SafeError('CANCELLED','Cancelled');
          if(request.specification) request.specification=interactionSpecSchema.parse(request.specification);
          if(request.profileReview) {
            if(!def.manifest.profileApproval) throw new SafeError('COMPONENT','Profile review is not declared');
            request.profileReview=profileProposalSchema.parse(request.profileReview);
          }
          if(!this.registry.types.validate(request.value.type,request.value.value)) throw new SafeError('INPUT','Invalid interaction value');
          const interaction:Interaction={id:randomUUID(),workflowId:run.workflowId,runId:run.id,nodeId:n.id,
            attemptId:attempt.id,loopId:attempt.loopId,iteration:attempt.iteration,request,at:now()};
          attempt.status='waiting_for_human'; attempt.interaction=interaction; run.status='waiting_for_human';
          account();
          const continuation:Continuation={order,reused:[...reused],replay,fingerprints,index};
          this.repo.transaction(()=>{
            this.repo.suspend(interaction,continuation); this.repo.save(run);
            this.repo.event(run.id,'human.requested',n.id,{interactionId:interaction.id,mode:request.mode});
          });
          suspended=true;
          const owner=this.active.get(run.id);
          if(owner?.controller===controller) owner.waiting=interaction.id;
          return;
        }
        const result=await def.execute(ctx);
        if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
        const committed=await this.commitValues(run,n,attempt,def.manifest.outputs,result);
        if(signal.aborted) throw new SafeError('CANCELLED','Cancelled');
        if(Buffer.byteLength(JSON.stringify(run))>10485760) throw new SafeError('LIMIT','Run exceeds 10 MiB');
        this.repo.transaction(()=>this.persistCommit(run,attempt,committed));
        outputs.set(n.id,committed); current = undefined;
      }
      run.status = 'succeeded';
    } catch (e) {
      const limited=(e instanceof SafeError && e.code==='LIMIT') ||
        (signal.reason instanceof SafeError && signal.reason.code==='LIMIT');
      const cancelled = controller.signal.aborted && !limited;
      run.status = limited ? 'limited' : cancelled ? 'cancelled' : 'failed';
      run.termination=limited ? 'budget_exhausted' : cancelled ? 'cancelled' : 'error';
      run.error = cancelled ? 'Cancelled by operator' : limited && signal.reason instanceof SafeError ? signal.reason.message : e instanceof ComponentError ? e.message : safeMessage(e);
      if (current) { current.status = limited ? 'limited' : cancelled ? 'cancelled' : 'failed'; current.error = run.error;
        if (cancelled) current.diagnostic={...(e instanceof SafeError ? e.diagnostic : {}),code:'CANCELLED'};
        else if (e instanceof SafeError) current.diagnostic={code:e.code,...e.diagnostic};
        current.endedAt = now(); this.repo.event(run.id,'node.terminal',current.nodeId,{ status:current.status, error:run.error, diagnostic:current.diagnostic }); }
      for (const a of run.attempts) if (a.status === 'queued') { a.status = 'skipped'; a.error = 'Execution stopped before this node'; }
    } finally {
      clearTimeout(timeout);account();
      if (!suspended) {
      run.endedAt = now();
      this.repo.transaction(() => { this.repo.save(run); this.repo.event(run.id,'run.terminal',undefined,{ status:run.status, error:run.error }); });
      }
    }
  }
}
