import {z} from 'zod';

export const modelPriceSchema=z.object({
  inputPerMillion:z.number().finite().min(0),
  outputPerMillion:z.number().finite().min(0),
  currency:z.string().regex(/^[A-Z]{3}$/),
  source:z.string().trim().min(1).max(200)
}).strict();
export type ModelPrice=z.infer<typeof modelPriceSchema>;
export type InferenceMetrics={
  contextUsage?:import('./context-usage.ts').ContextUsage;
  providerId:string; providerName:string; requestedModel:string; reportedModel?:string;
  status:'running'|'succeeded'|'failed'|'cancelled'|'interrupted';
  startedAt:string; elapsedMs?:number; firstTokenMs?:number; tokensPerSecond?:number;
  usage?:{input?:number;output?:number;total?:number;cached?:number;reasoning?:number};
  usageSource?:'provider'; usageComplete?:boolean; timingSource:'client';
  price?:ModelPrice; cost?:number;
};

export function normalizeUsage(raw:Record<string,number>):NonNullable<InferenceMetrics['usage']> {
  const result:NonNullable<InferenceMetrics['usage']>={};
  const fields={input:'prompt_tokens',output:'completion_tokens',total:'total_tokens',
    cached:'cached_tokens',reasoning:'reasoning_tokens'} as const;
  for(const [key,wire] of Object.entries(fields)) {
    const value=raw[wire];
    if(typeof value==='number' && Number.isSafeInteger(value) && value>=0) result[key as keyof typeof result]=value;
  }
  return result;
}
export function measuredCost(usage:InferenceMetrics['usage'],price?:ModelPrice):number|undefined {
  if(!price || usage?.input===undefined || usage.output===undefined) return undefined;
  const cost=(usage.input*price.inputPerMillion+usage.output*price.outputPerMillion)/1_000_000;
  return Number.isFinite(cost) ? cost : undefined;
}
export function summarizeInference(attempts:{metrics?:InferenceMetrics;request?:Record<string,unknown>}[]) {
  // A reused artifact has no request in this run. Each actual send belongs to one attempt.
  const calls=attempts.filter(a=>a.metrics || a.request);
  const sum=(field:'input'|'output'|'total'|'cached'|'reasoning')=>{
    const values=calls.map(a=>a.metrics?.status==='succeeded' && a.metrics.usageComplete ? a.metrics.usage?.[field] : undefined);
    return values.length && values.every((v):v is number=>v!==undefined) ? values.reduce((a,b)=>a+b,0) : undefined;
  };
  const costs:Record<string,number>={};
  const completeCost=!!calls.length && calls.every(a=>a.metrics?.status==='succeeded' && a.metrics.usageComplete && a.metrics.cost!==undefined && a.metrics.price);
  if(completeCost) for(const a of calls) {
    const m=a.metrics!;
    costs[m.price!.currency]=(costs[m.price!.currency] ?? 0)+m.cost!;
  }
  const elapsed=calls.map(a=>a.metrics?.elapsedMs);
  return {calls:calls.length,input:sum('input'),output:sum('output'),total:sum('total'),
    cached:sum('cached'),reasoning:sum('reasoning'),costs:completeCost?costs:undefined,
    elapsedMs:elapsed.length && elapsed.every((v):v is number=>v!==undefined)?elapsed.reduce((a,b)=>a+b,0):undefined};
}

export function workflowWallMs(run:{startedAt:string;endedAt?:string}):number|undefined {
  if(!run.endedAt) return undefined;
  const ms=Date.parse(run.endedAt)-Date.parse(run.startedAt);
  return Number.isFinite(ms) && ms>=0 ? ms : undefined;
}
