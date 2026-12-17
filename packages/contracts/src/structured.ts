import {z} from 'zod';

export const STRUCTURED='core.structured-json@1.0.0';
export function boundedJson(value:unknown,depth=0):boolean {
  if(depth>16) return false;
  if(value===null || typeof value==='string' || typeof value==='boolean') return true;
  if(typeof value==='number') return Number.isFinite(value);
  if(Array.isArray(value)) return value.length<=1000 && value.every(v=>boundedJson(v,depth+1));
  if(typeof value==='object' && Object.getPrototypeOf(value)===Object.prototype) {
    const entries=Object.entries(value);
    return entries.length<=1000 && entries.every(([k,v])=>k!=='__proto__' && k!=='constructor' && k!=='prototype' && boundedJson(v,depth+1));
  }
  return false;
}
export const structuredJsonSchema=z.unknown().refine(v=>boundedJson(v) && new TextEncoder().encode(JSON.stringify(v)).length<=262144,'JSON exceeds supported bounds');
export type JsonShape={type:'object'|'array'|'string'|'number'|'integer'|'boolean'|'null';properties?:Record<string,JsonShape>;required?:string[];additionalProperties?:false;items?:JsonShape;enum?:string[]};
const shapeBase=z.lazy(()=>z.object({
  type:z.enum(['object','array','string','number','integer','boolean','null']),
  properties:z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,79}$/),shapeBase).optional(),
  required:z.array(z.string()).max(100).optional(),additionalProperties:z.literal(false).optional(),
  items:shapeBase.optional(),enum:z.array(z.string().max(200)).min(1).max(100).optional()
}).strict()) as z.ZodType<JsonShape>;
export const jsonShapeSchema=shapeBase.superRefine((s,ctx)=>{
  function check(v:JsonShape,d:number) {
    const bad=(message:string)=>ctx.addIssue({code:'custom',message});
    if(d>8) {bad('Schema exceeds depth 8');return;}
    if(v.type==='object') {
      if(!v.properties || v.additionalProperties!==false || v.items || v.enum) {bad('Objects require properties and additionalProperties false');return;}
      if(Object.keys(v.properties).length>100 || new Set(v.required ?? []).size!==(v.required?.length ?? 0) || v.required?.some(k=>!Object.hasOwn(v.properties!,k))) bad('Invalid required fields');
      Object.values(v.properties).forEach(p=>check(p,d+1));
    } else if(v.type==='array') {
      if(!v.items || v.properties || v.required || v.additionalProperties!==undefined || v.enum) {bad('Arrays require items');return;}
      check(v.items,d+1);
    } else if(v.properties || v.required || v.additionalProperties!==undefined || v.items || (v.enum && v.type!=='string')) bad('Invalid scalar schema');
  }
  check(s,0);
});
export function validateShape(shape:JsonShape,value:unknown,path='$'):string[] {
  const err=(s:string)=>[path+' '+s];
  switch(shape.type) {
    case 'null': return value===null?[]:err('expected null');
    case 'string': return typeof value==='string' && (!shape.enum || shape.enum.includes(value))?[]:err('expected permitted string');
    case 'boolean': return typeof value==='boolean'?[]:err('expected boolean');
    case 'number': case 'integer': return typeof value==='number' && Number.isFinite(value) && (shape.type!=='integer' || Number.isInteger(value))?[]:err('expected '+shape.type);
    case 'array': return Array.isArray(value)?value.flatMap((v,i)=>validateShape(shape.items!,v,path+'['+i+']')):err('expected array');
    case 'object': {
      if(!value || typeof value!=='object' || Array.isArray(value)) return err('expected object');
      const obj=value as Record<string,unknown>, props=shape.properties!;
      return [...(shape.required ?? []).filter(k=>!Object.hasOwn(obj,k)).map(k=>path+'.'+k+' is required'),
        ...Object.keys(obj).flatMap(k=>Object.hasOwn(props,k)?validateShape(props[k]!,obj[k],path+'.'+k):[path+'.'+k+' is not allowed'])];
    }
  }
}

export function nativeSchemaSupported(shape:JsonShape):boolean {
  function complete(s:JsonShape):boolean {
    if(s.type==='object') return !!s.properties && Object.keys(s.properties).every(k=>
      s.required?.includes(k) && complete(s.properties![k]!)) && (s.required?.length ?? 0)===Object.keys(s.properties).length;
    return s.type!=='array' || !!s.items && complete(s.items);
  }
  return shape.type==='object' && complete(shape);
}
