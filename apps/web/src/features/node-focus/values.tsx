import type {Attempt} from '@circuits/contracts';
import {Markdown} from '../../entities/markdown/index.tsx';

export function RecordedValues({values}:{values:Attempt['inputs']}) {
  return <div className="focus-values">{Object.entries(values).map(([port,items])=><section key={port}>
    <h3>{port}</h3>{items.map((v,i)=>v.metadata?.sensitivity==='private' ?
      <details key={i}><summary>Private {v.type} · reveal</summary><pre>{typeof v.value==='string'?v.value:JSON.stringify(v.value,null,2)}</pre></details> :
      v.type==='text' && typeof v.value==='string' ? <Markdown key={i} text={v.value}/> :
        <pre key={i}>{JSON.stringify(v.value,null,2)}</pre>)}
  </section>)}</div>;
}

