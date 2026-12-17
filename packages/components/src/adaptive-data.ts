import {z} from 'zod';
import {BOOLEAN,STRUCTURED,structuredJsonSchema} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

const base={version:'1.0.0',category:'Data',behavior:'pure',capabilities:[],defaults:{},fields:[],configSchema:{type:'object',additionalProperties:false}} as const;
const field=z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/).refine(k=>!['constructor','prototype','__proto__'].includes(k));
const scalar=z.union([z.string().max(200000),z.number().finite(),z.boolean(),z.null()]);
const source=z.enum(['state','event','patch','match']);
const reference=z.object({source,field:field.optional()}).strict();
const predicate=reference.extend({equals:scalar}).strict();
const rule=z.discriminatedUnion('op',[
  z.object({op:z.literal('set'),field,value:scalar.optional(),from:reference.optional(),when:z.array(predicate).max(8).optional()}).strict()
    .refine(r=>(r.value!==undefined)!==(r.from!==undefined),'Set requires one value or reference'),
  z.object({op:z.literal('increment'),field,when:z.array(predicate).max(8).optional()}).strict()
]);
// A discriminated union cannot contain a refined object in older Zod versions.
const rulesSchema=z.array(rule).max(64);
function value(ctx:Parameters<ComponentDefinition['execute']>[0],port:string,type:string):unknown {
  const v=ctx.inputs[port]?.[0];
  if(v?.type!==type) throw new ComponentError('Expected '+type+' on '+port);
  return v.value;
}
export const structuredToText:ComponentDefinition={
  manifest:{...base,capabilities:[],typeId:'core.structured-to-text',label:'Structured to Text',
    description:'Serialize an explicit structured value as JSON text.',
    documentation:componentDoc(['json','serialize','text'],['Connect state to an explicit model request. Optionally omit display-only fields.'],['Omission applies to top-level object fields only.']),
    fields:[{key:'omit',label:'Omit fields (comma separated)',kind:'text'}],configSchema:{type:'object',properties:{omit:{type:'string'}},additionalProperties:false},
    inputs:[{id:'data',type:STRUCTURED,required:true,description:'Value to serialize.'}],outputs:[{id:'text',type:'text',description:'Indented JSON text.'}]},
  config:z.object({omit:z.string().max(1000).optional()}).strict(),async execute(ctx){
    const data=value(ctx,'data',STRUCTURED),keys=String(ctx.config.omit ?? '').split(',').map(s=>s.trim()).filter(Boolean);
    if(keys.length && (!data || typeof data!=='object' || Array.isArray(data))) throw new ComponentError('Expected object for field omission');
    const result=keys.length?Object.fromEntries(Object.entries(data as object).filter(([k])=>!keys.includes(k))):data;
    return {text:{type:'text',value:JSON.stringify(result,null,2)}};
  }
};
export const textEquals:ComponentDefinition={
  manifest:{...base,capabilities:[],typeId:'core.text-equals',label:'Text Equals',
    description:'Compare text to a configured exact value.',documentation:componentDoc(['text','compare','condition'],['Compare an action identifier to a configured value.'],['Comparison is case sensitive.']),
    inputs:[{id:'text',type:'text',required:true,description:'Text to compare.'}],outputs:[{id:'matches',type:BOOLEAN,description:'Exact equality result.'}],
    defaults:{equals:''},fields:[{key:'equals',label:'Equals',kind:'text'}],configSchema:{type:'object'}},
  config:z.object({equals:z.string().max(2000)}).strict(),async execute(ctx){return {matches:{type:BOOLEAN,value:value(ctx,'text','text')===ctx.config.equals}};}
};
export const objectUpdate:ComponentDefinition={
  manifest:{...base,capabilities:[],typeId:'core.object-update',label:'Object Update',
    description:'Apply ordered, explicitly configured scalar updates to a structured object.',
    documentation:componentDoc(['json','state','update','counter'],['Increment a counter when an event action equals submit.'],['Only top-level scalar fields are updated. Rules run in order.']),
    inputs:[{id:'state',type:STRUCTURED,required:true,description:'Base object copied before updates.'},
      {id:'event',type:STRUCTURED,description:'Optional event object for references and conditions.'},
      {id:'patch',type:STRUCTURED,description:'Optional result object for references and conditions.'},
      {id:'match',type:BOOLEAN,description:'Optional Boolean condition value.'}],
    outputs:[{id:'result',type:STRUCTURED,description:'Updated object.'}],defaults:{rules:'[]'},
    fields:[{key:'rules',label:'Update rules (JSON)',kind:'text',multiline:true}],configSchema:{type:'object'}},
  config:z.object({rules:z.string().max(40000)}).strict().refine(c=>{try{return rulesSchema.safeParse(JSON.parse(c.rules)).success;}catch{return false;}},'Invalid update rules'),
  async execute(ctx) {
    const object=(v:unknown):Record<string,unknown>=>{
      if(!v || typeof v!=='object' || Array.isArray(v)) throw new ComponentError('Expected object');
      return v as Record<string,unknown>;
    };
    const state={...object(value(ctx,'state',STRUCTURED))};
    const sources:Record<z.infer<typeof source>,unknown>={state,
      event:ctx.inputs.event?object(value(ctx,'event',STRUCTURED)):undefined,
      patch:ctx.inputs.patch?object(value(ctx,'patch',STRUCTURED)):undefined,
      match:ctx.inputs.match?value(ctx,'match',BOOLEAN):undefined};
    const read=(r:z.infer<typeof reference>)=>r.field===undefined?sources[r.source]:
      sources[r.source] && typeof sources[r.source]==='object' && Object.hasOwn(sources[r.source] as object,r.field)
        ? (sources[r.source] as Record<string,unknown>)[r.field]:undefined;
    for(const rule of rulesSchema.parse(JSON.parse(String(ctx.config.rules)))) {
      if(rule.when?.some(p=>read(p)!==p.equals)) continue;
      if(rule.op==='increment') {
        const previous=state[rule.field];
        if(typeof previous!=='number' || !Number.isFinite(previous+1)) throw new ComponentError('Expected numeric counter '+rule.field);
        state[rule.field]=previous+1;
      } else {
        const next=rule.from?read(rule.from):rule.value;
        if(!scalar.safeParse(next).success) throw new ComponentError('Expected scalar update '+rule.field);
        state[rule.field]=next;
      }
    }
    structuredJsonSchema.parse(state);
    return {result:{type:STRUCTURED,value:state}};
  }
};
export const adaptiveDataComponents=[structuredToText,textEquals,objectUpdate];
