import {contextSchema} from './data.ts';
import type {Context, ExplicitMessage} from './index.ts';

export const contextCategories=['system','input','history','knowledge','connected','protocol'] as const;
export type ContextCategory=typeof contextCategories[number];
export type ContextFragment={category:ContextCategory;bytes:number;source?:{nodeId?:string;port:string;index:number};private?:boolean};
export type ContextUsage={
  version:1; model:string; method:'utf8-bytes-div-4'; contentBytes:number; estimatedTokens:number;
  categories:Record<ContextCategory,number>; fragments:ContextFragment[];
  windowTokens?:number; generationReserve?:number; historyComparison?:{visible:number;sent:number};
};
const bytes=(s:string)=>new TextEncoder().encode(s).length;

// Count the actual message content. JSON envelope syntax belongs to protocol.
// These are local byte measurements and a model-independent token heuristic.
export function measureContextUsage(payload:Record<string,unknown>, options:{
  context?:Context; memory?:ExplicitMessage[]; windowTokens?:number; projection?:{visible:number;sent:number};
  sources?:Record<string,{nodeId?:string;port:string;private?:boolean}[]>;
} = {}):ContextUsage|undefined {
  const messages=payload.messages;
  if(!Array.isArray(messages) || messages.some(m=>!m || typeof m.content!=='string')) return undefined;
  const fragments:ContextFragment[]=[];
  const add=(category:ContextCategory,n:number,source?:ContextFragment['source'],isPrivate?:boolean)=>{
    if(n) fragments.push({category,bytes:n,...(source?{source}:{}),...(isPrivate?{private:true}:{})});
  };
  const ref=(port:string,index:number)=>({port,index,...(options.sources?.[port]?.[0]?.nodeId?{nodeId:options.sources[port]![0]!.nodeId}:{})});
  const context=contextSchema.parse(options.context ?? []);
  const memory=options.memory ?? [];
  const final=messages.at(-1) as {content:string}|undefined;
  const offset=messages.length-memory.length-1;
  if(!final || offset<0) return undefined;
  for(let i=0;i<offset;i++) add('system',bytes(messages[i].content),ref('system',i),options.sources?.system?.[0]?.private);
  for(let i=0;i<memory.length;i++) add('history',bytes(messages[offset+i].content),ref('memory',i),options.sources?.memory?.[0]?.private);
  const inputRef=ref('input',0);
  if(context.length) {
    // Match the exact compact serialization used by buildChatPayload.
    const prefix='Context protocol v1\n';
    if(!final.content.startsWith(prefix)) return undefined;
    let input:unknown;
    try {input=JSON.parse(final.content.slice(prefix.length)).request;} catch {return undefined;}
    if(typeof input!=='string' || final.content!==prefix+JSON.stringify({request:input,additionalContext:context})) return undefined;
    add('input',bytes(JSON.stringify(input))-2,inputRef,options.sources?.input?.[0]?.private);
    let docIndex=0;
    for(const doc of context) {
      const src=options.sources?.context?.[docIndex];
      add(doc.provenance?'knowledge':'connected',bytes(JSON.stringify(doc)),src?{port:'context',index:docIndex,...(src.nodeId?{nodeId:src.nodeId}:{})}:{port:'context',index:docIndex},doc.sensitivity==='private' || src?.private);
      docIndex++;
    }
    const used=fragments.filter(f=>f.category==='input'||f.category==='knowledge'||f.category==='connected').reduce((n,f)=>n+f.bytes,0);
    add('protocol',bytes(final.content)-used);
  } else add('input',bytes(final.content),inputRef,options.sources?.input?.[0]?.private);
  const categories=Object.fromEntries(contextCategories.map(c=>[c,0])) as Record<ContextCategory,number>;
  for(const f of fragments) categories[f.category]+=f.bytes;
  const contentBytes=Object.values(categories).reduce((a,b)=>a+b,0);
  const reserve=payload.max_completion_tokens ?? payload.max_tokens;
  return {version:1,model:String(payload.model ?? ''),method:'utf8-bytes-div-4',contentBytes,
    estimatedTokens:Math.ceil(contentBytes/4),categories,fragments,
    ...(options.windowTokens!==undefined?{windowTokens:options.windowTokens}:{}),
    ...(options.projection?{historyComparison:options.projection}:{}),
    ...(typeof reserve==='number'?{generationReserve:reserve}:{})};
}
export function contextCapacity(usage:ContextUsage) {
  if(usage.windowTokens===undefined) return {};
  const remaining=usage.windowTokens-usage.estimatedTokens-(usage.generationReserve ?? 0);
  return {remaining,percent:100*usage.estimatedTokens/usage.windowTokens,warning:remaining<0};
}
