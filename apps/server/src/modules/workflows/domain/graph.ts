import type { Workflow, CircuitNode } from '@circuits/contracts';
import { workflowSchema, migrateContextConfig, manifestForNode } from '@circuits/contracts';
import type { RegistryPort } from '@circuits/component-sdk';
import { SafeError } from '../../../shared/errors.ts';

function invalid(message: string): never { throw new SafeError('GRAPH', message, 422); }
function containsCredentialField(value:unknown):boolean {
  if (Array.isArray(value)) return value.some(containsCredentialField);
  if (!value || typeof value!=='object') return false;
  return Object.entries(value).some(([key,v])=>/^(api[_-]?key|authorization|password|secret|credentials|access[_-]?token|bearer[_-]?token)$/i.test(key) || containsCredentialField(v));
}
export function migrateWorkflow(graph:Workflow):Workflow {
  return {...graph,nodes:graph.nodes.map(n=>n.type==='core.context' && n.version==='1.0.0'
    ? {...n,config:migrateContextConfig(n.config,n.id)} : n)};
}
export function validateGraph(raw: unknown, registry: RegistryPort, complete: boolean, allowUnknown=false): { graph: Workflow; order: CircuitNode[] } {
  const parsed = workflowSchema.safeParse(raw);
  if (!parsed.success) return invalid('Invalid workflow shape or limits');
  const graph = migrateWorkflow(parsed.data);
  if (complete && !graph.nodes.length) return invalid('Circuit is empty');
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  if (nodes.size !== graph.nodes.length) return invalid('Duplicate node ID');
  const groupIds=new Set<string>(), membership=new Set<string>();
  for(const group of graph.groups ?? []) {
    if(nodes.has(group.id) || groupIds.has(group.id)) return invalid('Duplicate group ID');
    groupIds.add(group.id);
    for(const member of group.members) {
      if(!nodes.has(member) || membership.has(member)) return invalid('Invalid or repeated group member');
      membership.add(member);
    }
  }
  if (new Set(graph.edges.map(e => e.id)).size !== graph.edges.length) return invalid('Duplicate edge ID');
  for (const n of graph.nodes) {
    if (containsCredentialField(n.config)) return invalid('Workflow configuration cannot contain credential fields');
    const def = registry.get(n.type, n.version);
    if (!def) { if (allowUnknown) continue; return invalid('Unknown component or version: ' + n.type + ' @ ' + n.version); }
    if(new Set(n.exposedInputs ?? []).size!==(n.exposedInputs?.length ?? 0) ||
      n.exposedInputs?.some(id=>!def.manifest.parameterPorts?.some(p=>p.id===id)))
      return invalid('Invalid exposed parameter: '+n.label);
    if (!def.config.safeParse(n.config).success) return invalid('Invalid configuration: ' + n.label);
    if(new Set(n.operator?.map(c=>c.controlId)).size!==(n.operator?.length ?? 0) ||
      n.operator?.some(c=>!def.manifest.operator?.some(d=>d.id===c.controlId && (c.collapsed===undefined || d.kind==='result'))))
      return invalid('Invalid operator exposure: '+n.label);
  }
  const occupied = new Set<string>();
  const pairs = new Set<string>();
  for (const e of graph.edges) {
    const s = nodes.get(e.source), t = nodes.get(e.target);
    if (!s || !t) return invalid('Missing edge endpoint');
    const out = registry.get(s.type, s.version)?.manifest.outputs.find(p => p.id === e.sourcePort);
    const input = (registry.get(t.type,t.version) && manifestForNode(registry.get(t.type,t.version)!.manifest,t).inputs.find(p=>p.id===e.targetPort));
    const unknownSource=!registry.get(s.type,s.version), unknownTarget=!registry.get(t.type,t.version);
    if ((!out && !(allowUnknown && unknownSource)) || (!input && !(allowUnknown && unknownTarget)) || (out && input && !registry.types.compatible(out.type,input.type))) return invalid('Incompatible port connection');
    const pair = JSON.stringify([e.source,e.sourcePort,e.target,e.targetPort]);
    if (pairs.has(pair)) return invalid('Duplicate connection');
    pairs.add(pair);
    if (e.enabled) {
      const key = JSON.stringify([e.target,e.targetPort]);
      if (!input?.multiple && occupied.has(key)) return invalid('Input already connected');
      occupied.add(key);
    }
  }
  if (complete) for (const n of graph.nodes) {
    for (const p of registry.get(n.type, n.version)!.manifest.inputs) {
      if (p.required && !occupied.has(JSON.stringify([n.id,p.id]))) return invalid('Missing input: ' + n.label + ' / ' + p.id);
    }
  }
  const indegree = new Map(graph.nodes.map(n => [n.id, 0]));
  for (const e of graph.edges.filter(e => e.enabled)) indegree.set(e.target, indegree.get(e.target)! + 1);
  const order: CircuitNode[] = [];
  while (order.length < graph.nodes.length) {
    const next = [...nodes.keys()].filter(k => indegree.get(k) === 0).sort()[0];
    if (!next) return invalid('Circuit contains a cycle');
    order.push(nodes.get(next)!); indegree.set(next, -1);
    for (const e of graph.edges.filter(e => e.enabled && e.source === next)) indegree.set(e.target, indegree.get(e.target)! - 1);
  }
  return { graph, order };
}
