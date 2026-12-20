import { z } from 'zod';
import {structuredJsonSchema} from './structured.ts';
import {knowledgeProvenanceSchema} from './knowledge.ts';
import {searchResultSchema,researchResultSchema} from './research.ts';
import {researchQuerySchema} from './model-research.ts';

export const sensitivitySchema = z.enum(['normal','private']);
export type Sensitivity = z.infer<typeof sensitivitySchema>;
export const contextConfigDocumentSchema = z.object({
  sourceId:z.string().min(1).max(256), label:z.string().max(200),
  text:z.string().max(200000), sensitivity:sensitivitySchema
}).strict();
export const contextDocumentSchema = contextConfigDocumentSchema.extend({contentHash:z.string().regex(/^[a-f0-9]{64}$/),provenance:knowledgeProvenanceSchema.optional()}).strict();
export const contextSchema = z.array(contextDocumentSchema).max(200);
export type ContextDocument = z.infer<typeof contextDocumentSchema>;
export type Context = ContextDocument[];
export type ContextConfigDocument = z.infer<typeof contextConfigDocumentSchema>;
export const contextConfigSchema = z.object({documents:z.array(contextConfigDocumentSchema).max(200)}).strict()
  .refine(v=>new Set(v.documents.map(d=>d.sourceId)).size===v.documents.length,'Document source IDs must be unique within a source');

// Existing v1 wire identifiers remain stable. New types use namespace.name@semver.
export type DataTypeDefinition = {
  id:string; version:string; wireId:string; name:string; description:string;
  schema:z.ZodType; serialization:'json'; connectionKind:'value'|'resource'|'control';
  compatibility:'exact'; presentation?:{label?:string};
};
export type DataTypeDescriptor = Omit<DataTypeDefinition,'schema'> & {schema:Record<string,unknown>};
export function compatibleTypes(a:Pick<DataTypeDefinition,'wireId'|'connectionKind'|'compatibility'>|undefined,b:Pick<DataTypeDefinition,'wireId'|'connectionKind'|'compatibility'>|undefined) {
  return !!a && !!b && a.wireId===b.wireId && a.connectionKind===b.connectionKind && a.compatibility==='exact' && b.compatibility==='exact';
}
export class DataTypeRegistry {
  private entries=new Map<string,DataTypeDefinition>();
  register(def:DataTypeDefinition):this {
    if (!/^[a-z][a-z0-9-]*\.[a-z][a-z0-9.-]*$/.test(def.id) || !/^\d+\.\d+\.\d+$/.test(def.version))
      throw new Error('Invalid data type identity');
    if (def.wireId!==def.id+'@'+def.version && !(def.id==='core.'+def.wireId && def.version==='1.0.0' && ['text','context','messages','model-ref','json','task'].includes(def.wireId)))
      throw new Error('Invalid data type wire ID');
    if(this.entries.has(def.wireId)) throw new Error('Duplicate data type: '+def.wireId);
    this.entries.set(def.wireId,def); return this;
  }
  get(id:string) {return this.entries.get(id);}
  compatible(source:string,target:string) {
    const a=this.get(source), b=this.get(target);
    return compatibleTypes(a,b);
  }
  validate(id:string,value:unknown) {return this.get(id)?.schema.safeParse(value).success ?? false;}
  catalog():DataTypeDescriptor[] {
    return [...this.entries.values()].map(({schema,...rest})=>({...rest,schema:z.toJSONSchema(schema) as Record<string,unknown>}));
  }
}
export const NUMBER='core.number@1.0.0', BOOLEAN='core.boolean@1.0.0',
  SAMPLING_CONFIG='core.sampling-config@1.0.0', INFERENCE_OPTIONS='core.inference-options@1.0.0';
