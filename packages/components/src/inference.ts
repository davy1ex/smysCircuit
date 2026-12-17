import {componentDoc} from './documentation.ts';
import {z} from 'zod';
import {SAMPLING_CONFIG,INFERENCE_OPTIONS,samplingConfigSchema,inferenceOptionsSchema,generationSchema,NUMBER,BOOLEAN,samplingFields} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition,ComponentContext} from '@circuits/component-sdk';

const samplingPorts=Object.keys(samplingFields).map(key=>({id:'param.'+key,field:'settings',key,type:NUMBER,description:'Overrides the '+key+' setting.',fallback:'Local setting'}));
const inferencePorts=[
  {id:'param.maxOutputTokens',field:'settings',key:'maxOutputTokens',type:NUMBER,description:'Overrides the output token limit.',fallback:'Local setting'},
  {id:'param.include_stop_str_in_output',field:'settings',key:'include_stop_str_in_output',type:BOOLEAN,description:'Overrides stop string inclusion.',fallback:'Local setting'}
];
function validatedSettings(ctx:ComponentContext,ports:typeof samplingPorts,schema:z.ZodType) {
  const result=schema.safeParse(settingsWithInputs(ctx,ports));
  if(!result.success) throw new ComponentError('Invalid connected parameter: '+result.error.issues.map(i=>i.path.join('.')+' '+i.message).join('; '));
  return result.data;
}
function settingsWithInputs(ctx:ComponentContext,ports:typeof samplingPorts) {
  const settings={...ctx.config.settings as Record<string,unknown>};
  for(const port of ports) {
    const input=ctx.inputs[port.id]?.[0];
    if(input) {
      if(input.type!==port.type) throw new Error('Invalid parameter input '+port.key);
      settings[port.key]=input.value;
    }
  }
  return settings;
}
export const samplingComponent:ComponentDefinition={
  manifest:{typeId:'core.sampling',version:'1.0.0',label:'Sampling Settings',category:'Configuration',
    documentation:componentDoc(['sampling','temperature','configuration'],['Connect Number to an exposed parameter and sampling to inference.'],['Provider support varies by dialect.']),description:'Builds reusable sampling parameters with optional typed overrides.',behavior:'pure',capabilities:[],inputs:[],
    operator:[{id:'settings',kind:'input',field:'settings',editor:'sampling'}],parameterPorts:samplingPorts,outputs:[{id:'sampling',type:SAMPLING_CONFIG,description:'Validated sampling settings.'}],defaults:{settings:{}},
    fields:[{key:'settings',label:'Sampling parameters',kind:'sampling'}],
    configSchema:{type:'object',properties:{settings:{type:'object'}},required:['settings'],additionalProperties:false}},
  config:z.object({settings:samplingConfigSchema}).strict(),
  async execute(ctx){return {sampling:{type:SAMPLING_CONFIG,value:validatedSettings(ctx,samplingPorts,samplingConfigSchema)}};}
};
export const inferenceSettingsComponent:ComponentDefinition={
  manifest:{typeId:'core.inference-settings',version:'1.0.0',label:'Inference Settings',category:'Configuration',
    documentation:componentDoc(['inference','options','configuration'],['Connect options to LLM Inference.'],['Provider support varies by dialect.']),description:'Builds output and reasoning options with optional typed overrides.',behavior:'pure',capabilities:[],inputs:[],
    operator:[{id:'settings',kind:'input',field:'settings',editor:'inference'}],parameterPorts:inferencePorts,outputs:[{id:'options',type:INFERENCE_OPTIONS,description:'Validated inference options.'}],defaults:{settings:{}},
    fields:[{key:'settings',label:'Inference options',kind:'inference'}],
    configSchema:{type:'object',properties:{settings:{type:'object'}},required:['settings'],additionalProperties:false}},
  config:z.object({settings:inferenceOptionsSchema}).strict(),
  async execute(ctx){return {options:{type:INFERENCE_OPTIONS,value:validatedSettings(ctx,inferencePorts,inferenceOptionsSchema)}};}
};
export const localGenerationSchema=generationSchema;
