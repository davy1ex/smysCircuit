import type { Provider, ExplicitMessage, Context, GenerationResolution, JsonShape, RequestRuntimeEvidence } from '@circuits/contracts';
export interface ProviderGateway {
  bound(workflowId: string, alias: string, allowDefault?:boolean): Provider;
  infer(profile: Provider, system: string, input: string, signal: AbortSignal,
    onDelta: (s: string) => void, onUsage: (u: Record<string,number>, final?:boolean) => void,
    onSend: (payload: Record<string,unknown>, runtime:RequestRuntimeEvidence) => void, extra?:{tools?:import('@circuits/contracts').ModelTool[];context?:Context;memory?:ExplicitMessage[];generation?:GenerationResolution;structured?:{schema:JsonShape;mode:'local'|'native'};onModel?:(model:string)=>void;onReasoning?:(text:string)=>void}): Promise<string>;
}
