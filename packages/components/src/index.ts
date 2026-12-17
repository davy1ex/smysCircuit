import { z } from 'zod';
import {samplingComponent,inferenceSettingsComponent} from './inference.ts';
export * from './inference.ts';
import {numberComponent,booleanComponent} from './primitives.ts';
export * from './primitives.ts';
import {humanInterlock} from './human-interlock.ts';
export {humanInterlock} from './human-interlock.ts';
import { ComponentError, ComponentRegistry } from '@circuits/component-sdk';
import type { ComponentDefinition, ComponentContext } from '@circuits/component-sdk';
import { messagesSchema, contextConfigSchema, contextSchema, makeContextDocument, sensitivitySchema, serializeContext, SAMPLING_CONFIG, INFERENCE_OPTIONS, generationSchema, samplingConfigSchema, inferenceOptionsSchema } from '@circuits/contracts';
import type { Manifest, ExplicitMessage } from '@circuits/contracts';

const textConfig = z.object({ text: z.string().max(200_000) }).strict();
const llmConfig = z.object({
  modelMode: z.literal('inline'), profileAlias: z.string().max(80),
  systemMode: z.literal('inline'), systemPrompt: z.string().max(50_000), sampling:samplingConfigSchema.optional(), options:inferenceOptionsSchema.optional()
}).strict();
const emptyConfig = z.object({}).strict();
const base = { version: '1.0.0', capabilities: [], fields: [] } satisfies Partial<Manifest>;
function textInput(ctx: ComponentContext, port: string): string {
  const value = ctx.inputs[port]?.[0];
  if (!value || value.type !== 'text' || typeof value.value !== 'string') throw new ComponentError('Expected text on ' + port);
  return value.value;
}
export const textComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.text', label: 'Text Input', category: 'Sources',
    description: 'Editable text source', behavior: 'pure', inputs: [], outputs: [{ id: 'text', type: 'text' }],
    defaults: { text: '' }, fields: [{ key: 'text', label: 'Text', kind: 'text', multiline: true }],
    operator:[{id:'text',kind:'input',field:'text',defaultExposure:true},{id:'result',kind:'result',port:'text',direction:'output',defaultExposure:true},{id:'status',kind:'status'}],
    configSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 200000 } }, required: ['text'], additionalProperties: false } },
  config: textConfig,
  async execute(ctx) { return { text: { type: 'text', value: ctx.config.text } }; }
};
export const llmComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.llm', label: 'LLM Inference', category: 'Models',
    description: 'Explicit inference through a local provider profile', behavior: 'inference', capabilities: ['llm'],
    inputs: [{ id: 'input', type: 'text', required: true },{id:'system',type:'text'},{id:'context',type:'context',multiple:true},{id:'memory',type:'messages'},{id:'model',type:'model-ref'},{id:'sampling',type:SAMPLING_CONFIG},{id:'options',type:INFERENCE_OPTIONS}], outputs: [{ id: 'response', type: 'text' }],
    defaults: { modelMode: 'inline', profileAlias: '', systemMode: 'inline', systemPrompt: '' },
    fields: [{ key: 'profileAlias', label: 'Provider', kind: 'provider', overriddenBy:'model' }, { key: 'systemPrompt', label: 'System instructions', kind: 'text', multiline: true, overriddenBy:'system',maxLength:50000 },{key:'sampling',label:'Sampling parameters',kind:'sampling',overriddenBy:'sampling'},{key:'options',label:'Inference options',kind:'inference',overriddenBy:'options'}],
    operator:[{id:'system',kind:'input',field:'systemPrompt'},{id:'response',kind:'result',port:'response',direction:'output',defaultExposure:true},{id:'status',kind:'status'}],
    configSchema: { type: 'object', properties: { modelMode: { const: 'inline' }, profileAlias: { type: 'string' }, systemMode: { const: 'inline' }, systemPrompt: { type: 'string' } }, required: ['modelMode','profileAlias','systemMode','systemPrompt'], additionalProperties: false } },
  config: llmConfig,
  async execute(ctx) {
    if (!ctx.services.infer) throw new ComponentError('Inference capability unavailable');
    const system = ctx.inputs.system ? textInput(ctx,'system') : String(ctx.config.systemPrompt);
    const model = ctx.inputs.model?.[0];
    if (model && (model.type!=='model-ref' || typeof model.value!=='string')) throw new ComponentError('Invalid model reference');
    const memory = ctx.inputs.memory ? messagesSchema.parse(ctx.inputs.memory[0]?.value) : [];
    const context = (ctx.inputs.context ?? []).flatMap(v=>{
      if(v.type!=='context') throw new ComponentError('Invalid context');
      return contextSchema.parse(v.value);
    });
    const sampling=ctx.inputs.sampling?.[0], options=ctx.inputs.options?.[0];
    if(sampling && sampling.type!==SAMPLING_CONFIG || options && options.type!==INFERENCE_OPTIONS) throw new ComponentError('Invalid generation configuration');
    const localGeneration=generationSchema.parse({sampling:ctx.config.sampling,options:ctx.config.options});
    const connectedGeneration=generationSchema.parse({
      ...(sampling ? {sampling:samplingConfigSchema.parse(sampling.value)} : {}),
      ...(options ? {options:inferenceOptionsSchema.parse(options.value)} : {})
    });
    const value = await ctx.services.infer({ profileAlias: model ? String(model.value) : String(ctx.config.profileAlias), system, input: textInput(ctx, 'input'),
      ...(ctx.config.sampling!==undefined || ctx.config.options!==undefined ? {localGeneration} : {}),
      ...(sampling || options ? {connectedGeneration} : {}), ...(context.length ? {context} : {}), ...(memory.length ? {memory} : {}) });
    return { response: { type: 'text', value } };
  }
};
export const markdownComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.markdown', label: 'Markdown Viewer', category: 'Outputs',
    description: 'Display committed Markdown locally', renderer: 'markdown', behavior: 'sink', inputs: [{ id: 'text', type: 'text', required: true }], outputs: [],
    defaults: {}, operator:[{id:'text',kind:'result',port:'text',direction:'input'},{id:'status',kind:'status'}], configSchema: { type: 'object', properties: {}, additionalProperties: false } },
  config: emptyConfig,
  async execute(ctx) { textInput(ctx, 'text'); return {}; }
};
export function createRegistry() {
  const registry = new ComponentRegistry().register(textComponent).register(llmComponent).register(markdownComponent).register(humanInterlock).register(numberComponent).register(booleanComponent).register(samplingComponent).register(inferenceSettingsComponent);
  for (const component of contextComponents) registry.register(component);
  return registry;
}

