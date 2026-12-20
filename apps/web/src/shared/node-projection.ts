import {manifestForNode} from '@circuits/contracts';
import type {Attempt,CircuitNode,Manifest,Workflow} from '@circuits/contracts';

export function projectNode(graph:Workflow,node:CircuitNode,manifest:Manifest,attempt?:Attempt) {
  const resolved=manifestForNode(manifest,node);
  const label=(id:string)=>graph.nodes.find(n=>n.id===id)?.label ?? id;
  const ordered=[...graph.edges].sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id));
  const inputs=resolved.inputs.map(port=>{
    const edges=ordered.filter(e=>e.target===node.id && e.targetPort===port.id);
    const fallback=manifest.fields.find(f=>f.overriddenBy===port.id);
    return {...port,fallbackField:fallback?.key,edges:edges.map(e=>({...e,sourceLabel:label(e.source)}))};
  });
  const outputs=resolved.outputs.map(port=>({...port,edges:ordered.filter(e=>e.source===node.id && e.sourcePort===port.id)
    .map(e=>({...e,targetLabel:label(e.target)}))}));
  const loops=(graph.loops ?? []).filter(l=>l.members.includes(node.id)).map(l=>({...l,
    stateSourceLabel:label(l.stateSource.nodeId),conditionLabel:label(l.condition.nodeId)}));
  const evidence=attempt?.component?.type===node.type && attempt.component.version===node.version ? attempt : undefined;
  return {nodeId:node.id,description:manifest.description,inputs,outputs,loops,evidence};
}

export function effectiveExposures(graph:Workflow,node:CircuitNode,manifest:Manifest) {
  if(node.operator!==undefined) return node.operator;
  if(graph.nodes.some(n=>n.operator!==undefined)) return [];
  return (manifest.operator ?? []).filter(c=>(c.kind==='input' || c.kind==='result' || c.kind==='conversation') && c.defaultExposure)
    .map((c,i)=>({controlId:c.id,label:node.label,order:i*10}));
}

export function applyExposureEdit(graph:Workflow,catalog:Manifest[],node:CircuitNode):Workflow {
  const legacy=graph.nodes.every(n=>n.operator===undefined);
  return {...graph,nodes:graph.nodes.map(n=>{
    if(n.id===node.id) return {...n,operator:node.operator};
    if(!legacy) return n;
    const manifest=catalog.find(m=>m.typeId===n.type && m.version===n.version);
    const entries=manifest ? effectiveExposures(graph,n,manifest) : [];
    return entries.length ? {...n,operator:entries} : n;
  })};
}
