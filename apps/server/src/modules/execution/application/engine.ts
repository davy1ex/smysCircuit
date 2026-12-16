import { createHash, randomUUID } from 'node:crypto';
import type { ArtifactValue, Attempt, Provider, Run, RunPlan, Authorization, WorkflowRecord } from '@circuits/contracts';
import type { RegistryPort } from '@circuits/component-sdk';
import { valueType } from '@circuits/contracts';
import type { RunRepository } from '../domain/repository.ts';
import { SafeError, safeMessage } from '../../../shared/errors.ts';
import type { ProviderGateway } from '../../providers/application/port.ts';
import { validateGraph } from '../../workflows/domain/graph.ts';

const digest = (v: unknown) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const now = () => new Date().toISOString();
type Snapshot = { workflow: WorkflowRecord; providers: Provider[]; bindings: Record<string,Provider>; plan: RunPlan; authorization: Authorization };
export class Engine {
  private active?: { id: string; controller: AbortController };
  constructor(private repo: RunRepository, private registry: RegistryPort, private providers: ProviderGateway) {
    for (const run of this.repo.unfinished()) {
      run.status = 'interrupted'; run.endedAt = now(); run.error = 'Server stopped before execution finished';
      for (const a of run.attempts) if (a.status === 'running' || a.status === 'queued') { a.status = 'interrupted'; a.endedAt = now(); }
      this.repo.transaction(() => { this.repo.save(run); this.repo.event(run.id, 'run.terminal', undefined, { status: run.status }); });
    }
  }
  get busy() { return !!this.active; }
  async stop() {
    this.active?.controller.abort();
    while (this.active) await new Promise(resolve => setTimeout(resolve, 20));
  }
  get(id:string) { return this.repo.get(id); }
  events(id:string,after:number) { return this.repo.events(id,after); }
  plan(workflow: WorkflowRecord): RunPlan {
    const { graph, order } = validateGraph(workflow.definition, this.registry, true);
    let calls = 0;
    const profiles = new Map<string,Provider>();
    const bindings: Record<string,Provider> = {};
    const sources: RunPlan['sources'] = [];
    let derived = false;
    const inferenceAncestors = new Set<string>();
    for (const n of order) {
      const def = this.registry.get(n.type,n.version)!;
      const isDerived = graph.edges.some(e => e.enabled && e.target === n.id && inferenceAncestors.has(e.source));
      if (def.manifest.capabilities.includes('llm')) {
        calls++;
        if (isDerived) derived = true;
        inferenceAncestors.add(n.id);
      } else if (isDerived) inferenceAncestors.add(n.id);
      for (const field of def.manifest.fields) {
        if (field.kind === 'provider') {
          const alias=String(n.config[field.key] ?? '');
          if (!graph.bindings.some(b=>b.kind==='provider' && b.alias===alias)) throw new SafeError('BINDING','Declare a provider binding for ' + n.label,422);
          const p = this.providers.bound(workflow.id,alias); profiles.set(p.id,p); bindings[alias]=p;
        }
        if (field.kind === 'text') sources.push({ nodeId: n.id + '/' + field.label, text: String(n.config[field.key] ?? '') });
      }
    }
    if (calls > 20) throw new SafeError('LIMIT', 'Maximum 20 model calls per run', 422);
    const destinations = [...profiles.values()].sort((a,b) => a.id.localeCompare(b.id));
    const hash = digest({ workflow, destinations, bindings, calls, sources, derived });
    return { hash, calls, destinations, sources, derived };
  }
  start(workflow: WorkflowRecord, auth: Authorization): Run {
    if (this.active) throw new SafeError('BUSY', 'Another execution is active', 409);
    const plan = this.plan(workflow);
    if ('sensitivity' in auth && auth.sensitivity === 'local' && plan.destinations.some(p => !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(p.endpoint))) throw new SafeError('CONSENT','Local-only input cannot be sent to a remote provider',403);
    if (auth.planHash !== plan.hash || auth.maxCalls !== plan.calls) throw new SafeError('STALE', 'Plan changed. Review it again.', 409);
    const { order } = validateGraph(workflow.definition,this.registry,true);
    if ('mode' in auth && order.some(n => {
      const m=this.registry.get(n.type,n.version)!.manifest;
      return m.behavior==='sink' ? m.renderer!=='markdown' || m.capabilities.length!==0
        : m.behavior==='pure' ? m.capabilities.length!==0
        : m.behavior!=='inference' || m.capabilities.length!==1 || m.capabilities[0]!=='llm';
    })) throw new SafeError('CONSENT','This component requires separate authorization',403);
    const run: Run = { id: randomUUID(), workflowId: workflow.id, revision: workflow.revision, status: 'queued',
      attempts: order.map(n => ({ nodeId: n.id, status: 'queued', inputs: {} })), calls: 0, startedAt: now() };
    const bindings: Record<string,Provider> = {};
    for (const n of workflow.definition.nodes) for (const f of this.registry.get(n.type,n.version)!.manifest.fields) {
      if (f.kind==='provider') { const alias=String(n.config[f.key] ?? ''); bindings[alias]=this.providers.bound(workflow.id,alias); }
    }
    const snapshot: Snapshot = { workflow, providers: plan.destinations, bindings, plan, authorization:auth };
    this.repo.transaction(() => {
      this.repo.insert(run,snapshot);
      this.repo.event(run.id,'run.queued',undefined,{});
    });
    const controller = new AbortController();
    this.active = { id: run.id, controller };
    setImmediate(() => { void this.execute(run,snapshot,controller).finally(() => { this.active = undefined; }); });
    return structuredClone(run);
  }
  cancel(id: string) {
    if (this.active?.id === id) this.active.controller.abort();
    return this.get(id);
  }
  private async execute(run: Run, snap: Snapshot, controller: AbortController) {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(600000)]);
    const graph = snap.workflow.definition;
    const { order } = validateGraph(graph,this.registry,true);
    const outputs = new Map<string,Record<string,ArtifactValue>>();
    let current: Attempt | undefined;
    try {
      if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
      run.status = 'running'; this.repo.save(run); this.repo.event(run.id,'run.started',undefined,{});
      for (const n of order) {
        if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
        const def = this.registry.get(n.type,n.version)!;
        const attempt = run.attempts.find(a => a.nodeId === n.id)!;
        current = attempt; attempt.status = 'running'; attempt.startedAt = now();
        this.repo.event(run.id,'node.started',n.id,{});
        for (const e of graph.edges.filter(e => e.enabled && e.target === n.id).sort((a,b) => a.order-b.order || a.id.localeCompare(b.id))) {
          const value = outputs.get(e.source)?.[e.sourcePort];
          if (!value) throw new SafeError('INPUT','Missing committed input');
          (attempt.inputs[e.targetPort] ??= []).push(value);
        }
        this.repo.save(run); this.repo.event(run.id,'inputs.resolved',n.id,{ inputs: attempt.inputs });
        let inferenceCount = 0;
        const services = def.manifest.capabilities.includes('llm') ? { infer: async (req: {profileAlias:string; system:string; input:string}) => {
          if (++inferenceCount > 1 || run.calls >= snap.plan.calls) throw new SafeError('LIMIT','Model call limit exceeded');
          const profile = snap.bindings[req.profileAlias];
          if (!profile) throw new SafeError('PROVIDER','Provider not approved');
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
            return await this.providers.infer(profile,req.system,req.input,signal,
              s => {
                if (!attempt.firstContentAt) { attempt.firstContentAt=now(); this.repo.event(run.id,'response.first-content',n.id,{}); }
                buffered += s;
                if (eventCount < 4000) {
                  if (Date.now()-last > 40 || buffered.length > 4096) flush();
                  else if (!timer) timer=setTimeout(flush,40);
                }
              },
              u => { attempt.usage = u; this.repo.event(run.id,'usage.reported',n.id,{ usage:u }); },
              payload => {
                if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
                run.calls++; attempt.request = payload; this.repo.save(run);
                this.repo.event(run.id,'request.sent',n.id,{ payload });
              });
          } finally { flush(); }
        }} : {};
        const result = await def.execute({ config: n.config, inputs: attempt.inputs, signal, services });
        if (signal.aborted) throw new SafeError('CANCELLED','Cancelled');
        const ports = def.manifest.outputs;
        if (Object.keys(result).length !== ports.length) throw new SafeError('OUTPUT','Invalid component output');
        const committed: Record<string,ArtifactValue> = {};
        for (const p of ports) {
          const value = result[p.id];
          if (!value || !valueType.safeParse(value.type).success || value.type !== p.type || (p.type === 'text' && typeof value.value !== 'string')) throw new SafeError('OUTPUT','Invalid component output type');
          if (Buffer.byteLength(JSON.stringify(value.value) ?? '') > 262144) throw new SafeError('LIMIT','Component output exceeds 256 KiB');
          committed[p.id] = { type: p.type, value: value.value, id: randomUUID(), source: { nodeId: n.id, port: p.id, runId: run.id } };
        }
        if (Buffer.byteLength(JSON.stringify(run)) > 10485760) throw new SafeError('LIMIT','Run exceeds 10 MiB');
        this.repo.transaction(() => {
          for (const [port,value] of Object.entries(committed)) this.repo.artifact(run.id,n.id,port,value);
          attempt.outputs = committed; attempt.status = 'succeeded'; attempt.endedAt = now(); delete attempt.partial;
          this.repo.save(run); this.repo.event(run.id,'artifact.committed',n.id,{ outputs:committed });
          this.repo.event(run.id,'node.terminal',n.id,{ status:'succeeded' });
        });
        outputs.set(n.id,committed); current = undefined;
      }
      run.status = 'succeeded';
    } catch (e) {
      const cancelled = controller.signal.aborted;
      run.status = cancelled ? 'cancelled' : 'failed';
      run.error = cancelled ? 'Cancelled by operator' : signal.aborted ? 'Execution timed out' : safeMessage(e);
      if (current) { current.status = cancelled ? 'cancelled' : 'failed'; current.error = run.error; current.endedAt = now(); this.repo.event(run.id,'node.terminal',current.nodeId,{ status:current.status, error:run.error }); }
      for (const a of run.attempts) if (a.status === 'queued') { a.status = 'skipped'; a.error = 'Execution stopped before this node'; }
    } finally {
      run.endedAt = now();
      this.repo.transaction(() => { this.repo.save(run); this.repo.event(run.id,'run.terminal',undefined,{ status:run.status, error:run.error }); });
    }
  }
}
