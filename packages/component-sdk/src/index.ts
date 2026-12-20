import type { ArtifactValue, Manifest, ExplicitMessage, Context, HumanRequest, HumanAction, Generation, JsonShape } from '@circuits/contracts';
import type { z } from 'zod';
import { createDataTypeRegistry } from '@circuits/contracts';
import type { DataTypeRegistry } from '@circuits/contracts';

export class ComponentError extends Error {}
export type SafeProgress = { type: 'response.delta'; text: string } | { type: 'usage.reported'; usage: Record<string, number> };
export type InferenceRequest = { profileAlias: string; system: string; input: string; context?:Context; memory?:ExplicitMessage[]; localGeneration?:Generation; connectedGeneration?:Generation; structured?:{schema:JsonShape;mode:'local'|'native'}; tools?:import('@circuits/contracts').ModelTool[] };
export type ComponentContext = {
  outputConnections?:Record<string,{type:string;port:string;ready:boolean}[]>;
  nodeId?:string;
  iteration?:number;
  interactionId?:string;
  config: Readonly<Record<string, unknown>>;
  inputs: Readonly<Record<string, readonly ArtifactValue[]>>;
  signal: AbortSignal;
  services: { webSearch?:(config:import('@circuits/contracts').SearchConfig,signal:AbortSignal)=>Promise<import('@circuits/contracts').SearchResult>; webRead?:(url:string,signal:AbortSignal)=>Promise<string>; knowledge?:Context; applyProfileChanges?: (proposal:import('@circuits/contracts').ProfileProposal)=>unknown; infer?: (request: InferenceRequest) => Promise<string> };
};
export type ComponentDefinition = {
  manifest: Manifest;
  config: z.ZodType<Record<string, unknown>>;
  execute: (ctx: ComponentContext) => Promise<Record<string, ArtifactValue>>;
  requestInteraction?: (ctx:ComponentContext) => Promise<HumanRequest>;
  resume?: (ctx:ComponentContext, request:HumanRequest, action:HumanAction) => Promise<Record<string,ArtifactValue>>;
};
export interface RegistryPort {
  readonly types:DataTypeRegistry;
  get(typeId: string, version: string): ComponentDefinition | undefined;
  catalog(): Manifest[];
}
// Older source definitions remain valid. Missing documentation is explicitly marked
// as unavailable so the library never invents usage or authorship.
export function withDocumentationDefaults(manifest:Manifest):Manifest {
  const describe=(p:Manifest['inputs'][number],direction:'input'|'output')=>({
    ...p,description:p.description ?? (direction==='input'?'Receives ':'Produces ')+p.type+' on '+p.id+'.'
  });
  return {...manifest,
    inputs:manifest.inputs.map(p=>describe(p,'input')),outputs:manifest.outputs.map(p=>describe(p,'output')),
    parameterPorts:manifest.parameterPorts?.map(p=>({...p,description:p.description ?? 'Overrides '+p.field+'.'+p.key+' when connected.'})),
    documentation:manifest.documentation ?? {tags:[],examples:[],author:'Unspecified',
      sideEffects:[],limitations:['Additional component documentation has not been supplied.']}
  };
}
export class ComponentRegistry implements RegistryPort {
  constructor(readonly types:DataTypeRegistry=createDataTypeRegistry()) {}
  private readonly entries = new Map<string, ComponentDefinition>();
  register(def: ComponentDefinition): this {
    const key = def.manifest.typeId + '@' + def.manifest.version;
    if (this.entries.has(key)) throw new ComponentError('Duplicate component: ' + key);
    if (!/^[a-z][a-z0-9-]*\.[a-z][a-z0-9.-]*$/.test(def.manifest.typeId) || !/^\d+\.\d+\.\d+$/.test(def.manifest.version)) throw new ComponentError('Invalid component identity');
    for (const ports of [def.manifest.inputs, def.manifest.outputs]) {
      if (ports.some(p=>!this.types.get(p.type))) throw new ComponentError('Unknown port data type');
      if (ports.some(p=>this.types.get(p.type)?.connectionKind!=='value')) throw new ComponentError('Only value connections are supported');
      if (new Set(ports.map(p => p.id)).size !== ports.length) throw new ComponentError('Duplicate port');
    }
    const presetFields=def.manifest.presetFields ?? [];
    if(new Set(presetFields).size!==presetFields.length || presetFields.some(key=>
      !def.manifest.fields.some(f=>f.key===key && ['text','mode','number','boolean','sampling','inference'].includes(f.kind))))
      throw new ComponentError('Invalid preset field');
    for(const [field,presentation] of Object.entries(def.manifest.presentation?.fields ?? {})) {
      if(!def.manifest.fields.some(f=>f.key===field) || !['essential','advanced'].includes(presentation.level) ||
        (presentation.when && !def.manifest.fields.some(f=>f.key===presentation.when?.field)) ||
        (presentation.order!==undefined && !Number.isFinite(presentation.order)) ||
        (presentation.required!==undefined && typeof presentation.required!=='boolean'))
        throw new ComponentError('Invalid field presentation');
    }
    const parameters=def.manifest.parameterPorts ?? [];
    if(new Set(parameters.map(p=>p.id)).size!==parameters.length || parameters.some(p=>
      def.manifest.inputs.some(i=>i.id===p.id) || !this.types.get(p.type) ||
      !def.manifest.fields.some(f=>f.key===p.field && ['sampling','inference'].includes(f.kind))))
      throw new ComponentError('Invalid parameter port');
    const controls=def.manifest.operator ?? [];
    if(new Set(controls.map(c=>c.id)).size!==controls.length) throw new ComponentError('Duplicate operator control');
    for(const c of controls) {
      if(c.kind==='input' && !def.manifest.fields.some(f=>f.key===c.field &&
        f.kind===(c.editor==='messages'?'json':c.editor ?? 'text')))
        throw new ComponentError('Operator input must reference a compatible field');
      if(c.kind==='result' && !(c.direction==='input'?def.manifest.inputs:def.manifest.outputs).some(p=>p.id===c.port && p.type==='text' && !p.multiple))
        throw new ComponentError('Operator result must reference a single text port');
      if(c.kind==='conversation' && (def.manifest.renderer!=='conversation' || !def.manifest.inputs.some(p=>p.id===c.port))) throw new ComponentError('Conversation control requires a viewer input');
      if(c.kind==='human' && def.manifest.behavior!=='human') throw new ComponentError('Operator human control requires human behavior');
    }
    this.entries.set(key, {...def,manifest:withDocumentationDefaults(def.manifest)});
    return this;
  }
  get(typeId: string, version: string) { return this.entries.get(typeId + '@' + version); }
  catalog() { return [...this.entries.values()].map(d => d.manifest); }
}
