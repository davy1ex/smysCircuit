import {z} from 'zod';
import {samplingConfigSchema,inferenceOptionsSchema} from './data.ts';
import type {SamplingConfig,InferenceOptions} from './data.ts';

export const dialectSchema=z.enum(['generic','openai','lm-studio','vllm']);
export type Dialect=z.infer<typeof dialectSchema>;
export const generationSchema=z.object({
  sampling:samplingConfigSchema.optional(), options:inferenceOptionsSchema.optional()
}).strict();
export type Generation=z.infer<typeof generationSchema>;
export type GenerationKey=keyof SamplingConfig|keyof InferenceOptions;
export type GenerationResolution={
  requested:Generation; effective:Generation; sources:Record<string,string>;
  apiFields:Record<string,unknown>; warnings:string[];
};
type Parameter={field:string; kind:'number'|'integer'|'strings'|'enum'|'boolean'; min?:number; max?:number; values?:string[]; note?:string};
const common:Record<GenerationKey,Parameter>={
  temperature:{field:'temperature',kind:'number',min:0,max:2},top_p:{field:'top_p',kind:'number',min:0,max:1},
  top_k:{field:'top_k',kind:'integer',min:1,max:2147483647},min_p:{field:'min_p',kind:'number',min:0,max:1},
  seed:{field:'seed',kind:'integer',min:0,max:2147483647},frequency_penalty:{field:'frequency_penalty',kind:'number',min:-2,max:2},
  presence_penalty:{field:'presence_penalty',kind:'number',min:-2,max:2},repetition_penalty:{field:'repetition_penalty',kind:'number',min:0,max:10},
  include_stop_str_in_output:{field:'include_stop_str_in_output',kind:'boolean'},
  maxOutputTokens:{field:'max_tokens',kind:'integer',min:1,max:131072},stop:{field:'stop',kind:'strings'},reasoning_effort:{field:'reasoning_effort',kind:'enum',values:['low','medium','high']}
};
export function providerCapabilities(dialect:Dialect,reasoningModel=false) {
  const keys:GenerationKey[]=['temperature','top_p','seed','frequency_penalty','presence_penalty','maxOutputTokens','stop'];
  if(dialect==='lm-studio') keys.push('top_k','repetition_penalty');
  if(dialect==='vllm') keys.push('top_k','min_p','repetition_penalty','include_stop_str_in_output');
  if(dialect==='openai') keys.push('reasoning_effort');
  const fields:Partial<Record<GenerationKey,Parameter>>={};
  for(const key of keys) {
    if(reasoningModel && dialect==='openai' && ['temperature','top_p','frequency_penalty','presence_penalty','stop'].includes(key)) continue;
    fields[key]={...common[key]};
  }
  if(dialect==='openai' && fields.maxOutputTokens) fields.maxOutputTokens.field='max_completion_tokens';
  if(dialect==='lm-studio' && fields.repetition_penalty) fields.repetition_penalty.field='repeat_penalty';
  return {dialect,fields, warnings:[
    dialect==='generic'?'Generic compatibility is assumed. Verify the server supports each transmitted field.':
      'Documented API fields do not guarantee model support or application.',
    ...(reasoningModel && dialect==='openai'?['Conservative reasoning model policy excludes sampling and stop.']:[])
  ]};
}
export function resolveGeneration(input:{
  dialect:Dialect; reasoningModel?:boolean; legacyMax?:number; defaults?:Generation; profile?:Generation; local?:Generation; connected?:Generation
}):GenerationResolution {
  const caps=providerCapabilities(input.dialect,input.reasoningModel);
  const effective:Generation={sampling:{},options:{}};
  const sources:Record<string,string>={};
  function apply(g:Generation|undefined,source:string) {
    if(!g) return;
    const valid=generationSchema.parse(g);
    for(const group of ['sampling','options'] as const) {
      for(const [key,value] of Object.entries(valid[group] ?? {})) {
        if(value===undefined) continue;
        if(!caps.fields[key as GenerationKey]) throw new Error('Parameter '+key+' is unsupported for '+input.dialect+' profile. Remove it or select a compatible profile.');
        Object.assign(effective[group]!,{[key]:value});sources[key]=source;
      }
    }
  }
  const warnings=[...caps.warnings];
  if(input.defaults) {
    const compatible:Generation={sampling:{},options:{}};
    const defaults=generationSchema.parse(input.defaults);
    for(const group of ['sampling','options'] as const) for(const [key,value] of Object.entries(defaults[group] ?? {})) {
      if(caps.fields[key as GenerationKey]) Object.assign(compatible[group]!,{[key]:value});
      else warnings.push('Application default '+key+' is unsupported by this profile and was omitted.');
    }
    apply(compatible,'application default');
  }
  apply(input.legacyMax===undefined?undefined:{options:{maxOutputTokens:input.legacyMax}},'profile output limit');
  apply(input.profile,'provider profile');apply(input.local,'local');apply(input.connected,'connected');
  if(input.legacyMax!==undefined && effective.options?.maxOutputTokens!==undefined &&
    effective.options.maxOutputTokens>input.legacyMax) throw new Error('Maximum output tokens exceeds the provider profile limit of '+input.legacyMax);
  const apiFields:Record<string,unknown>={};
  for(const [key,value] of Object.entries({...effective.sampling,...effective.options})) {
    const cap=caps.fields[key as GenerationKey]!;
    apiFields[cap.field]=value;
  }
  const requested:Generation={
    sampling:{...input.local?.sampling,...input.connected?.sampling},
    options:{...input.local?.options,...input.connected?.options}
  };
  return {requested,effective,sources,apiFields,warnings};
}
