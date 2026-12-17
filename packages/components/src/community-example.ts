// Reviewed source example. Registration is explicit at application composition time.
import { z } from 'zod';
import { makeContextDocument, contextConfigSchema, contextSchema } from '@circuits/contracts';
import type { ComponentRegistry } from '@circuits/component-sdk';
import {componentDoc} from './documentation.ts';

export function registerCommunityExample(registry:ComponentRegistry) {
  const count=z.object({documents:z.number().int().nonnegative()}).strict();
  const wireId='community.document-count@1.0.0';
  registry.types.register({id:'community.document-count',version:'1.0.0',wireId,name:'Document count',
    description:'Number of documents in a context collection',schema:count,serialization:'json',connectionKind:'value',compatibility:'exact'});
  const base={version:'1.0.0',category:'Community',capabilities:[],behavior:'pure',fields:[],
    configSchema:{type:'object',additionalProperties:false},defaults:{},
    documentation:componentDoc(['community','context'],['See the reviewed source extension example.'],['Requires manual source registration.'])} as const;
  const empty=z.object({}).strict();
  registry.register({
    manifest:{...base,capabilities:[],fields:[],typeId:'community.context-count',label:'Count context documents',
      description:'Count documents without changing them',inputs:[{id:'context',type:'context',required:true}],outputs:[{id:'count',type:wireId}]},
    config:empty,
    async execute(ctx) {
      const docs=contextSchema.parse(ctx.inputs.context?.[0]?.value);
      return {count:{type:wireId,value:{documents:docs.length}}};
    }
  });
  registry.register({
    manifest:{...base,capabilities:[],fields:[],typeId:'community.count-label',label:'Count label',
      description:'Render a document count',inputs:[{id:'count',type:wireId,required:true}],outputs:[{id:'text',type:'text'}]},
    config:empty,
    async execute(ctx) {
      const v=count.parse(ctx.inputs.count?.[0]?.value);
      return {text:{type:'text',value:String(v.documents)+' documents'}};
    }
  });
  registry.register({
    manifest:{...base,capabilities:[],fields:[{key:'documents',label:'Documents',kind:'documents'}],
      defaults:{documents:[]},typeId:'community.context-source',label:'Community context',
      description:'Produce explicit context documents',inputs:[],outputs:[{id:'context',type:'context'}]},
    config:contextConfigSchema,
    async execute(ctx) {
      return {context:{type:'context',value:await Promise.all(contextConfigSchema.parse(ctx.config).documents.map(makeContextDocument))}};
    }
  });
  return registry;
}
