import {modelResearchComponents} from './model-research.ts';
import {researchComponents} from './research.ts';
export * from './research.ts';
import {positionComparator} from './position-comparator.ts';
export * from './position-comparator.ts';
import {conversationComponents} from './conversation.ts';
export * from './conversation.ts';
import {profileAcquisitionComponents} from './profile-acquisition.ts';
export * from './profile-acquisition.ts';
import {markdownArtifactComponents} from './markdown-artifacts.ts';
import {knowledgeComponents} from './knowledge.ts';
export * from './knowledge.ts';
import {loopComponents} from './loop.ts';
export * from './loop.ts';
import {routingComponents} from './routing.ts';
export * from './routing.ts';
import {logicComponents} from './logic.ts';
export * from './logic.ts';
import {componentDoc} from './documentation.ts';
import { z } from 'zod';
import {samplingComponent,inferenceSettingsComponent} from './inference.ts';
export * from './inference.ts';
import {numberComponent,booleanComponent} from './primitives.ts';
export * from './primitives.ts';
import {humanInterlock} from './human-interlock.ts';
import {adaptiveInteraction} from './adaptive-interaction.ts';
import {adaptiveDataComponents} from './adaptive-data.ts';
export {adaptiveInteraction} from './adaptive-interaction.ts';
export * from './adaptive-data.ts';
export {humanInterlock} from './human-interlock.ts';
import { ComponentError, ComponentRegistry } from '@circuits/component-sdk';
import type { ComponentDefinition, ComponentContext } from '@circuits/component-sdk';
import { messagesSchema, contextConfigSchema, contextSchema, makeContextDocument, sensitivitySchema, serializeContext, SAMPLING_CONFIG, INFERENCE_OPTIONS, generationSchema, samplingConfigSchema, inferenceOptionsSchema,resolveResearchCitations } from '@circuits/contracts';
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
    documentation:componentDoc(['text','source','input'],['Provide a task to LLM Inference.'],['Text is stored in the workflow.']), description: 'Editable text source', behavior: 'pure', inputs: [], outputs: [{ id: 'text', type: 'text', description:'The configured text.' }],
    defaults: { text: '' }, fields: [{ key: 'text', label: 'Text', kind: 'text', multiline: true }],
    operator:[{id:'text',kind:'input',field:'text',defaultExposure:true},{id:'result',kind:'result',port:'text',direction:'output',defaultExposure:true},{id:'status',kind:'status'}],
    configSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 200000 } }, required: ['text'], additionalProperties: false } },
  config: textConfig,
  async execute(ctx) { return { text: { type: 'text', value: ctx.config.text } }; }
};
export const llmComponent: ComponentDefinition = {
  manifest: { ...base, presentation:{fields:{
    profileAlias:{level:'essential',order:0},systemPrompt:{level:'essential',order:1},
    sampling:{level:'advanced',group:'Sampling',order:2},options:{level:'advanced',group:'Generation and reasoning',order:3}
  }}, typeId: 'core.llm', presetFields:['systemPrompt','sampling','options'], label: 'LLM Inference', category: 'Models',
    documentation:componentDoc(['model','inference','llm'],['Connect Text Input to input and select a provider.'],['Requires a configured trusted provider.'],['Sends connected inputs to the selected provider.']), description: 'Generates a response using a configured provider and explicitly connected inputs.', behavior: 'inference', capabilities: ['llm'],
    inputs: [{ id: 'input', type: 'text', required: true, description:'User input for the model request.' },{id:'system',type:'text',description:'Overrides the inline system instructions.',fallback:'Inline system instructions'},{id:'context',type:'context',multiple:true,description:'Ordered documents included in the request.'},{id:'memory',type:'messages',description:'Explicit messages included before the user input.'},{id:'model',type:'model-ref',description:'Overrides the locally selected provider.',fallback:'Inline provider selection'},{id:'sampling',type:SAMPLING_CONFIG,description:'Sampling parameters for the request.',fallback:'Local settings and provider defaults'},{id:'options',type:INFERENCE_OPTIONS,description:'Output and reasoning options.',fallback:'Local settings and provider defaults'}], outputs: [{ id: 'response', type: 'text', description:'Committed model response.' }],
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
    return { response: { type: 'text', value:resolveResearchCitations(value,context) } };
  }
};
export const markdownComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.markdown', label: 'Markdown Viewer', category: 'Outputs',
    documentation:componentDoc(['markdown','output','viewer'],['Connect an inference response to display it.'],['Displays text locally.']), description: 'Display committed Markdown locally', renderer: 'markdown', behavior: 'sink', inputs: [{ id: 'text', type: 'text', required: true, description:'Markdown text to display.' }], outputs: [],
    defaults: {}, operator:[{id:'text',kind:'result',port:'text',direction:'input'},{id:'status',kind:'status'}], configSchema: { type: 'object', properties: {}, additionalProperties: false } },
  config: emptyConfig,
  async execute(ctx) { textInput(ctx, 'text'); return {}; }
};
export function createRegistry() {
  const registry = new ComponentRegistry().register(positionComparator).register(textComponent).register(llmComponent).register(markdownComponent).register(humanInterlock).register(adaptiveInteraction).register(numberComponent).register(booleanComponent).register(samplingComponent).register(inferenceSettingsComponent);
  for (const component of  [...modelResearchComponents,...researchComponents,...markdownArtifactComponents,...conversationComponents,...profileAcquisitionComponents,...knowledgeComponents,...contextComponents,...logicComponents,...routingComponents,...loopComponents,...adaptiveDataComponents]) registry.register(component);
  return registry;
}

