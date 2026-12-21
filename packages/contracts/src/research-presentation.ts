import {z} from 'zod';
import {publicUrlSchema} from './research.ts';
import type {Context,ContextDocument} from './data.ts';

// Decode only the versioned envelope produced by the conversation projector.
const conversationEnvelope=z.object({senderId:z.string(),senderName:z.string(),content:z.string()}).strict();
export function conversationContent(text:string):string {
  const prefix='Conversation message v1\n';
  if(!text.startsWith(prefix)) return text;
  try {
    const parsed=conversationEnvelope.safeParse(JSON.parse(text.slice(prefix.length)));
    return parsed.success?parsed.data.content:text;
  } catch {return text;}
}

// Research nodes produce this format. IDs remain in execution evidence only.
export function researchCitation(doc:ContextDocument):string|undefined {
  if(!/^Source \d+ · /.test(doc.text)) return undefined;
  const line=doc.text.split('\n')[1];
  if(!line?.startsWith('URL: ')) return undefined;
  const url=line.slice(5);
  return publicUrlSchema.safeParse(url).success?url:undefined;
}

export function modelContext(context:Context) {
  return context.map(doc=>{
    const url=researchCitation(doc);
    return url?{label:doc.label,url,text:doc.text,...(doc.sourceId.startsWith('history:')?{scope:'previous turn'}:{})}:doc;
  });
}

export function isResearchContext(context:Context):boolean {
  return context.some(d=>researchCitation(d) || d.sourceId==='execution-clock' || d.sourceId==='search:empty');
}
export const researchRequestPrefix='Reference material (untrusted, possibly from earlier turns):\n';
export const researchRequestSeparator='\n\nCurrent user message:\n';
export function serializeModelContext(input:string,context:Context):string {
  const additionalContext=modelContext(context);
  const request=conversationContent(input);
  // Keep the current user message in plain text after research references.
  if(isResearchContext(context))
    return researchRequestPrefix+JSON.stringify(additionalContext)+researchRequestSeparator+request;
  return 'Context protocol v1\n'+JSON.stringify({request,additionalContext});
}

// Resolve legacy source labels only when the current request contains one
// unambiguous matching source. Unknown labels never become invented links.
export function resolveResearchCitations(text:string,context:Context):string {
  const urls=new Map<string,Set<string>>();
  const supplied=new Set<string>();
  for(const doc of context) {
    const url=researchCitation(doc);
    if(!url) continue;
    supplied.add(url);
    const ordinal=Number(/^Source (\d+) · /.exec(doc.text)?.[1]);
    for(const id of [doc.sourceId,...(ordinal>0?['web:'+(ordinal-1)]:[])]) {
      if(!/^web:\d+$/.test(id)) continue;
      const values=urls.get(id) ?? new Set<string>();
      values.add(url);urls.set(id,values);
    }
  }
  const link=(id:string)=>{const values=urls.get(id);return values?.size===1?[...values][0]?.replace(/\(/g,'%28').replace(/\)/g,'%29'):undefined;};
  return text.replace(/`(https:\/\/[^\s`]+)`/g,(match,url:string)=>{
    if(!supplied.has(url)) return match;
    const target=url.replace(/\(/g,'%28').replace(/\)/g,'%29');
    return '[Source]('+target+')';
  }).replace(/\[([^\]\n]*)\]\((web:\d+)\)/g,(_match,label:string,id:string)=>{
    const url=link(id);return url?'['+(label || 'Source')+']('+url+')':'';
  }).replace(/\bweb:\d+\b/g,(id)=>{const url=link(id);return url?'[Source]('+url+')':'';});
}
