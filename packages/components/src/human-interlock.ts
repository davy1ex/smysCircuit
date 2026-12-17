import {componentDoc} from './documentation.ts';
import {z} from 'zod';
import {humanModeSchema} from '@circuits/contracts';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {ComponentError} from '@circuits/component-sdk';

export const humanInterlock:ComponentDefinition={
  manifest:{
    typeId:'core.human-interlock',version:'1.0.0',label:'Human Interlock',category:'Human',
    documentation:componentDoc(['human','approval','review','response'],['Review a proposal or submit an independent answer.'],['A waiting run occupies the global execution slot.'],['Waits for an explicit durable operator action.']),description:'Pause execution for an explicit operator decision or answer',
    behavior:'human',capabilities:[],
    operator:[{id:'interaction',kind:'human'},{id:'status',kind:'status'}],
    inputs:[{id:'proposal',type:'text',required:true,description:'Proposal or question shown to the operator.'}],outputs:[{id:'approved',type:'text',description:'Approved, edited or submitted text.'}],
    defaults:{mode:'review'},fields:[{key:'mode',label:'Interaction mode',kind:'mode',options:['approval','review','response']}],
    configSchema:{type:'object',properties:{mode:{enum:['approval','review','response']}},required:['mode'],additionalProperties:false}
  },
  config:z.object({mode:humanModeSchema}).strict(),
  async execute(){throw new ComponentError('Human interaction is required');},
  async requestInteraction(ctx){
    const value=ctx.inputs.proposal?.[0];
    if(!value || value.type!=='text' || typeof value.value!=='string') throw new ComponentError('Expected text proposal');
    return {kind:'human',mode:humanModeSchema.parse(ctx.config.mode),value:structuredClone(value)};
  },
  async resume(_ctx,request,action){
    if(request.value.type!=='text' || typeof request.value.value!=='string') throw new ComponentError('Expected text proposal');
    if(request.mode==='response' && action.action==='submit') return {approved:{type:'text',value:action.value}};
    if(request.mode!=='response' && action.action==='approve') return {approved:{type:'text',value:request.value.value}};
    if(request.mode==='review' && action.action==='edit') return {approved:{type:'text',value:action.value}};
    throw new ComponentError('Action does not match interaction mode');
  }
};
