import {z} from 'zod';

export const participantIdSchema=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/)
  .refine(v=>!['constructor','prototype','__proto__'].includes(v));
export const conversationParticipantSchema=z.object({id:participantIdSchema,name:z.string().min(1).max(120),kind:z.enum(['human','model'])}).strict();
export const conversationEventSchema=z.object({
  id:z.string().min(1).max(200),sequence:z.number().int().positive(),turn:z.number().int().positive(),
  sender:participantIdSchema,recipients:z.array(participantIdSchema).max(20),content:z.string().min(1).max(200000),
  contextExcluded:z.literal(true).optional(),
  source:z.object({artifactId:z.string().min(1).max(200),nodeId:z.string().max(200),invocationId:z.string().max(200).optional()}).strict()
}).strict();
export const conversationStateSchema=z.object({
  version:z.literal(1),participants:z.array(conversationParticipantSchema).min(1).max(20),
  events:z.array(conversationEventSchema).max(1000),ended:z.boolean()
}).strict().superRefine((s,ctx)=>{
  const ids=new Set(s.participants.map(p=>p.id)), events=new Set<string>(), artifacts=new Set<string>();
  if(ids.size!==s.participants.length) ctx.addIssue({code:'custom',message:'Duplicate participant'});
  for(const [i,e] of s.events.entries()) {
    if(e.sequence!==i+1 || !ids.has(e.sender) || e.recipients.some(r=>!ids.has(r) || r===e.sender) ||
      new Set(e.recipients).size!==e.recipients.length || events.has(e.id) || artifacts.has(e.source.artifactId))
      ctx.addIssue({code:'custom',message:'Invalid conversation event order, identity or delivery'});
    events.add(e.id);artifacts.add(e.source.artifactId);
  }
});
export type ConversationState=z.infer<typeof conversationStateSchema>;
export type ConversationEvent=z.infer<typeof conversationEventSchema>;
// Ephemeral presentation data. This type is excluded from persisted run evidence.
export type LiveReasoning={runId:string;attemptId:string;nodeId:string;text:string};
export type LiveReasonings=Record<string,LiveReasoning>;

export function serializeConversationEvent(state:ConversationState,event:ConversationEvent):string {
  return 'Conversation message v1\n'+JSON.stringify({
    senderId:event.sender,senderName:state.participants.find(p=>p.id===event.sender)!.name,content:event.content
  });
}
