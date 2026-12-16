import type { ArtifactValue, Manifest, ExplicitMessage } from '@circuits/contracts';
import type { z } from 'zod';

export class ComponentError extends Error {}
export type SafeProgress = { type: 'response.delta'; text: string } | { type: 'usage.reported'; usage: Record<string, number> };
export type InferenceRequest = { profileAlias: string; system: string; input: string; context?:string[]; memory?:ExplicitMessage[] };
export type ComponentContext = {
  config: Readonly<Record<string, unknown>>;
  inputs: Readonly<Record<string, readonly ArtifactValue[]>>;
  signal: AbortSignal;
  services: { infer?: (request: InferenceRequest) => Promise<string> };
};
export type ComponentDefinition = {
  manifest: Manifest;
  config: z.ZodType<Record<string, unknown>>;
  execute: (ctx: ComponentContext) => Promise<Record<string, ArtifactValue>>;
};
export interface RegistryPort {
  get(typeId: string, version: string): ComponentDefinition | undefined;
  catalog(): Manifest[];
}
export class ComponentRegistry implements RegistryPort {
  private readonly entries = new Map<string, ComponentDefinition>();
  register(def: ComponentDefinition): this {
    const key = def.manifest.typeId + '@' + def.manifest.version;
    if (this.entries.has(key)) throw new ComponentError('Duplicate component: ' + key);
    if (!/^[a-z][a-z0-9-]*\.[a-z][a-z0-9.-]*$/.test(def.manifest.typeId) || !/^\d+\.\d+\.\d+$/.test(def.manifest.version)) throw new ComponentError('Invalid component identity');
    for (const ports of [def.manifest.inputs, def.manifest.outputs]) {
      if (new Set(ports.map(p => p.id)).size !== ports.length) throw new ComponentError('Duplicate port');
    }
    this.entries.set(key, def);
    return this;
  }
  get(typeId: string, version: string) { return this.entries.get(typeId + '@' + version); }
  catalog() { return [...this.entries.values()].map(d => d.manifest); }
}
