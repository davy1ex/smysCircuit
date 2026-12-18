import type {CircuitNode,Manifest} from '@circuits/contracts';
export function ExposureEditor({node,manifest,onChange}:{node:CircuitNode;manifest?:Manifest;onChange:(node:CircuitNode)=>void}) {
  const controls=manifest?.operator ?? [];
  function change(id:string,patch:{label?:string;order?:number;collapsed?:boolean}|null) {
    const entries=node.operator ?? [];
    const current=entries.find(e=>e.controlId===id);
    const next=patch===null ? entries.filter(e=>e.controlId!==id) : current
      ? entries.map(e=>e.controlId===id ? {...e,...patch} : e)
      : [...entries,{controlId:id,label:node.label,order:entries.length*10,...patch}];
    onChange({...node,operator:next});
  }
  if(!controls.length) return <p>No operator controls declared.</p>;
  return <div className="exposure-editor">{controls.map(c=>{
    const entry=node.operator?.find(e=>e.controlId===c.id);
    return <div key={c.id}>{c.kind==='human' ? <p>Human interaction · always available when waiting</p> :
      <label><input type="checkbox" checked={!!entry}
      onChange={e=>change(c.id,e.target.checked?{}:null)}/> {c.id} · {c.kind}</label>}
      {entry && <><label>Display label<input aria-label={c.id+' display label'} value={entry.label} maxLength={200}
        onChange={e=>{if(e.target.value) change(c.id,{label:e.target.value});}}/></label>
        <label>Order<input aria-label={c.id+' order'} type="number" min={0} max={9999} value={entry.order}
          onChange={e=>{const n=Number(e.target.value);if(Number.isInteger(n) && n>=0 && n<=9999) change(c.id,{order:n});}}/></label>
        {c.kind==='result' && <label><input type="checkbox" checked={!!entry.collapsed}
          onChange={e=>change(c.id,{collapsed:e.target.checked})}/> Initially collapsed</label>}</>}
    </div>;
  })}</div>;
}

