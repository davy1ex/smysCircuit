import {contextCapacity,contextCategories} from '@circuits/contracts';
import type {ContextCategory,ContextUsage} from '@circuits/contracts';

const labels:Record<ContextCategory,string>={system:'System instructions',input:'Draft',history:'Messages',knowledge:'Knowledge',connected:'Connected context',protocol:'Formatting'};
const colors:Record<ContextCategory,string>={system:'#a78bfa',input:'#38bdf8',history:'#34d399',knowledge:'#fbbf24',connected:'#fb923c',protocol:'#94a3b8'};
export const compactTokens=(n:number)=>new Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:1}).format(n);

export function ChatContextMeter({usage}:{usage?:ContextUsage}) {
  if(!usage) return <p>Context estimate unavailable.</p>;
  const capacity=contextCapacity(usage),window=usage.windowTokens,reserve=usage.generationReserve;
  const total=Math.max(window ?? usage.estimatedTokens,usage.estimatedTokens+(window===undefined?0:reserve ?? 0),1);
  const percent=(n:number)=>100*n/total;
  const amount=(n:number)=>'~'+compactTokens(n)+(window===undefined?'':' · '+(100*n/window).toFixed(1)+'%');
  return <section className="chat-context-meter" aria-label="Estimated context composition">
    <small>Next request estimate</small>
    <div className="context-meter-heading"><strong>{window===undefined?'Input estimate':Math.round(100*usage.estimatedTokens/window)+'% used'}</strong>
      <span>~{compactTokens(usage.estimatedTokens)} / {window===undefined?'Unknown limit':window.toLocaleString()}</span></div>
    <div className="context-meter-bar" aria-label="Estimated context allocation">
      {contextCategories.map(c=>!!usage.categoryTokens?.[c] && <i key={c} style={{width:percent(usage.categoryTokens[c])+'%',background:colors[c]}}/>)}
      {reserve!==undefined && <i style={{width:percent(reserve)+'%',background:'#64748b'}}/>}
    </div>
    <ul className="context-meter-legend">{contextCategories.filter(c=>!!usage.categoryTokens?.[c]).map(c=><li key={c}>
      <i style={{background:colors[c]}}/><span>{labels[c]}</span><b>{amount(usage.categoryTokens![c])}</b></li>)}
      <li><i style={{background:'#64748b'}}/><span>Response reserve</span><b>{reserve===undefined?'Unknown':amount(reserve)}</b></li>
      {capacity.remaining!==undefined && <li><i className="free-space"/><span>Available</span><b>{amount(Math.max(0,capacity.remaining))}</b></li>}
    </ul>
    {capacity.warning && <p role="alert">Estimated input and reserve exceed the configured window.</p>}
    <small>Local estimate. Provider tokenization may differ.</small>
  </section>;
}
