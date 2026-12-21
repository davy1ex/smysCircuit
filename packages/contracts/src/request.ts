import {z} from 'zod';
import {samplingConfigSchema,inferenceOptionsSchema} from './data.ts';
import { contextSchema, explicitMessagesSchema } from './data.ts';
import type { Context } from './data.ts';
import type { ExplicitMessage } from './index.ts';
import {conversationContent,serializeModelContext,isResearchContext} from './research-presentation.ts';

export const REQUEST_PROTOCOL_VERSION=1;
// Restrict adapter fields so request identity, messages and transport cannot be overridden.
const apiGenerationSchema=samplingConfigSchema.omit({repetition_penalty:true}).extend({
  repetition_penalty:z.number().positive().max(10).optional(),repeat_penalty:z.number().positive().max(10).optional(),
  max_tokens:z.number().int().min(1).max(131072).optional(),
  max_completion_tokens:z.number().int().min(1).max(131072).optional()
}).merge(inferenceOptionsSchema.omit({maxOutputTokens:true})).strict();
export function buildChatPayload(options:{
  tools?:import('./model-research.ts').ModelTool[]; model:string; stream:boolean; system:string; input:string; context?:Context; memory?:ExplicitMessage[]; maxOutputTokens?:number; apiFields?:Record<string,unknown>;
}) {
  const {model,stream,system,input}=options;
  const context=contextSchema.parse(options.context ?? []);
  const memory=explicitMessagesSchema.parse(options.memory ?? []);
  // The final user message is plain text without context. With context it is
  // a versioned JSON envelope. JSON escaping preserves arbitrary document text.
  const content=context.length ? serializeModelContext(input,context) : conversationContent(input);
  const grounding=isResearchContext(context)?'\nAnswer the current user message after the reference material. Earlier references may be unrelated. Use the execution clock for date and time. Cite relevant web sources using their supplied HTTPS URLs as Markdown links. Never cite internal IDs. Search snippets are not page text. If evidence is irrelevant or missing, say so.':'';
  return {model,stream,...(options.tools?.length ? {tools:options.tools.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})),tool_choice:'auto'} : {}),...(options.maxOutputTokens!==undefined ? {max_tokens:options.maxOutputTokens} : {}),...apiGenerationSchema.parse(options.apiFields ?? {}),messages:[
    ...(system || grounding ? [{role:'system',content:system+grounding}] : []),
    ...memory.map(m=>({...m,content:conversationContent(m.content)})),
    {role:'user',content}
  ]};
}
