import { z } from 'zod';
import { ComponentError, ComponentRegistry } from '@circuits/component-sdk';
import type { ComponentDefinition, ComponentContext } from '@circuits/component-sdk';
import type { Manifest } from '@circuits/contracts';

const textConfig = z.object({ text: z.string().max(200_000) }).strict();
const llmConfig = z.object({
  modelMode: z.literal('inline'), profileAlias: z.string().max(80),
  systemMode: z.literal('inline'), systemPrompt: z.string().max(50_000)
}).strict();
const emptyConfig = z.object({}).strict();
const base = { version: '1.0.0', capabilities: [], fields: [] } satisfies Partial<Manifest>;
function textInput(ctx: ComponentContext, port: string): string {
  const value = ctx.inputs[port]?.[0];
  if (!value || value.type !== 'text' || typeof value.value !== 'string') throw new ComponentError('Expected text on ' + port);
  return value.value;
}
export const textComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.text', label: 'Text Input', category: 'Sources',
    description: 'Editable text source', behavior: 'pure', inputs: [], outputs: [{ id: 'text', type: 'text' }],
    defaults: { text: '' }, fields: [{ key: 'text', label: 'Text', kind: 'text', multiline: true }],
    configSchema: { type: 'object', properties: { text: { type: 'string', maxLength: 200000 } }, required: ['text'], additionalProperties: false } },
  config: textConfig,
  async execute(ctx) { return { text: { type: 'text', value: ctx.config.text } }; }
};
export const llmComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.llm', label: 'LLM Inference', category: 'Models',
    description: 'Explicit inference through a local provider profile', behavior: 'inference', capabilities: ['llm'],
    inputs: [{ id: 'input', type: 'text', required: true }], outputs: [{ id: 'response', type: 'text' }],
    defaults: { modelMode: 'inline', profileAlias: '', systemMode: 'inline', systemPrompt: '' },
    fields: [{ key: 'profileAlias', label: 'Provider', kind: 'provider' }, { key: 'systemPrompt', label: 'System instructions', kind: 'text', multiline: true }],
    configSchema: { type: 'object', properties: { modelMode: { const: 'inline' }, profileAlias: { type: 'string' }, systemMode: { const: 'inline' }, systemPrompt: { type: 'string' } }, required: ['modelMode','profileAlias','systemMode','systemPrompt'], additionalProperties: false } },
  config: llmConfig,
  async execute(ctx) {
    if (!ctx.services.infer) throw new ComponentError('Inference capability unavailable');
    const value = await ctx.services.infer({ profileAlias: String(ctx.config.profileAlias), system: String(ctx.config.systemPrompt), input: textInput(ctx, 'input') });
    return { response: { type: 'text', value } };
  }
};
export const markdownComponent: ComponentDefinition = {
  manifest: { ...base, typeId: 'core.markdown', label: 'Markdown Viewer', category: 'Outputs',
    description: 'Display committed Markdown locally', renderer: 'markdown', behavior: 'sink', inputs: [{ id: 'text', type: 'text', required: true }], outputs: [],
    defaults: {}, configSchema: { type: 'object', properties: {}, additionalProperties: false } },
  config: emptyConfig,
  async execute(ctx) { textInput(ctx, 'text'); return {}; }
};
export function createRegistry() {
  return new ComponentRegistry().register(textComponent).register(llmComponent).register(markdownComponent);
}
