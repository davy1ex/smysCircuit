import type { Provider, ExplicitMessage, Context, GenerationResolution, JsonShape } from '@circuits/contracts';
export interface ProviderGateway {
  bound(workflowId: string, alias: string): Provider;
  infer(profile: Provider, system: string, input: string, signal: AbortSignal,
    onDelta: (s: string) => void, onUsage: (u: Record<string,number>) => void,
    onSend: (payload: Record<string,unknown>) => void, extra?:{context?:Context;memory?:ExplicitMessage[];generation?:GenerationResolution;structured?:{schema:JsonShape;mode:'local'|'native'}}): Promise<string>;
}
