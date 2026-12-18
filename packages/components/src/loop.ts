import {NUMBER,STRUCTURED,structuredJsonSchema} from '@circuits/contracts';
import {z} from 'zod';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export const structuredValue:ComponentDefinition={
  manifest:{typeId:'core.structured-value',version:'1.0.0',label:'Structured Value',category:'Sources',behavior:'pure',capabilities:[],
    description:'Provides an explicitly configured JSON value.',documentation:componentDoc(['json','state','source'],['Initialize a loop with a JSON object.'],['Values are stored in the workflow.','An optional private sensitivity marks the output as private for downstream authorization.']),
    inputs:[],outputs:[{id:'value',type:STRUCTURED,description:'Configured bounded JSON value.'}],defaults:{value:'{}'},
    fields:[{key:'value',label:'JSON value',kind:'text',multiline:true}],configSchema:{type:'object'}},
  config:z.object({value:z.string().max(200000),sensitivity:z.enum(['normal','private']).optional()}).strict().refine(v=>{try{return structuredJsonSchema.safeParse(JSON.parse(v.value)).success;}catch{return false;}}),
  async execute(ctx){return {value:{type:STRUCTURED,value:JSON.parse(String(ctx.config.value)),...(ctx.config.sensitivity==='private'?{metadata:{sensitivity:'private' as const,derivedFrom:[]}}:{})}};}
};
export const loopState:ComponentDefinition={
  manifest:{typeId:'core.loop-state',version:'1.0.0',label:'Loop State',category:'Control flow',behavior:'pure',capabilities:[],loopState:true,
    description:'Exposes initial or explicitly carried state and the current iteration.',
    documentation:componentDoc(['loop','iteration','state','feedback'],['Place inside a bounded loop and connect its initial state.'],['Requires a loop scope. Iteration numbering starts at one.']),
    inputs:[{id:'initial',type:STRUCTURED,required:true,description:'Initial state, replaced by the declared feedback on later iterations.'}],
    outputs:[{id:'state',type:STRUCTURED,description:'State for this iteration.'},{id:'index',type:NUMBER,description:'One-based iteration number.'},{id:'indexText',type:'text',description:'Iteration number as text.'}],
    defaults:{},fields:[],configSchema:{type:'object',additionalProperties:false}},
  config:z.object({}).strict(),
  async execute(ctx) {
    const initial=ctx.inputs.initial?.[0];
    if(!ctx.iteration || initial?.type!==STRUCTURED) throw new ComponentError('Loop State requires a bounded loop');
    return {state:{type:STRUCTURED,value:initial.value},index:{type:NUMBER,value:ctx.iteration},indexText:{type:'text',value:'Attempt '+ctx.iteration}};
  }
};
export const loopComponents=[structuredValue,loopState];
