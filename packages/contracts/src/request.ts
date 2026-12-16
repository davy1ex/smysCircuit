import { contextSchema, explicitMessagesSchema } from './data.ts';
import type { Context } from './data.ts';
import type { ExplicitMessage } from './index.ts';

export const REQUEST_PROTOCOL_VERSION=1;
export function buildChatPayload(options:{
  model:string; stream:boolean; system:string; input:string; context?:Context; memory?:ExplicitMessage[];
}) {
  const {model,stream,system,input}=options;
  const context=contextSchema.parse(options.context ?? []);
  const memory=explicitMessagesSchema.parse(options.memory ?? []);
  // The final user message is plain text without context. With context it is
  // a versioned JSON envelope. JSON escaping preserves arbitrary document text.
  const content=context.length ? 'Context protocol v1\n'+JSON.stringify({request:input,additionalContext:context}) : input;
  return {model,stream,messages:[
    ...(system ? [{role:'system',content:system}] : []),
    ...memory,
    {role:'user',content}
  ]};
}
