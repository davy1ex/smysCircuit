import {z} from 'zod';
import {STRUCTURED,interactionSpecSchema,interactionResultSchema,validateChoice} from '@circuits/contracts';
import {ComponentError} from '@circuits/component-sdk';
import type {ComponentDefinition} from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export const adaptiveInteraction:ComponentDefinition={
  manifest:{typeId:'core.adaptive-interaction',version:'1.0.0',label:'Adaptive Interaction',category:'Human',
    description:'Presents a workflow-defined task and records an explicit action and its values.',
    behavior:'human',capabilities:[],operator:[{id:'interaction',kind:'human'},{id:'status',kind:'status'}],
    documentation:componentDoc(['human','interaction','actions','adaptive'],['Connect a structured interaction specification and optional task, feedback and state.'],
      ['Actions are validated against the pending specification. Closing a view leaves the request pending.'],['Persists the request and response locally; waits in the global run slot.']),
    inputs:[{id:'spec',type:STRUCTURED,required:true,description:'Interaction specification with actions and fields.'},
      {id:'task',type:'text',description:'Overrides the specification task.'},
      {id:'feedback',type:'text',description:'Overrides the latest feedback.'},
      {id:'state',type:STRUCTURED,description:'Explicit session state for display.'},
      {id:'context',type:'text',description:'Optional information shown in an expandable section.'}],
    outputs:[{id:'result',type:STRUCTURED,description:'Selected action, submitted values, optional text and runtime interaction identity.'}],
    defaults:{stateFields:'',progressField:'',progressTotal:8,progressLabel:'Progress'},fields:[
      {key:'stateFields',label:'Visible state fields (comma separated)',kind:'text'},
      {key:'progressField',label:'Progress field',kind:'text'},
      {key:'progressTotal',label:'Progress total',kind:'number',min:1,max:10000},
      {key:'progressLabel',label:'Progress label',kind:'text'}],configSchema:{type:'object',properties:{stateFields:{type:'string',maxLength:1000},
      progressField:{type:'string',maxLength:80},progressTotal:{type:'number',exclusiveMinimum:0,maximum:10000},
      progressLabel:{type:'string',maxLength:120}},additionalProperties:false}},
  config:z.object({stateFields:z.string().max(1000).default(''),progressField:z.string().max(80).default(''),
    progressTotal:z.number().finite().positive().max(10000).default(8),progressLabel:z.string().max(120).default('Progress')}).strict(),
  async execute(){throw new ComponentError('Human interaction is required');},
  async requestInteraction(ctx) {
    const raw=ctx.inputs.spec?.[0];
    if(raw?.type!==STRUCTURED) throw new ComponentError('Expected structured interaction specification');
    const spec=interactionSpecSchema.parse(raw.value);
    const task=ctx.inputs.task?.[0], feedback=ctx.inputs.feedback?.[0], state=ctx.inputs.state?.[0], context=ctx.inputs.context?.[0];
    if(context) {if(context.type!=='text' || typeof context.value!=='string') throw new ComponentError('Invalid context'); spec.context=context.value;}
    if(task) {if(task.type!=='text' || typeof task.value!=='string') throw new ComponentError('Invalid task'); spec.task=task.value;}
    if(feedback) {if(feedback.type!=='text' || typeof feedback.value!=='string') throw new ComponentError('Invalid feedback'); spec.feedback=feedback.value;}
    if(state) {
      if(state.type!==STRUCTURED || !state.value || typeof state.value!=='object' || Array.isArray(state.value)) throw new ComponentError('Invalid state');
      const data=state.value as Record<string,unknown>;
      const fields=String(ctx.config.stateFields ?? '').split(',').map(s=>s.trim()).filter(Boolean);
      const visible:Record<string,string|number|boolean|null>={};
      for(const field of fields) {
        if(!/^[A-Za-z][A-Za-z0-9_]{0,79}$/.test(field) || ['constructor','prototype'].includes(field)) throw new ComponentError('Invalid visible state field');
        const v=data[field];
        if(v===null || typeof v==='number' && Number.isFinite(v) || typeof v==='boolean' || typeof v==='string' && v.length<=2000) visible[field]=v as string|number|boolean|null;
      }
      spec.state=visible;
      const progress=data[String(ctx.config.progressField ?? '')];
      if(typeof progress==='number' && Number.isFinite(progress) && progress>=0)
        spec.progress={current:progress,total:Number(ctx.config.progressTotal ?? 8),label:String(ctx.config.progressLabel ?? 'Progress')};
    }
    const specification=interactionSpecSchema.parse(spec);
    return {kind:'human',mode:'response',value:{type:STRUCTURED,value:specification},specification};
  },
  async resume(ctx,request,action) {
    if(!request.specification || action.action!=='choose' || !ctx.interactionId || !validateChoice(request.specification,action))
      throw new ComponentError('Invalid interaction action');
    const result=interactionResultSchema.parse({action:action.id,values:action.values,
      text:action.values.text ?? '',interactionId:ctx.interactionId});
    return {result:{type:STRUCTURED,value:result}};
  }
};
