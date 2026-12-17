import {useEffect,useState} from 'react';
import {samplingConfigSchema,inferenceOptionsSchema} from '@circuits/contracts';

const parameters=[
  ['temperature','Temperature',0,2,'any'],['top_p','Top P',0,1,'any'],['top_k','Top K',1,2147483647,'1'],
  ['min_p','Min P',0,1,'any'],['seed','Seed',0,2147483647,'1'],
  ['frequency_penalty','Frequency penalty',-2,2,'any'],['presence_penalty','Presence penalty',-2,2,'any'],
  ['repetition_penalty','Repetition penalty',0.001,10,'any']
] as const;
function OptionalNumber({label,value,min,max,step,onChange}:{label:string;value:unknown;min:number;max:number;step:string;onChange:(v:number|undefined)=>void}) {
  const [draft,setDraft]=useState(value===undefined?'':String(value));
  const [error,setError]=useState('');
  useEffect(()=>{setDraft(value===undefined?'':String(value));setError('');},[value]);
  return <label className="field-row"><span>{label}</span><input type="number" aria-label={label} min={min} max={max} step={step}
    placeholder="Provider default" value={draft} onChange={e=>{
      const raw=e.target.value;setDraft(raw);
      const n=raw===''?undefined:Number(raw);
      if(n!==undefined && (!Number.isFinite(n)||n<min||n>max||step==='1'&&!Number.isInteger(n))) {setError('Outside allowed range');return;}
      setError('');onChange(n);
    }}/>{error && <small role="alert">{error}</small>}</label>;
}
export function GenerationEditor({kind,value,onChange,disabled=false}:{kind:'sampling'|'inference';value:unknown;onChange:(v:unknown)=>void;disabled?:boolean}) {
  const parsed=(kind==='sampling'?samplingConfigSchema:inferenceOptionsSchema).safeParse(value ?? {});
  const settings:Record<string,unknown>=parsed.success?parsed.data:{};
  const set=(key:string,v:unknown)=>{
    const next={...settings};if(v===undefined) delete next[key];else next[key]=v;onChange(next);
  };
  return <fieldset className="generation-editor" disabled={disabled}>
    <small>Blank values use the next configuration level or provider default.</small>
    {kind==='sampling' ? parameters.map(([key,label,min,max,step])=><OptionalNumber key={key} label={label}
      value={settings[key]} min={min} max={max} step={step} onChange={v=>{
        const next={...settings,[key]:v};if(samplingConfigSchema.safeParse(next).success) set(key,v);
      }}/>) : <>
      <OptionalNumber label="Maximum output tokens" value={settings.maxOutputTokens} min={1} max={131072} step="1" onChange={v=>set('maxOutputTokens',v)}/>
      <label className="field-stack">Stop sequences · one per line
        <textarea aria-label="Stop sequences" key={JSON.stringify(settings.stop ?? [])} defaultValue={Array.isArray(settings.stop)?settings.stop.join('\n'):''}
          onBlur={e=>{const v=e.target.value.split('\n').filter(Boolean);if(!v.length) set('stop',undefined);else if(inferenceOptionsSchema.shape.stop.safeParse(v).success) set('stop',v);}}/>
      </label>
      <label className="field-row">Include stop string in output<select aria-label="Include stop string in output"
        value={settings.include_stop_str_in_output===undefined?'':String(settings.include_stop_str_in_output)}
        onChange={e=>set('include_stop_str_in_output',e.target.value===''?undefined:e.target.value==='true')}>
        <option value="">Provider default</option><option value="true">True</option><option value="false">False</option>
      </select></label>
      <label className="field-row">Reasoning effort<select aria-label="Reasoning effort" value={String(settings.reasoning_effort ?? '')}
        onChange={e=>set('reasoning_effort',e.target.value || undefined)}>
        <option value="">Provider default</option>{['low','medium','high'].map(v=><option key={v}>{v}</option>)}
      </select></label>
    </>}
    <small>Support depends on the selected provider and model. Unsupported values fail validation before sending.</small>
  </fieldset>;
}
export function generationSummary(value:unknown) {
  if(!value || typeof value!=='object') return 'Provider defaults';
  const entries=Object.entries(value).filter(([,v])=>v!==undefined);
  return entries.length?entries.map(([k,v])=>k+' '+(Array.isArray(v)?v.join(', '):String(v))).join(' · '):'Provider defaults';
}