function source(typeId:string,label:string,port:string,type:'text'|'context'|'messages'|'model-ref',key:string,
  schema:z.ZodType<unknown>,initial:unknown,kind:'text'|'json'|'provider'='text'):ComponentDefinition {
  const config=z.object({[key]:schema}).strict() as z.ZodType<Record<string,unknown>>;
  return {
    manifest:{...base,typeId,label,category:'Sources',description:label+' explicit source',behavior:'pure',
      inputs:[],outputs:[{id:port,type}],defaults:{[key]:initial},
      ...(kind==='text' ? {operator:[{id:'text',kind:'input' as const,field:key},{id:'result',kind:'result' as const,port,direction:'output' as const},{id:'status',kind:'status' as const}]} : {}),
      fields:[{key,label:kind==='provider'?'Provider':label,kind,multiline:kind==='text',...(kind==='text'?{maxLength:50000}:{})}],
      configSchema:{type:'object',additionalProperties:false,properties:{[key]:kind==='json'?{type:'array'}:{type:'string'}},required:[key]}},
    config,
    async execute(ctx) { return {[port]:{type,value:ctx.config[key]}}; }
  };
}
export const contextComponents:ComponentDefinition[] = [
  source('core.prompt','System Prompt','text','text','text',z.string().max(50000),''),
  source('core.provider','Model Provider','model','model-ref','profileAlias',z.string().max(80),'','provider'),
  {
    manifest:{...base,typeId:'core.context',label:'Context',category:'Sources',description:'Ordered editable context documents',behavior:'pure',
      inputs:[],outputs:[{id:'context',type:'context'}],defaults:{documents:[{sourceId:'document-1',label:'Text 1',text:'',sensitivity:'normal'}]},
      operator:[{id:'documents',kind:'input',field:'documents',editor:'documents'},{id:'status',kind:'status'}],
      fields:[{key:'documents',label:'Documents',kind:'documents'}],configSchema:{type:'object',properties:{documents:{type:'array'}},required:['documents'],additionalProperties:false}},
    config:contextConfigSchema,
    async execute(ctx) {return {context:{type:'context',value:await Promise.all(contextConfigSchema.parse(ctx.config).documents.map(makeContextDocument))}};}
  },
  source('core.memory','Explicit Messages','messages','messages','messages',messagesSchema,[] as ExplicitMessage[],'json'),
  {
    manifest:{...base,typeId:'core.join-text',label:'Join Text',category:'Adapters',description:'Join texts in wire order with a blank line',behavior:'pure',
      inputs:[{id:'items',type:'text',required:true,multiple:true}],outputs:[{id:'text',type:'text'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
    config:emptyConfig,
    async execute(ctx) {
      const items=(ctx.inputs.items ?? []).map(v=>{if(v.type!=='text' || typeof v.value!=='string') throw new ComponentError('Expected text'); return v.value;});
      return {text:{type:'text',value:items.join('\n\n')}};
    }
  },
  {
    manifest:{...base,typeId:'core.context-from-text',label:'Context From Text',category:'Adapters',description:'Convert explicit text to context',behavior:'pure',
      inputs:[{id:'text',type:'text',required:true}],outputs:[{id:'context',type:'context'}],defaults:{label:'Text',sensitivity:'normal'},
      fields:[{key:'label',label:'Document label',kind:'text'},{key:'sensitivity',label:'Sensitivity',kind:'sensitivity'}],
      configSchema:{type:'object',properties:{label:{type:'string'},sensitivity:{enum:['normal','private']}},additionalProperties:false}},
    config:z.object({label:z.string().min(1).max(200).default('Text'),sensitivity:sensitivitySchema.default('normal')}).strict(),
    async execute(ctx) {
      const input=ctx.inputs.text?.[0];
      const sensitivity=input?.metadata?.sensitivity==='private' ? 'private' : sensitivitySchema.parse(ctx.config.sensitivity ?? 'normal');
      const doc=await makeContextDocument({sourceId:'text:'+(input?.source?.nodeId ?? ctx.nodeId ?? 'input'),
        label:String(ctx.config.label ?? 'Text'),text:textInput(ctx,'text'),sensitivity});
      return {context:{type:'context',value:[doc]}};
    }
  },
  {
    manifest:{...base,typeId:'core.merge-context',label:'Merge Context',category:'Adapters',description:'Combine ordered context collections without deduplication',behavior:'pure',orderedInputs:true,
      inputs:[{id:'items',type:'context',multiple:true}],outputs:[{id:'context',type:'context'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
    config:emptyConfig,
    async execute(ctx) {
      const value=(ctx.inputs.items ?? []).flatMap(v=>{
        if(v.type!=='context') throw new ComponentError('Expected context');
        return contextSchema.parse(v.value);
      });
      return {context:{type:'context',value}};
    }
  },
  {
    manifest:{...base,typeId:'core.context-to-text',label:'Context to Text',category:'Adapters',description:'Serialize resolved documents as readable JSON',behavior:'pure',
      inputs:[{id:'context',type:'context',required:true}],outputs:[{id:'text',type:'text'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
    config:emptyConfig,
    async execute(ctx) {
      const v=ctx.inputs.context?.[0];
      if(v?.type!=='context') throw new ComponentError('Expected context');
      return {text:{type:'text',value:serializeContext(contextSchema.parse(v.value))}};
    }
  }
];
contextComponents[0]!.manifest.promptField='text';
contextComponents.find(c=>c.manifest.typeId==='core.memory')!.manifest.operator=[
  {id:'messages',kind:'input',field:'messages',editor:'messages'},{id:'status',kind:'status'}
];
