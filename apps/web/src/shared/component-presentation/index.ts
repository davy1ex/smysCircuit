import {BOOLEAN,NUMBER,INFERENCE_OPTIONS,SAMPLING_CONFIG} from '@circuits/contracts';
import type {Manifest} from '@circuits/contracts';

export function portClass(type:string) {
  return type===NUMBER?'type-number':type===BOOLEAN?'type-boolean':
    type===SAMPLING_CONFIG || type===INFERENCE_OPTIONS?'type-generation':
    type==='context'?'type-context':type==='messages'?'type-messages':type==='model-ref'?'type-model-ref':'type-text';
}
export function compactTypeLabel(type:string) {
  return type===NUMBER?'number':type===BOOLEAN?'boolean':type===SAMPLING_CONFIG?'sampling':type===INFERENCE_OPTIONS?'options':type;
}
export function componentAccent(m:Manifest) {
  return m.presentation?.accent ?? (m.behavior==='human'?'amber':m.renderer==='markdown'?'neutral':
    m.capabilities.includes('llm')?'violet':'cyan');
}
export function portHelp(p:Manifest['inputs'][number],direction:'input'|'output',configurable=false) {
  return [p.id+' · '+p.type,p.description,direction==='input'?(p.required?'Required':'Optional'):'Output',
    p.multiple?'Multiple values':'Single value',configurable?'Requires port exposure':undefined,p.fallback?'Fallback: '+p.fallback:undefined]
    .filter(Boolean).join('\n');
}
