import type {Attempt,Run} from '@circuits/contracts';
export type ResultRef={run:Run;attempt:Attempt};
export const resultKey=(r:ResultRef)=>JSON.stringify([r.run.id,r.attempt.iteration ? r.attempt.id ?? r.attempt.nodeId : r.attempt.nodeId]);
export function resultHistory(runs:Run[],nodeId?:string):ResultRef[] {
  return runs.flatMap(run=>run.attempts.filter(a=>
    (!nodeId || a.nodeId===nodeId) && (a.outputs!==undefined || a.partial!==undefined || a.status==='failed' ||
      (a.status==='succeeded' && Object.values(a.inputs).some(values=>values.some(v=>v.type==='text'))))
  ).reverse().map(attempt=>({run,attempt})));
}
export function resultLabel(r:ResultRef) {
  return (r.attempt.label ?? r.attempt.nodeId)+(r.attempt.iteration?' · Attempt '+r.attempt.iteration:'')+' · '+new Date(r.run.startedAt).toLocaleString()+' · '+r.run.id.slice(0,8);
}
export function resultText(a:Attempt):string|undefined {
  const value=Object.values(a.outputs ?? {}).find(v=>v.type==='text') ??
    (a.status==='succeeded' ? Object.values(a.inputs).flat().find(v=>v.type==='text') : undefined);
  if(value?.metadata?.sensitivity==='private') return undefined;
  if(typeof value?.value==='string') return value.value;
  return a.partial;
}
