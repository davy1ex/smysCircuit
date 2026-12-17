import {useState} from 'react';
import type {Run} from '@circuits/contracts';
import {resultHistory,resultKey,resultLabel,resultText} from '../../shared/result-history/index.ts';
import type {ResultRef} from '../../shared/result-history/index.ts';
import {Markdown,downloadText} from '../../entities/markdown/index.tsx';
import {api,message} from '../../shared/api.ts';
import {RecordedValues} from './values.tsx';

export function ResultNavigator({runs,nodeId,runId,attemptId,select}:{runs:Run[];nodeId:string;runId?:string;attemptId?:string;select:(result:ResultRef)=>void}) {
  const list=resultHistory(runs,nodeId);
  const index=list.findIndex(r=>r.run.id===runId && (!attemptId || r.attempt.id===attemptId));
  if(!list.length) return null;
  return <div className="result-navigator" aria-label="Component result history">
    <button disabled={index<0 || index===list.length-1} onClick={()=>select(list[index+1]!)}>Previous result</button>
    <span>{index>=0 ? (list.length-index)+' of '+list.length+' · '+resultLabel(list[index]!) : 'No result selected'}</span>
    {list.some(r=>r.attempt.iteration) && <select aria-label="Iteration history" value={index>=0?resultKey(list[index]!):''}
      onChange={e=>{const r=list.find(r=>resultKey(r)===e.target.value);if(r) select(r);}}>
      <option value="">Select attempt</option>{list.map(r=><option key={resultKey(r)} value={resultKey(r)}>{resultLabel(r)}</option>)}
    </select>}
    <button disabled={index<=0} onClick={()=>select(list[index-1]!)}>Next result</button>
  </div>;
}

function ComparisonColumn({result}:{result:ResultRef}) {
  const text=resultText(result.attempt);
  const [config,setConfig]=useState<unknown>();
  const [error,setError]=useState('');
  async function load() {
    try {setConfig(await api('/runs/'+result.run.id+'/nodes/'+result.attempt.nodeId+'/config'));setError('');}
    catch(e) {setError(message(e));}
  }
  return <section className="focus-pane comparison-column">
    <h2>{resultLabel(result)}</h2>
    <p className="result-state">{result.attempt.status} · {result.attempt.partial!==undefined?'Uncommitted':'Recorded'}</p>
    {text!==undefined ? <div className="focus-reading"><Markdown text={text}/></div> : <p>No public text output.</p>}
    {text!==undefined && <div className="viewer-actions"><button onClick={()=>void navigator.clipboard.writeText(text)}>Copy</button>
      <button onClick={()=>downloadText(text)}>Download</button></div>}
    {result.attempt.generation && <details><summary>Recorded generation</summary>
      <pre>{JSON.stringify(result.attempt.generation,null,2)}</pre></details>}
    <details><summary>Recorded inputs</summary><RecordedValues values={result.attempt.inputs}/></details>
    <details onToggle={e=>{if(e.currentTarget.open && config===undefined) void load();}}>
      <summary>Recorded configuration</summary>{error && <p role="alert">{error}</p>}
      {config!==undefined && <pre>{JSON.stringify(config,null,2)}</pre>}
    </details>
  </section>;
}
export function ResultComparison({runs,initialNode,initialRun,close}:{runs:Run[];initialNode:string;initialRun?:string;close:()=>void}) {
  const all=resultHistory(runs);
  const initial=all.find(r=>r.attempt.nodeId===initialNode && r.run.id===initialRun) ?? all.find(r=>r.attempt.nodeId===initialNode);
  const [left,setLeft]=useState(initial?resultKey(initial):'');
  const [right,setRight]=useState(()=>{
    const others=all.filter(r=>!initial || resultKey(r)!==resultKey(initial));
    const other=others.find(r=>r.attempt.nodeId===initialNode) ??
      others.find(r=>!!r.attempt.request && r.run.id===initialRun) ?? others[0];
    return other?resultKey(other):'';
  });
  function column(key:string,set:(key:string)=>void,label:string) {
    const result=all.find(r=>resultKey(r)===key);
    return <div className="comparison-side"><label>{label}
      <select aria-label={label} value={key} onChange={e=>set(e.target.value)}>
        <option value="">Select result</option>{all.map(r=><option key={resultKey(r)} value={resultKey(r)}>{resultLabel(r)}</option>)}
      </select></label>{result && <ComparisonColumn key={key} result={result}/>}</div>;
  }
  return <>
    <div className="focus-toolbar"><strong>Compare recorded results</strong><button onClick={close}>Back to component</button></div>
    <div className="focus-layout comparison-layout">{column(left,setLeft,'Left result')}{column(right,setRight,'Right result')}</div>
  </>;
}
