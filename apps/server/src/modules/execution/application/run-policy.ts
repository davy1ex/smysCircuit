import type {Workflow,Run} from '@circuits/contracts';
import {SafeError} from '../../../shared/errors.ts';

type StopReason='iteration_limit'|'model_budget'|'chat_turn';
type Limit={iterations:number;reason:StopReason};
type Policy={admission:{kind:'exclusive'}|{kind:'keyed';key:string};loops:Readonly<Record<string,Limit>>;association:Readonly<Pick<Run,'conversationId'>>};
const issued=new WeakSet<object>();

// Server-only construction. No policy fields are accepted from the wire.
export function issueRunPolicy(graph:Workflow,admission:Policy['admission'],limits:Record<string,Limit>={},association:Pick<Run,'conversationId'>={}):Policy {
  if(admission.kind!=='exclusive' && admission.kind!=='keyed') throw new SafeError('POLICY','Invalid admission mode',422);
  if(admission.kind==='keyed' && !admission.key.trim()) throw new SafeError('POLICY','Invalid admission key',422);
  const loops:Record<string,Limit>=Object.create(null) as Record<string,Limit>;
  for(const [id,limit] of Object.entries(limits)) {
    const loop=graph.loops?.find(l=>l.id===id);
    if(!loop || !Number.isInteger(limit.iterations) || limit.iterations<1 || limit.iterations>loop.maxIterations ||
      !['iteration_limit','model_budget','chat_turn'].includes(limit.reason))
      throw new SafeError('POLICY','Invalid effective loop limit',422);
    loops[id]=Object.freeze({...limit});
  }
  const policy=Object.freeze({admission:Object.freeze({...admission}),loops:Object.freeze(loops),association:Object.freeze({...association})});
  issued.add(policy);
  return policy;
}
export function verifyRunPolicy(policy:Policy):Policy {
  if(!issued.has(policy)) throw new SafeError('POLICY','Untrusted run policy',403);
  return policy;
}
export type RunPolicy=Policy;
export function effectiveLoopLimit(policy:Policy,id:string,maxIterations:number):Limit {
  return verifyRunPolicy(policy).loops[id] ?? {iterations:maxIterations,reason:'iteration_limit'};
}
export function admits(policy:Policy,active:Iterable<Policy>):boolean {
  const admission=verifyRunPolicy(policy).admission;
  for(const other of active) {
    const a=verifyRunPolicy(other).admission;
    if(admission.kind==='exclusive' || a.kind==='exclusive' || admission.key===a.key) return false;
  }
  return true;
}

// Count all selected inference nodes, including runtime-inactive branches, at
// their effective loop bound. The existing budget remains the final ceiling.
export function plannedCalls(policy:Policy,loop?:{id:string;maxIterations:number}):number {
  verifyRunPolicy(policy);
  return loop ? effectiveLoopLimit(policy,loop.id,loop.maxIterations).iterations : 1;
}
