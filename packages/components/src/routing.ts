import {BOOLEAN,STRUCTURED,contextSchema} from '@circuits/contracts';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {ComponentError} from '@circuits/component-sdk';
import {z} from 'zod';
import {componentDoc} from './documentation.ts';

const config=z.object({}).strict();
function routing(type:string,suffix:string):ComponentDefinition[] {
  const base={version:'1.0.0',category:'Control flow',behavior:'pure',capabilities:[],fields:[],defaults:{},configSchema:{type:'object',additionalProperties:false}} as const;
  const port=(id:string,t:string,required=true)=>({id,type:t,required,description:({data:'Value to route.',condition:'Boolean selecting the active branch.',true:'Value when the condition is true.',false:'Value when the condition is false.',first:'First mutually exclusive branch.',second:'Second mutually exclusive branch.',result:'The single active branch value.'} as Record<string,string>)[id] ?? id});
  return [{
    manifest:{...base,capabilities:[],fields:[],typeId:'core.route-'+suffix,label:'Conditional Route · '+suffix,
      description:'Emits data on the branch selected by a Boolean condition.',documentation:componentDoc(['if','branch','conditional','route'],['Connect a Boolean and data, then wire each branch.'],['Only the selected output is committed.']),
      inputs:[port('data',type),port('condition',BOOLEAN)],outputs:[port('true',type,false),port('false',type,false)]},
    config,async execute(ctx) {
      const condition=ctx.inputs.condition?.[0], data=ctx.inputs.data?.[0];
      if(condition?.type!==BOOLEAN || typeof condition.value!=='boolean' || data?.type!==type) throw new ComponentError('Invalid route input');
      if(type==='context' && !contextSchema.safeParse(data.value).success) throw new ComponentError('Invalid context');
      return {[condition.value?'true':'false']:{type,value:data.value}};
    }
  },{
    manifest:{...base,capabilities:[],fields:[],typeId:'core.merge-'+suffix,label:'Branch Merge · '+suffix,
      description:'Joins exactly one active branch.',inputPolicy:'one-active',
      documentation:componentDoc(['merge','join','branch'],['Connect mutually exclusive branch results.'],['Multiple active inputs fail. No active inputs leave the merge inactive.']),
      inputs:[port('first',type,false),port('second',type,false)],outputs:[port('result',type)]},
    config,async execute(ctx) {
      const values=Object.values(ctx.inputs).flat();
      if(values.length!==1 || values[0]?.type!==type) throw new ComponentError('Branch Merge requires exactly one active input');
      return {result:{type,value:values[0].value}};
    }
  }];
}
export const routingComponents=[...routing('text','text'),...routing(STRUCTURED,'structured'),...routing('context','context-branch')];
