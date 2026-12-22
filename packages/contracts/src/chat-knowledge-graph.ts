import type {Workflow} from './index.ts';
import type {ChatKnowledgeSource} from './knowledge.ts';
import {isModelResearchChat} from './chat-model-graph.ts';
import {knowledgeSourceNode} from './knowledge-selection.ts';

// These sources exist only in the execution snapshot of a chat turn.
export function withChatKnowledge(graph:Workflow,sources:ChatKnowledgeSource[]):Workflow {
  const result=structuredClone(graph);
  sources.forEach((source,index)=>{
    const id='chat-knowledge-'+index;
    if(result.nodes.some(n=>n.id===id) || result.edges.some(e=>e.id===id)) throw new Error('Chat source identity collision');
    const {type,version,config}=knowledgeSourceNode(source);
    result.nodes.push({id,type,version,
      label:'Chat Knowledge '+(index+1),position:{x:-500,y:index*180},
      config});
    const targets=['model-assistant',...(isModelResearchChat(graph)?['research-next','research-final']:[])];
    for(const target of targets) {
      const edgeId=target==='model-assistant'?id:id+'-'+target;
      if(result.edges.some(e=>e.id===edgeId)) throw new Error('Chat source identity collision');
      result.edges.push({id:edgeId,source:id,sourcePort:'context',target,targetPort:'context',enabled:true,order:index});
    }
  });
  return result;
}
