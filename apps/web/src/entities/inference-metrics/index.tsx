import {ContextUsageView} from './context-usage.tsx';
export {RequestEvidence,ContextUsageView} from './context-usage.tsx';
import {summarizeInference,workflowWallMs} from '@circuits/contracts';
import type {Attempt,Run} from '@circuits/contracts';

const number=(n:number|undefined,digits=0)=>n===undefined?'Unknown':n.toLocaleString(undefined,{maximumFractionDigits:digits});
const duration=(ms:number|undefined)=>ms===undefined?'Unknown':number(ms/1000,3)+' s';
export function CallMetrics({attempt,showRequest=false}:{attempt:Attempt;showRequest?:boolean}) {
  const m=attempt.metrics;
  if(!m) return attempt.request ? <p>Inference metrics · Unknown for this historical call</p> : null;
  return <><ContextUsageView attempt={attempt} showRequest={showRequest}/><section aria-label="Inference metrics">
    <p>Inference · {duration(m.elapsedMs)} · {number(m.usage?.total)} tokens · {m.cost===undefined?'Estimated cost unknown':'Est. '+number(m.cost,8)+' '+m.price?.currency+(m.usageComplete && m.status==='succeeded'?'':' · partial')}</p>
    <details><summary>Call metrics</summary>
      <dl>
        <dt>Provider</dt><dd>{m.providerName} · {m.providerId}</dd>
        <dt>Requested model</dt><dd>{m.requestedModel}</dd>
        <dt>Reported model</dt><dd>{m.reportedModel ?? 'Unknown'}</dd>
        <dt>Status</dt><dd>{m.status}</dd>
        <dt>Input / output / total tokens</dt><dd>{number(m.usage?.input)} / {number(m.usage?.output)} / {number(m.usage?.total)}</dd>
        <dt>Cached / reasoning tokens</dt><dd>{number(m.usage?.cached)} / {number(m.usage?.reasoning)}</dd>
        <dt>Usage source</dt><dd>{m.usageSource ?? 'Unknown'}{m.usageSource && !m.usageComplete?' · partial':''}</dd>
        <dt>Time to first visible token</dt><dd>{duration(m.firstTokenMs)}</dd>
        <dt>Client throughput</dt><dd>{number(m.tokensPerSecond,2)}{m.tokensPerSecond!==undefined?' tokens/s':''}</dd>
        <dt>Price snapshot</dt><dd>{m.price ? m.price.inputPerMillion+' input / '+m.price.outputPerMillion+' output '+m.price.currency+' per million · '+m.price.source : 'Unknown'}</dd>
      </dl>
      <small>Client timing includes transport and buffering. Cost is a local estimate using reported usage and the recorded tariff.</small>
    </details>
  </section></>;
}
export function WorkflowMetrics({run}:{run:Run}) {
  const m=summarizeInference(run.attempts);
  if(!m.calls) return null;
  return <details><summary>Workflow inference · {m.calls} calls · {number(m.total)} tokens</summary>
    <p>Request time sum · {duration(m.elapsedMs)}</p>
    <p>Workflow wall time · {duration(workflowWallMs(run))}</p>
    <p>Input / output / total · {number(m.input)} / {number(m.output)} / {number(m.total)}</p>
    <p>Cached / reasoning · {number(m.cached)} / {number(m.reasoning)}</p>
    <p>Estimated cost · {m.costs ? Object.entries(m.costs).map(([currency,value])=>number(value,8)+' '+currency).join(' · ') : 'Unknown'}</p>
    <small>Totals require measurements for every sent call. Different currencies are kept separate.</small>
  </details>;
}
