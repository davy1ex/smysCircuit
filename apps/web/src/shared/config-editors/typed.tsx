import {useEffect,useState} from 'react';
import {numberConfig} from '@circuits/contracts';
import type {CircuitNode,Field} from '@circuits/contracts';

export function TypedField({node,field,value,change}:{node:CircuitNode;field:Field;value:unknown;change:(v:unknown)=>void}) {
  const [draft,setDraft]=useState(value===undefined?'':String(value));
  const [error,setError]=useState('');
  useEffect(()=>{setDraft(value===undefined?'':String(value));setError('');},[value]);
  if(field.kind==='boolean') return <label className="field-row typed-toggle">
    <span>{field.label}</span><input type="checkbox" checked={value===true} onChange={e=>{
      const next=e.target.checked;
      if(node.type==='core.number' && !numberConfig.safeParse({...node.config,[field.key]:next}).success) {
        setError('Set distinct minimum and maximum before enabling the slider.');return;
      }
      setError('');change(next);
    }}/>{error && <small role="alert">{error}</small>}</label>;
  function edit(raw:string) {
    setDraft(raw);
    const next=raw.trim()===''?undefined:Number(raw);
    if(next!==undefined && !Number.isFinite(next)) {setError('Enter a finite number');return;}
    if(node.type==='core.number' && !numberConfig.safeParse({...node.config,[field.key]:next}).success) {
      setError('Check value, bounds and positive step');return;
    }
    if(next!==undefined && (field.min!==undefined && next<field.min || field.max!==undefined && next>field.max)) {
      setError('Value outside range');return;
    }
    setError('');change(next);
  }
  return <label className="field-stack typed-number"><span>{field.label}</span>
    <input type="number" aria-label={node.label+' '+field.label} step={field.step ?? 'any'} value={draft} onChange={e=>edit(e.target.value)}/>
    {error && <small role="alert">{error}</small>}
  </label>;
}
export function NumberSlider({node,change}:{node:CircuitNode;change:(v:unknown)=>void}) {
  const c=numberConfig.safeParse(node.config);
  if(!c.success || !c.data.slider || c.data.min===undefined || c.data.max===undefined) return null;
  return <input className="number-slider" aria-label={node.label+' slider'} type="range" min={c.data.min} max={c.data.max}
    step={c.data.step ?? 'any'} value={c.data.value} onChange={e=>change(Number(e.target.value))}/>;
}
