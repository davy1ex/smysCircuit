import type {Workflow} from './index.ts';
import type {ChatKnowledgeSource} from './knowledge.ts';

// These sources exist only in the execution snapshot of a chat turn.
export function withChatKnowledge(graph:Workflow,sources:ChatKnowledgeSource[]):Workflow {
  const result=structuredClone(graph);
  sources.forEach((source,index)=>{
    const id='chat-knowledge-'+index;
    if(result.nodes.some(n=>n.id===id) || result.edges.some(e=>e.id===id)) throw new Error('Chat source identity collision');
    result.nodes.push({id,type:source.kind==='profile'?'core.human-profile':source.kind==='artifact'?'core.markdown-artifact':'core.local-text-file',version:'1.0.0',
      label:'Chat Knowledge '+(index+1),position:{x:-500,y:index*180},
      config:source.kind==='profile'?{profileId:source.profileId,sectionId:source.sectionId,allowPrivate:source.allowPrivate}:
        source.kind==='artifact'?{artifactId:source.artifactId,revision:source.revision}:{fileId:source.fileId,allowPrivate:source.allowPrivate}});
    result.edges.push({id,source:id,sourcePort:'context',target:'model-assistant',targetPort:'context',enabled:true,order:index});
  });
  return result;
}

export function baseChatSnapshot(graph:Workflow,sources:ChatKnowledgeSource[]=[]):Workflow|undefined {
  if(!sources.length) return graph;
  const ids=new Set(sources.map((_,i)=>'chat-knowledge-'+i));
  const base={...graph,nodes:graph.nodes.filter(n=>!ids.has(n.id)),edges:graph.edges.filter(e=>!ids.has(e.id))};
  let expected:Workflow;
  try {expected=withChatKnowledge(base,sources);} catch {return undefined;}
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(!same(graph.nodes.filter(n=>ids.has(n.id)),expected.nodes.filter(n=>ids.has(n.id))) ||
    !same(graph.edges.filter(e=>ids.has(e.id)),expected.edges.filter(e=>ids.has(e.id))) ||
    base.edges.some(e=>ids.has(e.source) || ids.has(e.target))) return undefined;
  return base;
}

// Only the reviewed conventional chat topology supports conversation continuation.
const topology = {"nodes":[["append-assistant","core.conversation-append","1.0.0"],["human","core.adaptive-interaction","1.0.0"],["initial","core.structured-value","1.0.0"],["merge-assistant","core.merge-structured","1.0.0"],["model-assistant","core.llm","1.0.0"],["project-assistant","core.conversation-project","1.0.0"],["receive","core.conversation-append","1.0.0"],["spec","core.structured-value","1.0.0"],["state","core.loop-state","1.0.0"],["viewer","core.conversation-viewer","1.0.0"]],"edges":[["append-assistant","state","merge-assistant","second",true,0],["human","result","receive","action",true,0],["initial","value","state","initial",true,0],["merge-assistant","result","viewer","state",true,0],["model-assistant","response","append-assistant","message",true,0],["project-assistant","active","append-assistant","state",true,0],["project-assistant","input","model-assistant","input",true,0],["project-assistant","memory","model-assistant","memory",true,0],["project-assistant","skip","merge-assistant","first",true,0],["receive","state","project-assistant","state",true,0],["spec","value","human","spec",true,0],["state","state","human","state",true,0],["state","state","receive","state",true,0]],"loops":[{"id":"conversation-loop","members":["state","human","receive","project-assistant","model-assistant","append-assistant","merge-assistant","viewer"],"stateNode":"state","stateSource":{"nodeId":"viewer","port":"state"},"condition":{"nodeId":"receive","port":"ended"}}]};
export function isConventionalChat(graph:Workflow):boolean {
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
