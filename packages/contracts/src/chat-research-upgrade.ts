import type {Workflow} from './index.ts';
import {chatResearchBranch,isPlainChat,topology} from './chat-topology.ts';
import {withModelResearch} from './chat-model-graph.ts';

// Explicit copy operation for recognized legacy chat graphs.
export function upgradeChatResearch(graph:Workflow):Workflow {
  const branch=chatResearchBranch(graph);
  const base=structuredClone(graph);
  if(branch) {
    const ids=new Set(base.nodes.filter(n=>!topology.nodes.some(t=>t[0]===n.id)).map(n=>n.id));
    base.nodes=base.nodes.filter(n=>!ids.has(n.id));
    base.edges=base.edges.filter(e=>!ids.has(e.source) && !ids.has(e.target));
    if(!base.edges.some(e=>e.source==='model-assistant' && e.target==='append-assistant' && e.targetPort==='message')) base.edges.push({id:'research-restore-response',source:'model-assistant',sourcePort:'response',target:'append-assistant',targetPort:'message',enabled:true,order:0});
    base.loops=base.loops?.map(l=>({...l,members:l.members.filter(id=>!ids.has(id))}));
  }
  const upgraded=withModelResearch(base);
  if(branch) {
    for(const n of upgraded.nodes.filter(n=>['research-search-1','research-search-2'].includes(n.id)))
      n.config={...branch.search.config,matchQuery:true};
    for(const n of upgraded.nodes.filter(n=>['research-read-history','research-read-1'].includes(n.id)))
      n.config={...branch.inspect.config};
  }
  upgraded.name=(graph.name+' · Model Research').slice(0,200);
  return upgraded;
}
export function canUpgradeChatResearch(graph:Workflow) {return isPlainChat(graph) || !!chatResearchBranch(graph);}
