import {z} from 'zod';
import {BOOLEAN,NUMBER,STRUCTURED,jsonShapeSchema,structuredJsonSchema,validateShape} from '@circuits/contracts';
import type {JsonShape,Manifest} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition,ComponentContext} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

const base={version:'1.0.0',category:'Logic',behavior:'pure',capabilities:[],fields:[],defaults:{}} satisfies Partial<Manifest>;
const descriptions:Record<string,string>={
  input:'User request sent to the model.',context:'Explicit reference documents for the request.',
  result:'Validated result of the operation.',data:'Structured object from which to extract a field.',
  value:'Extracted field as structured JSON.',boolean:'Extracted field when configured as Boolean.',
  number:'Extracted field when configured as a number.',text:'Extracted field when configured as text.',
  left:'First operand.',right:'Second operand. NOT uses only the first operand.',
  answer:'Human answer beginning with a numeric value.',expected:'Expected numeric answer.',
  matches:'Whether the leading numeric answer matches the expected value.'
};
const port=(id:string,type:string,required=true)=>({id,type,required,description:descriptions[id] ?? id});
function input(ctx:ComponentContext,id:string,type:string) {
  const v=ctx.inputs[id]?.[0];
  if(!v || v.type!==type) throw new ComponentError('Expected '+type+' on '+id);
  return v.value;
}
const sample:JsonShape={type:'object',properties:{correct:{type:'boolean'},feedback:{type:'string'}},required:['correct','feedback'],additionalProperties:false};
const schemaText=JSON.stringify(sample,null,2);
function parseSchema(text:unknown):JsonShape {
  try {return jsonShapeSchema.parse(JSON.parse(String(text)));} catch {throw new ComponentError('Invalid supported JSON schema');}
}
export const structuredInference:ComponentDefinition={
  manifest:{...base,typeId:'core.structured-llm',presetFields:['systemPrompt','schema','mode'],label:'Structured Inference',category:'Models',behavior:'inference',capabilities:['llm'],
    description:'Requests JSON and validates the response against a declared schema.',
    documentation:componentDoc(['json','schema','model','structured'],['Declare an object schema and connect a text request.'],['Invalid responses fail without retry. Native mode requires an OpenAI dialect provider.'],['Sends input to the selected provider.']),
    inputs:[port('input','text'),{...port('context','context',false),multiple:true}],outputs:[port('result',STRUCTURED)],
    defaults:{profileAlias:'',systemPrompt:'',schema:schemaText,mode:'local'},
    fields:[{key:'profileAlias',label:'Provider',kind:'provider'},{key:'systemPrompt',label:'System instructions',kind:'text',multiline:true},
      {key:'schema',label:'JSON schema',kind:'text',multiline:true},{key:'mode',label:'Output mechanism',kind:'mode',options:['local','native']}],
    configSchema:{type:'object',properties:{profileAlias:{type:'string'},systemPrompt:{type:'string'},schema:{type:'string'},mode:{enum:['local','native']}},required:['profileAlias','systemPrompt','schema','mode'],additionalProperties:false}},
  config:z.object({profileAlias:z.string().max(80),systemPrompt:z.string().max(50000),schema:z.string().max(20000),mode:z.enum(['local','native'])}).strict()
    .refine(v=>{try {parseSchema(v.schema);return true;} catch {return false;}},'Invalid supported schema'),
  async execute(ctx) {
    if(!ctx.services.infer) throw new ComponentError('Inference unavailable');
    const schema=parseSchema(ctx.config.schema);
    const context=(ctx.inputs.context ?? []).flatMap(v=>{if(v.type!=='context') throw new ComponentError('Invalid context');return z.array(z.any()).parse(v.value);});
    const raw=await ctx.services.infer({profileAlias:String(ctx.config.profileAlias),system:String(ctx.config.systemPrompt),input:String(input(ctx,'input','text')),
      structured:{schema,mode:ctx.config.mode as 'local'|'native'},...(context.length?{context}:{})});
    let value:unknown;
    try {value=JSON.parse(raw);} catch {throw new ComponentError('Structured output validation failed: malformed JSON');}
    if(!structuredJsonSchema.safeParse(value).success) throw new ComponentError('Structured output exceeds supported bounds');
    const errors=validateShape(schema,value);
    if(errors.length) throw new ComponentError('Structured output validation failed: '+errors.slice(0,10).join('; '));
    return {result:{type:STRUCTURED,value}};
  }
};
export const fieldExtractor:ComponentDefinition={
  manifest:{...base,typeId:'core.field-extractor',label:'Field Extractor',description:'Extracts a named field with an explicit type check.',
    documentation:componentDoc(['json','field','extract'],['Extract a Boolean evaluation field.'],['Missing fields and mismatched types fail.']),
    inputs:[port('data',STRUCTURED)],outputs:[port('value',STRUCTURED),port('boolean',BOOLEAN,false),port('number',NUMBER,false),port('text','text',false)],
    defaults:{field:'correct',type:'boolean'},fields:[{key:'field',label:'Field name',kind:'text'},{key:'type',label:'Expected type',kind:'mode',options:['boolean','number','text','json']}],
    configSchema:{type:'object',properties:{field:{type:'string'},type:{enum:['boolean','number','text','json']}},required:['field','type'],additionalProperties:false}},
  config:z.object({field:z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/),type:z.enum(['boolean','number','text','json'])}).strict(),
  async execute(ctx) {
    const data=input(ctx,'data',STRUCTURED);
    const key=String(ctx.config.field), type=ctx.config.type;
    if(!data || typeof data!=='object' || Array.isArray(data) || !Object.hasOwn(data,key)) throw new ComponentError('Missing field '+key);
    const value=(data as Record<string,unknown>)[key];
    if(type==='boolean' && typeof value!=='boolean' || type==='number' && (typeof value!=='number' || !Number.isFinite(value)) || type==='text' && typeof value!=='string') throw new ComponentError('Field type mismatch: '+key);
    const out:Record<string,{type:string;value:unknown}>={value:{type:STRUCTURED,value}};
    if(type==='boolean') out.boolean={type:BOOLEAN,value};
    if(type==='number') out.number={type:NUMBER,value};
    if(type==='text') out.text={type:'text',value};
    return out;
  }
};
export const comparator:ComponentDefinition={
  manifest:{...base,typeId:'core.compare',label:'Comparator',description:'Compares two finite numbers using an explicit comparison operation.',
    documentation:componentDoc(['compare','number','condition'],['Compare an attempt index with a limit.'],['Both operands must be numbers. No coercion.']),
    inputs:[port('left',NUMBER),port('right',NUMBER)],outputs:[port('result',BOOLEAN)],defaults:{operation:'equal'},
    fields:[{key:'operation',label:'Operation',kind:'mode',options:['equal','not-equal','greater','less','greater-or-equal','less-or-equal']}],configSchema:{type:'object'}},
  config:z.object({operation:z.enum(['equal','not-equal','greater','less','greater-or-equal','less-or-equal'])}).strict(),
  async execute(ctx) {
    const a=Number(input(ctx,'left',NUMBER)), b=Number(input(ctx,'right',NUMBER));
    const results:Record<string,boolean>={equal:a===b,'not-equal':a!==b,greater:a>b,less:a<b,'greater-or-equal':a>=b,'less-or-equal':a<=b};
    return {result:{type:BOOLEAN,value:results[String(ctx.config.operation)]}};
  }
};
export const booleanLogic:ComponentDefinition={
  manifest:{...base,typeId:'core.boolean-logic',label:'Boolean Logic',description:'Combines explicit Boolean values.',
    documentation:componentDoc(['boolean','and','or','not'],['Use NOT to invert a condition.'],['Inputs must be Boolean values.']),
    inputs:[port('left',BOOLEAN),port('right',BOOLEAN,false)],outputs:[port('result',BOOLEAN)],defaults:{operation:'and'},
    fields:[{key:'operation',label:'Operation',kind:'mode',options:['and','or','not']}],configSchema:{type:'object'}},
  config:z.object({operation:z.enum(['and','or','not'])}).strict(),
  async execute(ctx) {
    const a=input(ctx,'left',BOOLEAN) as boolean;
    const b=ctx.config.operation==='not'?false:input(ctx,'right',BOOLEAN) as boolean;
    return {result:{type:BOOLEAN,value:ctx.config.operation==='not'?!a:ctx.config.operation==='and'?a&&b:a||b}};
  }
};
// Outputs depend on the selected field type. Other declared outputs are intentionally absent.
export const logicComponents=[structuredInference,fieldExtractor,comparator,booleanLogic];

export const numericAnswerCheck:ComponentDefinition={
  manifest:{...base,typeId:'core.numeric-answer-check',label:'Numeric Answer Check',
    description:'Checks a leading numeric answer against an explicit expected number.',
    documentation:componentDoc(['numeric','answer','verify'],['Check a response beginning with 5 or x = 5.'],['Only a leading number or x = number is recognized. Reasoning needs separate evaluation.']),
    inputs:[port('answer','text'),port('expected',NUMBER)],outputs:[port('matches',BOOLEAN)],configSchema:{type:'object',additionalProperties:false}},
  config:z.object({}).strict(),
  async execute(ctx) {
    const answer=input(ctx,'answer','text') as string;
    const expected=input(ctx,'expected',NUMBER) as number;
    const match=/^\s*(?:x\s*=\s*)?([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?=$|[\s,.;:])/i.exec(answer);
    return {matches:{type:BOOLEAN,value:!!match && Number.isFinite(Number(match[1])) && Number(match[1])===expected}};
  }
};
logicComponents.push(numericAnswerCheck);
