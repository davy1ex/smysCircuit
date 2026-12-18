import {useState} from 'react';
import {contextCategories,contextCapacity} from '@circuits/contracts';
import type {Attempt,ContextCategory} from '@circuits/contracts';
import './context-usage.css';

const names:Record<ContextCategory,string>={system:'System instructions',input:'User input',history:'Sent history',
  knowledge:'Knowledge and files',connected:'Connected context',protocol:'Context formatting'};
const colors:Record<ContextCategory,string>={system:'#a78bfa',input:'#38bdf8',history:'#34d399',knowledge:'#fbbf24',connected:'#fb923c',protocol:'#94a3b8'};
const num=(n:number)=>n.toLocaleString();

export function RequestEvidence({attempt}:{attempt:Attempt}) {
  const [revealed,setRevealed]=useState(false);
  if(!attempt.request) return null;
  const privateContent=Object.values(attempt.inputs).flat().some(v=>v.metadata?.sensitivity==='private') ||
    attempt.contextUsage?.fragments.some(f=>f.private);
  return <details><summary>Actual provider request</summary>
    {!privateContent ? <pre>{JSON.stringify(attempt.request,null,2)}</pre> : revealed ? <><button onClick={()=>setRevealed(false)}>Hide request</button><pre>{JSON.stringify(attempt.request,null,2)}</pre></> :
      <><p>Recorded content may include private Knowledge and conversation data.</p>
        <button onClick={()=>setRevealed(true)}>Reveal recorded request</button></>}
  </details>;
}
export function ContextUsageView({attempt,showRequest=false}:{attempt:Attempt;showRequest?:boolean}) {
  const u=attempt.contextUsage ?? attempt.metrics?.contextUsage;
  if(!u) return attempt.request ? <p>Context usage · Unavailable for this call</p> : null;
  const capacity=contextCapacity(u);
  return <section className="context-usage" aria-label="Context usage">
    <p>Context usage · ~{num(u.estimatedTokens)} input tokens</p>
    <details><summary>Context breakdown</summary>
      <p>Local estimate for {u.model} · {num(u.contentBytes)} UTF-8 content bytes. Exact local token count unavailable. Tokenization varies by model.</p>
      <div className="context-usage-bar" aria-label="Content bytes by category">
        {contextCategories.map(c=>u.categories[c]>0 && <span key={c} style={{width:(100*u.categories[c]/u.contentBytes)+'%',background:colors[c]}}/>)}
      </div>
      <ul>{contextCategories.map(c=><li key={c}><i style={{background:colors[c]}}/>{names[c]} · {num(u.categories[c])} bytes</li>)}</ul>
      <p>Provider input usage · {attempt.metrics?.usage?.input===undefined?'Unknown':num(attempt.metrics.usage.input)+' tokens'}{attempt.metrics?.usage?.input!==undefined && !attempt.metrics.usageComplete?' · partial':''}</p>
      <p>Window · {u.windowTokens===undefined?'Unknown':num(u.windowTokens)+' tokens'}</p>
      <p>Generation reserve · {u.generationReserve===undefined?'Unknown':num(u.generationReserve)+' tokens'}</p>
      {capacity.remaining!==undefined && <p>Estimated remaining · {num(capacity.remaining)} tokens{u.generationReserve===undefined?' before generation':''} · {capacity.percent!.toFixed(1)}% input</p>}
      {capacity.warning && <p role="alert">Estimated input and configured reserve exceed the context window.</p>}
      {u.historyComparison && <p>Participant-visible events · {num(u.historyComparison.visible)} · Sent from projection · {num(u.historyComparison.sent)}</p>}
      <p>Only messages sent to this model are counted. A visible conversation can contain additional events excluded by projection or disconnected memory.</p>
      <details><summary>Fragment sources</summary><ul>{u.fragments.map((f,i)=><li key={i}>
        {names[f.category]} · {num(f.bytes)} bytes
        {f.source && <> · {f.source.nodeId ?? 'Local configuration'} / {f.source.port} [{f.source.index+1}]</>}
        {f.private && ' · private'}
      </li>)}</ul></details>
      {showRequest && <RequestEvidence key={attempt.id ?? attempt.nodeId} attempt={attempt}/>}
      <small>Estimate uses one token per four content bytes. Message framing and model-specific tokenization are excluded. Provider usage is reported separately.</small>
    </details>
  </section>;
}
