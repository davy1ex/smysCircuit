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
export function ContextUsageView({attempt,showRequest=false,expanded=false}:{attempt:Attempt;showRequest?:boolean;expanded?:boolean}) {
  const u=attempt.contextUsage ?? attempt.metrics?.contextUsage;
  if(!u) {
    const reported=attempt.metrics?.usage?.input;
    return reported!==undefined ? <p>Context usage · {num(reported)} input tokens · provider reported{attempt.metrics?.usageComplete?'':' · partial'}</p> :
      attempt.request ? <p>Context usage · Unavailable for this call</p> : null;
  }
  const reported=attempt.metrics?.usage?.input;
  const complete=reported!==undefined && attempt.metrics?.usageComplete===true;
  const capacity=contextCapacity(u,complete?reported:undefined);
  const tokens=u.categoryTokens;
  return <section className="context-usage" aria-label="Context usage">
    <p>Context usage · {reported===undefined ? '~'+num(u.estimatedTokens)+' input tokens · local estimate' :
      num(reported)+' input tokens · provider reported'+(complete?'':' · partial')}</p>
    {reported!==undefined && reported!==u.estimatedTokens && <small>Local estimate ~{num(u.estimatedTokens)} tokens. Provider tokenization and message formatting may differ.</small>}
    <details open={expanded || undefined}><summary>Context breakdown</summary>
      <p>Local estimate · ~{num(u.estimatedTokens)} tokens · {u.model}</p>
      {reported!==undefined && <p>Provider input usage · {num(reported)} tokens{complete?'':' · partial'}</p>}
      {reported===undefined && <p>Provider input usage · Unknown</p>}
      {tokens && <>
        <div className="context-usage-bar" aria-label="Estimated tokens by category">
          {contextCategories.map(c=>tokens[c]>0 && <span key={c} style={{width:(100*tokens[c]/u.estimatedTokens)+'%',background:colors[c]}}/>)}
        </div>
        <ul>{contextCategories.map(c=><li key={c}><i style={{background:colors[c]}}/>{names[c]} · ~{num(tokens[c])} tokens</li>)}</ul>
      </>}
      <p>Configured model window · {u.windowTokens===undefined?'Unknown':num(u.windowTokens)+' tokens'}</p>
      <p>Generation reserve · {u.generationReserve===undefined?'Unknown':num(u.generationReserve)+' tokens'}</p>
      {capacity.remaining!==undefined && <p>{complete?'Remaining from provider input':'Estimated remaining'} · {num(capacity.remaining)} tokens{u.generationReserve===undefined?' before generation':''}</p>}
      {capacity.warning && <p role="alert">{complete?'Reported input and configured reserve exceed':'Estimated input and configured reserve may exceed'} the configured context window.</p>}
      {u.historyComparison && <p>Participant-visible events · {num(u.historyComparison.visible)} · Sent from projection · {num(u.historyComparison.sent)}</p>}
      <p>Only messages sent to this model are counted. A visible conversation can contain additional events excluded by projection or disconnected memory.</p>
      <details open={expanded || undefined}><summary>Fragment sources</summary><ul>{u.fragments.map((f,i)=><li key={i}>
        {names[f.category]} · {f.tokens===undefined?'~'+num(Math.ceil(f.bytes/4)): '~'+num(f.tokens)} tokens
        {f.source && <> · {f.source.nodeId ?? 'Local configuration'} / {f.source.port} [{f.source.index+1}]</>}
        {f.private && ' · private'}
      </li>)}</ul></details>
      <details><summary>Technical measurement details</summary>
        <p>Method · {u.method} · {num(u.contentBytes)} UTF-8 content bytes</p>
        <ul>{contextCategories.map(c=><li key={c}>{names[c]} · {num(u.categories[c])} bytes</li>)}</ul>
        <small>Local estimates exclude provider message framing and do not use a model tokenizer. Historical byte-based estimates retain their original values.</small>
      </details>
      {showRequest && <RequestEvidence key={attempt.id ?? attempt.nodeId} attempt={attempt}/>}
    </details>
  </section>;
}
