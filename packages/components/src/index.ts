import { z } from 'zod';
import { ComponentError, ComponentRegistry } from '@circuits/component-sdk';
import type { ComponentDefinition, ComponentContext } from '@circuits/component-sdk';
import { messagesSchema } from '@circuits/contracts';
import type { Manifest, ExplicitMessage } from '@circuits/contracts';

const textConfig = z.object({ text: z.string().max(200_000) }).strict();
const llmConfig = z.object({
  modelMode: z.literal('inline'), profileAlias: z.string().max(80),
  systemMode: z.literal('inline'), systemPrompt: z.string().max(50_000)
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
    configSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 200000 } }, required: ['text'], additionalProperties: false } },
  config: textConfig,
  async execute(ctx) { return { text: { type: 'text', value: ctx.config.text } }; }
};
export const llmComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.llm', label: 'LLM Inference', category: 'Models',
    description: 'Explicit inference through a local provider profile', behavior: 'inference', capabilities: ['llm'],
    inputs: [{ id: 'input', type: 'text', required: true },{id:'system',type:'text'},{id:'context',type:'context',multiple:true},{id:'memory',type:'messages'},{id:'model',type:'model-ref'}], outputs: [{ id: 'response', type: 'text' }],
    defaults: { modelMode: 'inline', profileAlias: '', systemMode: 'inline', systemPrompt: '' },
    fields: [{ key: 'profileAlias', label: 'Provider', kind: 'provider', overriddenBy:'model' }, { key: 'systemPrompt', label: 'System instructions', kind: 'text', multiline: true, overriddenBy:'system' }],
    configSchema: { type: 'object', properties: { modelMode: { const: 'inline' }, profileAlias: { type: 'string' }, systemMode: { const: 'inline' }, systemPrompt: { type: 'string' } }, required: ['modelMode','profileAlias','systemMode','systemPrompt'], additionalProperties: false } },
  config: llmConfig,
  async execute(ctx) {
    if (!ctx.services.infer) throw new ComponentError('Inference capability unavailable');
    const system = ctx.inputs.system ? textInput(ctx,'system') : String(ctx.config.systemPrompt);
    const model = ctx.inputs.model?.[0];
    if (model && (model.type!=='model-ref' || typeof model.value!=='string')) throw new ComponentError('Invalid model reference');
    const memory = ctx.inputs.memory ? messagesSchema.parse(ctx.inputs.memory[0]?.value) : [];
    const context = (ctx.inputs.context ?? []).map(v=>{
      if(v.type!=='context' || typeof v.value!=='string') throw new ComponentError('Invalid context');
      return v.value;
    });
    const value = await ctx.services.infer({ profileAlias: model ? String(model.value) : String(ctx.config.profileAlias), system, input: textInput(ctx, 'input'), ...(context.length ? {context} : {}), ...(memory.length ? {memory} : {}) });
    return { response: { type: 'text', value } };
  }
};
export const markdownComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.markdown', label: 'Markdown Viewer', category: 'Outputs',
    description: 'Display committed Markdown locally', renderer: 'markdown', behavior: 'sink', inputs: [{ id: 'text', type: 'text', required: true }], outputs: [],
    defaults: {}, configSchema: { type: 'object', properties: {}, additionalProperties: false } },
  config: emptyConfig,
  async execute(ctx) { textInput(ctx, 'text'); return {}; }
};
export function createRegistry() {
  const registry = new ComponentRegistry().register(textComponent).register(llmComponent).register(markdownComponent);
  for (const component of contextComponents) registry.register(component);
  return registry;
}

function source(typeId:string,label:string,port:string,type:'text'|'context'|'messages'|'model-ref',key:string,
  schema:z.ZodType<unknown>,initial:unknown,kind:'text'|'json'|'provider'='text'):ComponentDefinition {
  const config=z.object({[key]:schema}).strict() as z.ZodType<Record<string,unknown>>;
  return {
    manifest:{...base,typeId,label,category:'Sources',description:label+' explicit source',behavior:'pure',
      inputs:[],outputs:[{id:port,type}],defaults:{[key]:initial},
      fields:[{key,label:kind==='provider'?'Provider':label,kind,multiline:kind==='text'}],
      configSchema:{type:'object',additionalProperties:false,properties:{[key]:kind==='json'?{type:'array'}:{type:'string'}},required:[key]}},
    config,
    async execute(ctx) { return {[port]:{type,value:ctx.config[key]}}; }
  };
}
export const contextComponents:ComponentDefinition[] = [
  source('core.prompt','System Prompt','text','text','text',z.string().max(50000),''),
  source('core.provider','Model Provider','model','model-ref','profileAlias',z.string().max(80),'','provider'),
  source('core.context','Context','context','context','text',z.string().max(200000),''),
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
      inputs:[{id:'text',type:'text',required:true}],outputs:[{id:'context',type:'context'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
    config:emptyConfig,
    async execute(ctx) {return {context:{type:'context',value:textInput(ctx,'text')}};}
  }
];
contextComponents[0]!.manifest.promptField='text';
