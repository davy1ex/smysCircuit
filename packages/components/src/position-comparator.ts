import {z} from 'zod';
import {BOOLEAN,STRUCTURED} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export const positionSchema=z.object({position:z.enum(['support','oppose','conditional','undetermined'])}).strict();
const port=(id:string,type:string,description:string)=>({id,type,description});
export const positionComparator:ComponentDefinition={
  manifest:{
    typeId:'community.position-comparator',version:'1.0.0',label:'Position Comparator',
    category:'Community',description:'The Flip-Flop Detector / Переобувометр compares two explicit positions.',
    behavior:'pure',capabilities:[],fields:[],defaults:{},
    inputs:['a','b'].map(id=>({...port(id,STRUCTURED,'Object containing a position enum.'),required:true})),
    outputs:[port('positions',STRUCTURED,'Original positions A and B.'),port('classification','text','Comparison classification.'),
      port('reversal',BOOLEAN,'True only for support versus oppose.'),port('result','text','Readable comparison.')],
    configSchema:{type:'object',additionalProperties:false},presentation:{accent:'violet'},
    documentation:componentDoc(['position','flip-flop','compare','community'],['Connect two structured objects with a position field.'],
      ['Does not measure truthfulness, objectivity or intellectual quality. Conditional and undetermined positions are never categorical reversals.'])
  },
  config:z.object({}).strict(),
  async execute(ctx) {
    function read(id:string) {
      const v=ctx.inputs[id]?.[0];
      const parsed=positionSchema.safeParse(v?.value);
      if(v?.type!==STRUCTURED || !parsed.success) throw new ComponentError('Invalid position on '+id+': expected an object with position support, oppose, conditional or undetermined');
      return parsed.data.position;
    }
    const a=read('a'),b=read('b');
    const reversal=(a==='support' && b==='oppose') || (a==='oppose' && b==='support');
    const categorical=(a==='support' || a==='oppose') && (b==='support' || b==='oppose');
    const classification=reversal?'categorical reversal':categorical?'categorical agreement':a===b?'same noncategorical position':'noncategorical difference';
    return {positions:{type:STRUCTURED,value:{a,b}},classification:{type:'text',value:classification},
      reversal:{type:BOOLEAN,value:reversal},result:{type:'text',value:'Position A: '+a+'\nPosition B: '+b+'\nComparison: '+classification+'.'}};
  }
};
