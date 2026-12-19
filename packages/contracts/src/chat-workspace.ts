import {z} from 'zod';
import type {ConversationState} from './conversation.ts';

const ref=z.string().min(1).max(200);
export const chatMaterialSourceSchema=z.object({chatId:ref,runId:ref.optional(),eventId:ref}).strict();
export type ChatMaterialSource=z.infer<typeof chatMaterialSourceSchema>;
export type ChatOrigin={eventId:string;sources:ChatMaterialSource[]};
export type ChatWorkspaceInfo={
  parent?:{chatId:string;name:string;runId?:string;eventId:string;sequence?:number};
  origins:ChatOrigin[];
};
export type ResponseEvidence={model:string;reported:boolean;elapsedMs?:number;generationMs?:number;outputTokens?:number;tokensPerSecond?:number};
export type ChatMaterial=ChatWorkspaceInfo & {state:ConversationState;privateState:boolean;pendingIds:string[];responses?:Record<string,ResponseEvidence>};
export const chatCreateSchema=z.object({
  sourceRunId:ref.optional(),mode:z.enum(['branch','transfer']),eventIds:z.array(ref).min(1).max(1000),
  edits:z.record(ref,z.string().min(1).max(200000)).optional(),
  summary:z.string().min(1).max(200000).optional(),includeOriginals:z.boolean().optional()
}).strict();
export const chatReturnSchema=z.object({sourceRunId:ref.optional(),eventId:ref,text:z.string().min(1).max(200000)}).strict();