export const numberSchema = z.number().finite();
export const booleanSchema = z.boolean();
// Deliberately bounded application ranges. Provider validation can narrow them.
export const samplingFields = {
  temperature:numberSchema.min(0).max(2), top_p:numberSchema.min(0).max(1),
  top_k:numberSchema.int().min(1).max(2147483647), min_p:numberSchema.min(0).max(1),
  seed:numberSchema.int().min(0).max(2147483647),
  frequency_penalty:numberSchema.min(-2).max(2), presence_penalty:numberSchema.min(-2).max(2),
  repetition_penalty:numberSchema.positive().max(10)
};
export const samplingConfigSchema=z.object(samplingFields).partial().strict();
export const inferenceOptionsSchema=z.object({
  maxOutputTokens:numberSchema.int().min(1).max(131072).optional(),
  stop:z.array(z.string().min(1).max(200)).min(1).max(4).optional(),
  reasoning_effort:z.enum(['low','medium','high']).optional(),
  include_stop_str_in_output:z.boolean().optional()
}).strict();
export type SamplingConfig=z.infer<typeof samplingConfigSchema>;
export type InferenceOptions=z.infer<typeof inferenceOptionsSchema>;

export const explicitMessagesSchema = z.array(z.object({role:z.enum(['user','assistant']),content:z.string().max(200000)}).strict()).max(1000);
export function createDataTypeRegistry() {
  const r=new DataTypeRegistry();
  for(const [wireId,name,description,schema] of [
    ['text','Text','UTF-8 textual content',z.string().max(262144)],
    ['context','Context','Ordered resolved textual documents',contextSchema],
    ['messages','Messages','Explicit user and assistant conversation history',explicitMessagesSchema],
    ['model-ref','Model reference','Local symbolic provider alias',z.string().max(200)],
    ['json','JSON','Structured JSON value',z.json()],
    ['task','Task','Reserved structured task',z.object({}).catchall(z.json())]
  ] as const) r.register({id:'core.'+wireId,version:'1.0.0',wireId,name,description,schema,serialization:'json',connectionKind:'value',compatibility:'exact'});
  for(const [id,name,description,schema] of [
    ['core.structured-json','Structured JSON','Bounded JSON with explicit schema validation at producers',structuredJsonSchema],
    ['core.research-query','Research query','Model-proposed search query and filters',researchQuerySchema],
    ['core.web-search-result','Web search results','Search query, filters and attributed snippets',searchResultSchema],
    ['core.research-result','Research results','Search results and source reading outcomes',researchResultSchema],
    ['core.number','Number','Finite numeric value',numberSchema],
    ['core.boolean','Boolean','Explicit true or false',booleanSchema],
    ['core.sampling-config','Sampling configuration','Optional sampling parameters',samplingConfigSchema],
    ['core.inference-options','Inference options','Optional generation controls',inferenceOptionsSchema]
  ] as const) r.register({id,version:'1.0.0',wireId:id+'@1.0.0',name,description,schema,serialization:'json',connectionKind:'value',compatibility:'exact',presentation:{label:name}});
  return r;
}
export async function makeContextDocument(doc:ContextConfigDocument):Promise<ContextDocument> {
  const parsed=contextConfigDocumentSchema.parse(doc);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(parsed.text));
  const contentHash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  return {...parsed,contentHash};
}
export function migrateContextConfig(config:Record<string,unknown>,nodeId:string):Record<string,unknown> {
  if(typeof config.text!=='string' || Object.keys(config).length!==1) return config;
  return {documents:[{sourceId:'legacy:'+nodeId,label:'Context',text:config.text,sensitivity:'normal'}]};
}
export function serializeContext(context:Context):string {
  return JSON.stringify(contextSchema.parse(context),null,2);
}

export const numberConfig=z.object({
  value:numberSchema, min:numberSchema.optional(), max:numberSchema.optional(),
  step:numberSchema.positive().optional(), slider:z.boolean().optional()
}).strict().superRefine((v,ctx)=>{
  if(v.min!==undefined && v.max!==undefined && v.min>v.max) ctx.addIssue({code:'custom',message:'Minimum exceeds maximum'});
  if(v.min!==undefined && v.value<v.min || v.max!==undefined && v.value>v.max) ctx.addIssue({code:'custom',message:'Value is outside bounds'});
  if(v.slider && (v.min===undefined || v.max===undefined || v.min===v.max)) ctx.addIssue({code:'custom',message:'Slider requires distinct bounds'});
});
