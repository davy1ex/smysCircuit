import type {Workflow} from './index.ts';
import type {ChatKnowledgeSource} from './knowledge.ts';
import {chatSearchSchema,type ChatSearch} from './research.ts';
import {withChatKnowledge} from './chat-knowledge-graph.ts';
import {withoutChatSearch} from './chat-search-graph.ts';

export function baseChatSnapshot(graph:Workflow,sources:ChatKnowledgeSource[]=[],search?:ChatSearch):Workflow|undefined {
  if(search) {
    if(!chatSearchSchema.safeParse(search).success) return undefined;
    // Historical turns added a temporary branch. Retain their reconstruction.
    if(graph.nodes.some(n=>n.id==='chat-web-search')) {
      const base=withoutChatSearch(graph,search);
      return base ? baseChatSnapshot(base,sources) : undefined;
    }
  }
  if(!sources.length) return graph;
  const ids=new Set(sources.map((_,i)=>'chat-knowledge-'+i));
  const base={...graph,nodes:graph.nodes.filter(n=>!ids.has(n.id)),edges:graph.edges.filter(e=>!ids.has(e.id) && !ids.has(e.source))};
  let expected:Workflow;
  try {expected=withChatKnowledge(base,sources);} catch {return undefined;}
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  if(!same(graph.nodes.filter(n=>ids.has(n.id)),expected.nodes.filter(n=>ids.has(n.id))) ||
    !same(graph.edges.filter(e=>ids.has(e.id) || ids.has(e.source)),expected.edges.filter(e=>ids.has(e.id) || ids.has(e.source))) ||
    base.edges.some(e=>ids.has(e.source) || ids.has(e.target))) return undefined;
  return base;
}
