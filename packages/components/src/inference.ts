import {z} from 'zod';
import {SAMPLING_CONFIG,INFERENCE_OPTIONS,samplingConfigSchema,inferenceOptionsSchema,generationSchema} from '@circuits/contracts';
import type {ComponentDefinition} from '@circuits/component-sdk';

export const samplingComponent:ComponentDefinition={
  manifest:{typeId:'core.sampling',version:'1.0.0',label:'Sampling Settings',category:'Configuration',
    description:'Explicit optional sampling parameters',behavior:'pure',capabilities:[],inputs:[],
    outputs:[{id:'sampling',type:SAMPLING_CONFIG}],defaults:{settings:{}},
    fields:[{key:'settings',label:'Sampling parameters',kind:'sampling'}],
    configSchema:{type:'object',properties:{settings:{type:'object'}},required:['settings'],additionalProperties:false}},
  config:z.object({settings:samplingConfigSchema}).strict(),
  async execute(ctx){return {sampling:{type:SAMPLING_CONFIG,value:samplingConfigSchema.parse(ctx.config.settings)}};}
};
export const inferenceSettingsComponent:ComponentDefinition={
  manifest:{typeId:'core.inference-settings',version:'1.0.0',label:'Inference Settings',category:'Configuration',
    description:'Output and reasoning options',behavior:'pure',capabilities:[],inputs:[],
    outputs:[{id:'options',type:INFERENCE_OPTIONS}],defaults:{settings:{}},
    fields:[{key:'settings',label:'Inference options',kind:'inference'}],
    configSchema:{type:'object',properties:{settings:{type:'object'}},required:['settings'],additionalProperties:false}},
  config:z.object({settings:inferenceOptionsSchema}).strict(),
  async execute(ctx){return {options:{type:INFERENCE_OPTIONS,value:inferenceOptionsSchema.parse(ctx.config.settings)}};}
};
export const localGenerationSchema=generationSchema;
