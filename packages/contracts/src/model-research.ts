import {z} from 'zod';
import {domainSchema,searchConfigSchema} from './research.ts';
import type {Dialect} from './inference.ts';

export const researchQuerySchema=z.object({
  query:z.string().min(1).max(1000),domain:domainSchema.optional(),
  after:z.iso.date().optional(),before:z.iso.date().optional()
}).strict().refine(v=>!v.after || !v.before || v.after<=v.before,'Invalid date range');
export const RESEARCH_QUERY='core.research-query@1.0.0';
export type ResearchQuery=z.infer<typeof researchQuerySchema>;
export const modelToolSchema=z.object({name:z.enum(['web_search','inspect_sources']),description:z.string().max(1000),
  parameters:z.record(z.string(),z.unknown())}).strict();
export type ModelTool=z.infer<typeof modelToolSchema>;
export const modelToolReplySchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('text'),text:z.string().max(200000)}).strict(),
  z.object({kind:z.literal('tool'),name:z.enum(['web_search','inspect_sources']),arguments:z.string().max(8192)}).strict()
]);
export function supportsModelTools(dialect?:Dialect) {return dialect==='lm-studio' || dialect==='openai';}
export function boundedResearchQuery(value:unknown,limits:{domain?:string;after?:string;before?:string;limit:number}) {
  const q=researchQuerySchema.parse(value);
  if(limits.domain && q.domain && q.domain.toLowerCase()!==limits.domain.toLowerCase()) throw new Error('Search domain exceeds the configured scope');
  if(limits.after && q.after && q.after<limits.after || limits.before && q.before && q.before>limits.before)
    throw new Error('Search dates exceed the configured scope');
  return searchConfigSchema.parse({...q,domain:limits.domain || q.domain,after:q.after || limits.after,before:q.before || limits.before,limit:limits.limit});
}