function sourceDescription(typeId:string) {
  return ({'core.prompt':'Provides reusable system instructions as explicit text.',
    'core.provider':'Provides a local provider reference without contacting it.',
    'core.memory':'Provides explicitly authored user and assistant messages.'} as Record<string,string>)[typeId] ?? 'Provides an explicit source.';
}
function sourceDocumentation(typeId:string) {
  const details:Record<string,[string[],string[],string[]]>={
    'core.prompt':[['system','prompt','instructions'],['Connect to the system input of LLM Inference.'],['Instructions are included in exported workflows.']],
    'core.provider':[['model','provider','reference'],['Connect to the model input of LLM Inference.'],['Provider bindings are local to the workspace.']],
    'core.memory':[['messages','memory','conversation'],['Connect authored messages to the memory input.'],['No conversation history is included automatically.']]
  };
  const [tags,examples,limits]=details[typeId] ?? [[],[],['Source configuration is stored in the workflow.']];
  return componentDoc(tags,examples,limits);
}
function source(typeId:string,label:string,port:string,type:'text'|'context'|'messages'|'model-ref',key:string,
  schema:z.ZodType<unknown>,initial:unknown,kind:'text'|'json'|'provider'='text'):ComponentDefinition {
  const config=z.object({[key]:schema}).strict() as z.ZodType<Record<string,unknown>>;
  return {
    manifest:{...base,typeId,label,category:'Sources',documentation:sourceDocumentation(typeId),description:sourceDescription(typeId),behavior:'pure',
      inputs:[],outputs:[{id:port,type,description:'Configured '+label+' value.'}],defaults:{[key]:initial},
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
    manifest:{...base,typeId:'core.context',label:'Context',category:'Sources',documentation:componentDoc(['context','documents','source'],['Provide ordered documents to an inference context input.'],['Private documents require transfer approval for external providers.']),description:'Ordered editable context documents',behavior:'pure',
      inputs:[],outputs:[{id:'context',type:'context',description:'Resolved ordered documents with content hashes.'}],defaults:{documents:[{sourceId:'document-1',label:'Text 1',text:'',sensitivity:'normal'}]},
      operator:[{id:'documents',kind:'input',field:'documents',editor:'documents'},{id:'status',kind:'status'}],
      fields:[{key:'documents',label:'Documents',kind:'documents'}],configSchema:{type:'object',properties:{documents:{type:'array'}},required:['documents'],additionalProperties:false}},
    config:contextConfigSchema,
    async execute(ctx) {return {context:{type:'context',value:await Promise.all(contextConfigSchema.parse(ctx.config).documents.map(makeContextDocument))}};}
  },
  source('core.memory','Explicit Messages','messages','messages','messages',messagesSchema,[] as ExplicitMessage[],'json'),
  {
    manifest:{...base,typeId:'core.join-text',label:'Join Text',category:'Adapters',documentation:componentDoc(['join','text','adapter'],['Join several text branches before viewing.'],['Preserves wire order.']),description:'Join texts in wire order with a blank line',behavior:'pure',
      inputs:[{id:'items',type:'text',required:true,multiple:true,description:'Text values joined in wire order.'}],outputs:[{id:'text',type:'text',description:'Text produced by this adapter.'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
    config:emptyConfig,
    async execute(ctx) {
      const items=(ctx.inputs.items ?? []).map(v=>{if(v.type!=='text' || typeof v.value!=='string') throw new ComponentError('Expected text'); return v.value;});
      return {text:{type:'text',value:items.join('\n\n')}};
    }
  },
  {
    manifest:{...base,typeId:'core.context-from-text',label:'Context From Text',category:'Adapters',documentation:componentDoc(['context','text','adapter'],['Wrap a task as a labeled context document.'],['Private sensitivity is preserved.']),description:'Convert explicit text to context',behavior:'pure',
      inputs:[{id:'text',type:'text',required:true,description:'Text to wrap as a context document.'}],outputs:[{id:'context',type:'context',description:'Resolved ordered documents with content hashes.'}],defaults:{label:'Text',sensitivity:'normal'},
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
    manifest:{...base,typeId:'core.merge-context',label:'Merge Context',category:'Adapters',documentation:componentDoc(['context','merge','adapter'],['Combine document sources in wire order.'],['Duplicate documents are retained.']),description:'Combine ordered context collections without deduplication',behavior:'pure',orderedInputs:true,
      inputs:[{id:'items',type:'context',multiple:true,description:'Context collections combined in wire order.'}],outputs:[{id:'context',type:'context',description:'Resolved ordered documents with content hashes.'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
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
    manifest:{...base,typeId:'core.context-to-text',label:'Context to Text',category:'Adapters',documentation:componentDoc(['context','text','serialize'],['Inspect resolved context as text.'],['Serialization includes document contents.']),description:'Serialize resolved documents as readable JSON',behavior:'pure',
      inputs:[{id:'context',type:'context',required:true,description:'Resolved documents to serialize.'}],outputs:[{id:'text',type:'text',description:'Text produced by this adapter.'}],defaults:{},configSchema:{type:'object',additionalProperties:false}},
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
