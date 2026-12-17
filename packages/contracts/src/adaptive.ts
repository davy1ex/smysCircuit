import {z} from 'zod';

const key=z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/).refine(k=>!['constructor','prototype','__proto__'].includes(k));
const short=z.string().max(2000);
export const interactionFieldSchema=z.object({
  id:key,label:z.string().min(1).max(120),required:z.boolean().default(false),
  options:z.array(z.object({id:key,label:z.string().min(1).max(120)}).strict()).min(1).max(20).optional(),
  placeholder:z.string().max(200).optional(),maxLength:z.number().int().min(1).max(200000).default(20000)
}).strict();
export const interactionActionSchema=z.object({
  id:key,label:z.string().min(1).max(120),description:short.optional(),enabled:z.boolean().default(true),
  requiredFields:z.array(key).max(20).default([]),presentation:z.enum(['primary','secondary','danger']).default('secondary')
}).strict();
export const interactionSpecSchema=z.object({
  presentation:z.enum(['conversation']).optional(),title:z.string().min(1).max(200),instructions:short.optional(),task:z.string().min(1).max(200000),
  showCancel:z.boolean().optional(),
  context:z.string().max(200000).optional(),feedback:z.string().max(200000).optional(),
  progress:z.object({current:z.number().finite().min(0),total:z.number().finite().positive(),label:z.string().max(120).optional()}).strict().optional(),
  state:z.record(z.string().max(80),z.union([z.string().max(2000),z.number().finite(),z.boolean(),z.null()])).optional(),
  fields:z.array(interactionFieldSchema).max(20).default([]),
  actions:z.array(interactionActionSchema).min(1).max(20)
}).strict().superRefine((s,ctx)=>{
  const fields=new Set(s.fields.map(f=>f.id));
  if(fields.size!==s.fields.length || new Set(s.actions.map(a=>a.id)).size!==s.actions.length)
    ctx.addIssue({code:'custom',message:'Field and action IDs must be unique'});
  if(!s.actions.some(a=>a.enabled)) ctx.addIssue({code:'custom',message:'At least one action must be enabled'});
  for(const a of s.actions) if(new Set(a.requiredFields).size!==a.requiredFields.length || a.requiredFields.some(f=>!fields.has(f)))
    ctx.addIssue({code:'custom',message:'Action references an unknown or duplicate field'});
});
export type InteractionSpec=z.output<typeof interactionSpecSchema>;
export const choiceActionSchema=z.object({action:z.literal('choose'),id:key,values:z.record(key,z.string().max(200000))}).strict();
export const interactionResultSchema=z.object({
  action:key,values:z.record(key,z.string().max(200000)),text:z.string().max(200000).optional(),interactionId:z.string().min(1).max(200)
}).strict();
export function validateChoice(spec:InteractionSpec,choice:z.infer<typeof choiceActionSchema>):boolean {
  const action=spec.actions.find(a=>a.id===choice.id && a.enabled);
  if(!action) return false;
  const fields=new Map(spec.fields.map(f=>[f.id,f]));
  for(const [id,value] of Object.entries(choice.values)) {
    const field=fields.get(id);
    if(field?.options) {
      let selected:unknown;
      try {selected=JSON.parse(value);} catch {return false;}
      if(!Array.isArray(selected) || selected.some(v=>typeof v!=='string' || !field.options!.some(o=>o.id===v)) ||
        new Set(selected).size!==selected.length || field.required && !selected.length) return false;
    }
  }
  if(Object.entries(choice.values).some(([id,v])=>!fields.has(id) || v.length>fields.get(id)!.maxLength)) return false;
  return [...spec.fields.filter(f=>f.required).map(f=>f.id),...action.requiredFields].every(id=>!!choice.values[id]?.trim());
}
