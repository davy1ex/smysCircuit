import {contextConfigSchema,explicitMessagesSchema} from './data.ts';
import {buildChatPayload} from './request.ts';
import {measureContextUsage} from './context-usage.ts';
import type {Workflow,CircuitNode,Context,ExplicitMessage} from './index.ts';

// Read only authored values on direct wires. Never execute a component or resolve
// a Knowledge resource for a preview. Dynamic inputs remain explicitly unknown.
export function previewContextUsage(graph:Workflow,node:CircuitNode) {
  if(node.version!=='1.0.0' || !['core.llm','core.structured-llm','core.research-step'].includes(node.type)) return undefined;
  let incomplete=false;
  const incoming=(port:string)=>graph.edges.filter(e=>e.enabled && e.target===node.id && e.targetPort===port)
    .sort((a,b)=>a.order-b.order || a.id.localeCompare(b.id));
  const source=(id:string)=>graph.nodes.find(n=>n.id===id && n.version==='1.0.0');
  const text=(port:string,fallback='')=>{
    const wire=incoming(port)[0];
    if(!wire) return fallback;
    const n=source(wire.source);
    if(n && ['core.text','core.prompt'].includes(n.type) && wire.sourcePort==='text' && typeof n.config.text==='string') return n.config.text;
    incomplete=true;return '';
  };
  if(!incoming('input').length) incomplete=true;
  const input=text('input');
  const system=text('system',typeof node.config.systemPrompt==='string'?node.config.systemPrompt:'');
  let memory:ExplicitMessage[]=[];
  const mem=incoming('memory')[0];
  if(mem) {
    const n=source(mem.source);
    const parsed=explicitMessagesSchema.safeParse(n?.config.messages);
    if(n?.type==='core.memory' && mem.sourcePort==='messages' && parsed.success) memory=parsed.data;
    else incomplete=true;
  }
  const context:Context=[];
  for(const wire of incoming('context')) {
    const n=source(wire.source);
    const parsed=contextConfigSchema.safeParse(n?.config);
    if(n?.type==='core.context' && wire.sourcePort==='context' && parsed.success) {
      // The digest length is known, but its token pattern resolves at execution.
      incomplete=true;
      context.push(...parsed.data.documents.map(d=>({...d,contentHash:'0'.repeat(64)})));
    } else incomplete=true;
  }
  if(node.type==='core.structured-llm' && node.config.mode==='local') incomplete=true;
  try {
    const payload=buildChatPayload({model:'draft',stream:false,system,input,context,memory});
    const usage=measureContextUsage(payload,{context,memory});
    return usage ? {estimatedTokens:usage.estimatedTokens,incomplete} : undefined;
  } catch {return undefined;}
}
