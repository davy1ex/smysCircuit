import {contextSchema} from './data.ts';
import type {Context, ExplicitMessage} from './index.ts';
import {modelContext,serializeModelContext,isResearchContext,researchRequestPrefix,researchRequestSeparator} from './research-presentation.ts';

export const contextCategories=['system','input','history','knowledge','connected','protocol'] as const;
export type ContextCategory=typeof contextCategories[number];
export type ContextFragment={category:ContextCategory;bytes:number;tokens?:number;source?:{nodeId?:string;port:string;index:number};private?:boolean};
export type ContextUsage={
  version:1; model:string; method:'utf8-bytes-div-4'|'unicode-runs-v1'; contentBytes:number; estimatedTokens:number;
  categories:Record<ContextCategory,number>; categoryTokens?:Record<ContextCategory,number>; fragments:ContextFragment[];
  windowTokens?:number; generationReserve?:number; historyComparison?:{visible:number;sent:number};
};
const bytes=(s:string)=>new TextEncoder().encode(s).length;

// A deliberately model-independent estimate. It is not a provider tokenizer.
// Spaces may join adjacent tokens, so single spaces are not counted separately.
export function estimateTextTokens(text:string):number {
  const runs=text.match(/\p{Script=Latin}[\p{Script=Latin}\p{M}]*|\p{Script=Cyrillic}[\p{Script=Cyrillic}\p{M}]*|[\p{L}\p{M}]+|\p{N}+|\s+|[^\s\p{L}\p{M}\p{N}]/gu) ?? [];
  return runs.reduce((total,run)=>{
    const length=Array.from(run).length;
    if(/^\p{Script=Latin}/u.test(run)) return total+Math.ceil(length/4);
    if(/^\p{Script=Cyrillic}/u.test(run)) return total+Math.ceil(length/3);
    if(/^[\p{L}\p{M}]/u.test(run)) return total+Math.ceil(length/2);
    if(/^\p{N}/u.test(run)) return total+Math.ceil(length/3);
    if(/^\s/u.test(run)) return total+(run.match(/\n/g)?.length ?? 0)+Math.floor((run.match(/[ \t]/g)?.length ?? 0)/4);
    return total+1;
  },0);
}

// Count the actual message content. JSON envelope syntax belongs to protocol.
// Byte counts are exact for this definition. Token estimates use independent text runs.
export function measureContextUsage(payload:Record<string,unknown>, options:{
  context?:Context; memory?:ExplicitMessage[]; windowTokens?:number; projection?:{visible:number;sent:number};
  sources?:Record<string,{nodeId?:string;port:string;private?:boolean}[]>;
} = {}):ContextUsage|undefined {
  const messages=payload.messages;
  if(!Array.isArray(messages) || messages.some(m=>!m || typeof m.content!=='string')) return undefined;
  const fragments:ContextFragment[]=[];
  const add=(category:ContextCategory,text:string,source?:ContextFragment['source'],isPrivate?:boolean)=>{
    const n=bytes(text);
    if(n) fragments.push({category,bytes:n,tokens:estimateTextTokens(text),...(source?{source}:{}),...(isPrivate?{private:true}:{})});
  };
  const ref=(port:string,index:number)=>({port,index,...(options.sources?.[port]?.[0]?.nodeId?{nodeId:options.sources[port]![0]!.nodeId}:{})});
  const context=contextSchema.parse(options.context ?? []);
  const memory=options.memory ?? [];
  const final=messages.at(-1) as {content:string}|undefined;
  const offset=messages.length-memory.length-1;
  if(!final || offset<0) return undefined;
  for(let i=0;i<offset;i++) add('system',messages[i].content,ref('system',i),options.sources?.system?.[0]?.private);
  for(let i=0;i<memory.length;i++) add('history',messages[offset+i].content,ref('memory',i),options.sources?.memory?.[0]?.private);
  const inputRef=ref('input',0);
  if(context.length) {
    if(isResearchContext(context)) {
      const separator=final.content.indexOf(researchRequestSeparator,researchRequestPrefix.length);
      if(!final.content.startsWith(researchRequestPrefix) || separator<0) return undefined;
      const input=final.content.slice(separator+researchRequestSeparator.length);
      if(final.content!==serializeModelContext(input,context)) return undefined;
      add('input',input,inputRef,options.sources?.input?.[0]?.private);
      const projected=modelContext(context);
      for(const [i,doc] of context.entries()) {
        const src=options.sources?.context?.[i];
        add(doc.provenance?'knowledge':'connected',JSON.stringify(projected[i]),{port:'context',index:i,...(src?.nodeId?{nodeId:src.nodeId}:{})},doc.sensitivity==='private' || src?.private);
      }
      add('protocol',researchRequestPrefix+'['+','.repeat(Math.max(0,context.length-1))+']'+researchRequestSeparator);
    } else {
    // Match the exact compact serialization used by buildChatPayload.
    const prefix='Context protocol v1\n';
    if(!final.content.startsWith(prefix)) return undefined;
    let input:unknown;
    try {input=JSON.parse(final.content.slice(prefix.length)).request;} catch {return undefined;}
    const projected=modelContext(context);
    if(typeof input!=='string' || final.content!==serializeModelContext(input,context)) return undefined;
    add('input',JSON.stringify(input).slice(1,-1),inputRef,options.sources?.input?.[0]?.private);
    let docIndex=0;
    for(const doc of context) {
      const src=options.sources?.context?.[docIndex];
      add(doc.provenance?'knowledge':'connected',JSON.stringify(projected[docIndex]),src?{port:'context',index:docIndex,...(src.nodeId?{nodeId:src.nodeId}:{})}:{port:'context',index:docIndex},doc.sensitivity==='private' || src?.private);
      docIndex++;
    }
    add('protocol',prefix+'{"request":"","additionalContext":['+','.repeat(Math.max(0,context.length-1))+']}');
    }
  } else add('input',final.content,inputRef,options.sources?.input?.[0]?.private);
  const categories=Object.fromEntries(contextCategories.map(c=>[c,0])) as Record<ContextCategory,number>;
  for(const f of fragments) categories[f.category]+=f.bytes;
  const contentBytes=Object.values(categories).reduce((a,b)=>a+b,0);
  const reserve=payload.max_completion_tokens ?? payload.max_tokens;
  const categoryTokens=Object.fromEntries(contextCategories.map(c=>[c,0])) as Record<ContextCategory,number>;
  for(const f of fragments) categoryTokens[f.category]+=f.tokens ?? 0;
  return {version:1,model:String(payload.model ?? ''),method:'unicode-runs-v1',contentBytes,
    estimatedTokens:Object.values(categoryTokens).reduce((a,b)=>a+b,0),categories,categoryTokens,fragments,
    ...(options.windowTokens!==undefined?{windowTokens:options.windowTokens}:{}),
    ...(options.projection?{historyComparison:options.projection}:{}),
    ...(typeof reserve==='number'?{generationReserve:reserve}:{})};
}
export function contextCapacity(usage:ContextUsage, inputTokens=usage.estimatedTokens) {
  if(usage.windowTokens===undefined) return {};
  const remaining=usage.windowTokens-inputTokens-(usage.generationReserve ?? 0);
  return {remaining,warning:remaining<0};
}
