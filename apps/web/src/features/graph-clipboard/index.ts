import { z } from 'zod';
import { nodeSchema, edgeSchema, groupSchema, loopSchema, compatibleTypes,manifestForNode } from '@circuits/contracts';
import type { CircuitEdge, CircuitNode, DataTypeDescriptor, Manifest, Workflow } from '@circuits/contracts';

const prefix='thinking-circuits-fragment:';
const fragmentSchema=z.object({
  version:z.literal(1), nodes:z.array(nodeSchema).max(100), edges:z.array(edgeSchema).max(250),groups:z.array(groupSchema).max(100).optional(),loops:z.array(loopSchema).max(20).optional()
}).strict().refine(f=>f.nodes.length>0 || !!f.groups?.length);
type Fragment=z.infer<typeof fragmentSchema>;
export type ClipboardEntry={text:string;workflowId:string};
export type GraphClipboard={current:ClipboardEntry | undefined};

export function copyFragment(graph:Workflow, selected:readonly string[], selectedGroups:readonly string[]=[]):string {
  const ids=new Set(selected);
  const groups=graph.groups?.filter(g=>selectedGroups.includes(g.id));
  for(const g of groups ?? []) for(const id of g.members) ids.add(id);
  for(const l of graph.loops ?? []) if(l.members.some(id=>ids.has(id))) for(const id of l.members) ids.add(id);
  const loops=graph.loops?.filter(l=>l.members.every(id=>ids.has(id)));
  return prefix+JSON.stringify({version:1,nodes:graph.nodes.filter(n=>ids.has(n.id)),
    edges:graph.edges.filter(e=>ids.has(e.source) && ids.has(e.target)),...(groups?.length?{groups}:{}),...(loops?.length?{loops}:{})});
}
function containsCredentialField(value:unknown):boolean {
  if(Array.isArray(value)) return value.some(containsCredentialField);
  return !!value && typeof value==='object' && Object.entries(value).some(([k,v])=>
    /^(api[_-]?key|authorization|password|secret|credentials|access[_-]?token|bearer[_-]?token)$/i.test(k) || containsCredentialField(v));
}
export function parseFragment(text:string, catalog:Manifest[], types:DataTypeDescriptor[]):Fragment {
  if(!text.startsWith(prefix) || text.length>1048576) throw new Error('Clipboard does not contain a valid circuit fragment.');
  const f=fragmentSchema.parse(JSON.parse(text.slice(prefix.length)));
  const nodes=new Map(f.nodes.map(n=>[n.id,n]));
  const groupIds=new Set<string>(), members=new Set<string>();
  for(const g of f.groups ?? []) {
    if(nodes.has(g.id) || groupIds.has(g.id)) throw new Error('Invalid clipboard group identity.');
    groupIds.add(g.id);
    for(const id of g.members) {
      if(!nodes.has(id) || members.has(id)) throw new Error('Invalid clipboard group membership.');
      members.add(id);
    }
  }
  for(const l of f.loops ?? []) if(l.members.some(id=>!nodes.has(id)) || !l.members.includes(l.stateNode) ||
    !l.members.includes(l.stateSource.nodeId) || !l.members.includes(l.condition.nodeId)) throw new Error('Invalid clipboard loop.');
  const manifest=(n:CircuitNode)=>catalog.find(m=>m.typeId===n.type && m.version===n.version);
  if(nodes.size!==f.nodes.length || new Set(f.edges.map(e=>e.id)).size!==f.edges.length ||
    f.nodes.some(n=>!manifest(n) || containsCredentialField(n.config))) throw new Error('Unsupported or invalid clipboard nodes.');
  if(f.nodes.some(n=>new Set(n.exposedInputs ?? []).size!==(n.exposedInputs?.length ?? 0) ||
    n.exposedInputs?.some(id=>!manifest(n)?.parameterPorts?.some(p=>p.id===id)))) throw new Error('Invalid exposed parameter.');
  const pairs=new Set<string>(), occupied=new Set<string>();
  for(const e of f.edges) {
    const s=nodes.get(e.source), t=nodes.get(e.target);
    const out=s && manifest(s)?.outputs.find(p=>p.id===e.sourcePort);
    const input=t && manifest(t) && manifestForNode(manifest(t)!,t).inputs.find(p=>p.id===e.targetPort);
    const pair=JSON.stringify([e.source,e.sourcePort,e.target,e.targetPort]), port=JSON.stringify([e.target,e.targetPort]);
    if(!out || !input || !compatibleTypes(types.find(t=>t.wireId===out.type),types.find(t=>t.wireId===input.type)) ||
      pairs.has(pair) || (e.enabled && !input.multiple && occupied.has(port))) throw new Error('Invalid clipboard connection.');
    pairs.add(pair);if(e.enabled) occupied.add(port);
  }
  const visiting=new Set<string>(), visited=new Set<string>();
  const visit=(id:string):boolean=>{
    if(visiting.has(id)) return false;
    if(visited.has(id)) return true;
    visiting.add(id);
    for(const edge of f.edges) if(edge.enabled && edge.source===id && !visit(edge.target)) return false;
    visiting.delete(id);visited.add(id);return true;
  };
  if(f.nodes.some(n=>!visit(n.id))) throw new Error('Clipboard connections contain a cycle.');
  return f;
}
export function pasteFragment(fragment:Fragment, graph:Workflow, catalog:Manifest[], sameWorkflow:boolean,
  offset:{x:number;y:number}, makeId:()=>string):{nodes:CircuitNode[];edges:CircuitEdge[];groups:NonNullable<Workflow['groups']>;loops:NonNullable<Workflow['loops']>;bindings:Workflow['bindings'];unbound:boolean} {
  const ids=new Map(fragment.nodes.map(n=>[n.id,makeId()]));
  const bindings:Workflow['bindings']=[];
  const aliases=new Map<string,string>();
  let unbound=false;
  const nodes=fragment.nodes.map(original=>{
    const n=structuredClone(original);
    n.id=ids.get(n.id)!;n.position={x:n.position.x+offset.x,y:n.position.y+offset.y};
    const m=catalog.find(m=>m.typeId===n.type && m.version===n.version)!;
    for(const field of m.fields.filter(f=>f.kind==='provider')) {
      const alias=String(n.config[field.key] ?? '');
      if(!alias) continue;
      const declared=graph.bindings.find(b=>b.alias===alias && b.kind==='provider');
      if(sameWorkflow && declared) continue;
      let next=aliases.get(alias);
      if(!next) {
        next='copy-'+makeId();aliases.set(alias,next);
        bindings.push({alias:next,kind:'provider',label:'Choose an approved local model'});unbound=true;
      }
      n.config[field.key]=next;
    }
    if(n.type==='core.context' && Array.isArray(n.config.documents))
      n.config.documents=n.config.documents.map(d=>({...d,sourceId:makeId()}));
    return n;
  });
  const edges=fragment.edges.map(e=>({...e,id:makeId(),source:ids.get(e.source)!,target:ids.get(e.target)!}));
  const groups=(fragment.groups ?? []).map(g=>({...structuredClone(g),id:makeId(),
    position:{x:g.position.x+offset.x,y:g.position.y+offset.y},members:g.members.map(id=>ids.get(id)!)}));
  const loops=(fragment.loops ?? []).map(l=>({...l,id:makeId(),members:l.members.map(id=>ids.get(id)!),
    stateNode:ids.get(l.stateNode)!,stateSource:{...l.stateSource,nodeId:ids.get(l.stateSource.nodeId)!},
    condition:{...l.condition,nodeId:ids.get(l.condition.nodeId)!}}));
  return {nodes,edges,groups,loops,bindings,unbound};
}
