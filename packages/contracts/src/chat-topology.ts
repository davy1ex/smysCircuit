import type {Workflow,CircuitNode} from './index.ts';

// Only the reviewed conventional chat topology supports conversation continuation.
export const topology = {"nodes":[["append-assistant","core.conversation-append","1.0.0"],["human","core.adaptive-interaction","1.0.0"],["initial","core.structured-value","1.0.0"],["merge-assistant","core.merge-structured","1.0.0"],["model-assistant","core.llm","1.0.0"],["project-assistant","core.conversation-project","1.0.0"],["receive","core.conversation-append","1.0.0"],["spec","core.structured-value","1.0.0"],["state","core.loop-state","1.0.0"],["viewer","core.conversation-viewer","1.0.0"]],"edges":[["append-assistant","state","merge-assistant","second",true,0],["human","result","receive","action",true,0],["initial","value","state","initial",true,0],["merge-assistant","result","viewer","state",true,0],["model-assistant","response","append-assistant","message",true,0],["project-assistant","active","append-assistant","state",true,0],["project-assistant","input","model-assistant","input",true,0],["project-assistant","memory","model-assistant","memory",true,0],["project-assistant","skip","merge-assistant","first",true,0],["receive","state","project-assistant","state",true,0],["spec","value","human","spec",true,0],["state","state","human","state",true,0],["state","state","receive","state",true,0]],"loops":[{"id":"conversation-loop","members":["state","human","receive","project-assistant","model-assistant","append-assistant","merge-assistant","viewer"],"stateNode":"state","stateSource":{"nodeId":"viewer","port":"state"},"condition":{"nodeId":"receive","port":"ended"}}]};
export function isPlainChat(graph:Workflow):boolean {
  const nodes=graph.nodes.map(n=>[n.id,n.type,n.version]).sort((a,b)=>a[0]!.localeCompare(b[0]!));
  const edges=graph.edges.map(e=>[e.source,e.sourcePort,e.target,e.targetPort,e.enabled,e.order]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const expectedNodes=topology.nodes.slice().sort((a,b)=>a[0]!.localeCompare(b[0]!));
  const expectedEdges=topology.edges.slice().sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  const loops=graph.loops?.map(l=>({id:l.id,members:l.members,stateNode:l.stateNode,stateSource:l.stateSource,condition:l.condition}));
  return JSON.stringify(nodes)===JSON.stringify(expectedNodes) && JSON.stringify(edges)===JSON.stringify(expectedEdges) &&
    JSON.stringify(loops)===JSON.stringify(topology.loops) &&
    graph.nodes.find(n=>n.id==='receive')?.config.mode==='action' &&
    graph.nodes.find(n=>n.id==='receive')?.config.sender==='human' &&
    graph.nodes.find(n=>n.id==='project-assistant')?.config.participant==='assistant' &&
    graph.nodes.find(n=>n.id==='append-assistant')?.config.sender==='assistant' &&
    graph.nodes.find(n=>n.id==='append-assistant')?.config.recipients==='human';
}

// Recognize the connected research branch by its component types and wires.
// Node IDs and labels in the branch may be changed by the graph author.
export function chatResearchBranch(graph:Workflow):{search:CircuitNode;inspect:CircuitNode;enabled:CircuitNode}|undefined {
  const baseIds=new Set(topology.nodes.map(n=>n[0]!));
  const extra=graph.nodes.filter(n=>!baseIds.has(n.id));
  const types=['core.boolean','core.route-text','core.web-search','core.inspect-sources','core.context','core.route-context-branch','core.merge-context-branch'];
  if(extra.length!==types.length) return undefined;
  const found=types.map(type=>extra.find(n=>n.type===type && n.version==='1.0.0'));
  if(found.some(n=>!n)) return undefined;
  const [enabled,query,search,inspect,empty,route,merge]=found as CircuitNode[];
  if(!enabled || !query || !search || !inspect || !empty || !route || !merge ||
    typeof enabled.config.value!=='boolean') return undefined;
  const expected=[
    ['project-assistant','input',query.id,'data'],[enabled.id,'boolean',query.id,'condition'],
    [query.id,'true',search.id,'query'],[search.id,'results',inspect.id,'results'],
    [empty.id,'context',route.id,'data'],[enabled.id,'boolean',route.id,'condition'],
    [route.id,'false',merge.id,'second'],[inspect.id,'context',merge.id,'first'],
    [merge.id,'result','model-assistant','context']
  ].map(e=>JSON.stringify([...e,true,0])).sort();
  const ids=new Set(extra.map(n=>n.id));
  const branchEdges=graph.edges.filter(e=>ids.has(e.source) || ids.has(e.target));
  const actual=branchEdges.map(e=>JSON.stringify([e.source,e.sourcePort,e.target,e.targetPort,e.enabled,e.order])).sort();
  if(JSON.stringify(actual)!==JSON.stringify(expected)) return undefined;
  const loop=graph.loops?.find(l=>l.id==='conversation-loop');
  if(!loop || [query,search,inspect,merge].some(n=>!loop.members.includes(n.id)) ||
    [enabled,empty,route].some(n=>loop.members.includes(n.id))) return undefined;
  const base={...graph,nodes:graph.nodes.filter(n=>!ids.has(n.id)),
    edges:graph.edges.filter(e=>!ids.has(e.source) && !ids.has(e.target)),
    loops:graph.loops?.map(l=>({...l,members:l.members.filter(id=>!ids.has(id))}))};
  return isPlainChat(base)?{search,inspect,enabled}:undefined;
}
