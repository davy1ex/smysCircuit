import type {ReactNode} from 'react';
import type {CircuitNode,Field,Manifest,Provider} from '@circuits/contracts';
import {generationSummary} from './generation.tsx';

export function PresentedFields({node,manifest,connected={},provider,render}:{node:CircuitNode;manifest:Manifest;
  connected?:Record<string,string>;provider?:Provider;render:(field:Field)=>ReactNode}) {
  const meta=manifest.presentation?.fields ?? {};
  const fields=manifest.fields.filter(f=>{
    const when=meta[f.key]?.when;
    return !when || node.config[when.field]===when.equals;
  }).sort((a,b)=>(meta[a.key]?.order ?? manifest.fields.indexOf(a))-(meta[b.key]?.order ?? manifest.fields.indexOf(b)));
  const advanced=(f:Field)=>meta[f.key]?.level==='advanced' || (!meta[f.key] && (f.kind==='sampling' || f.kind==='inference'));
  const groups=new Map<string,Field[]>();
  for(const field of fields.filter(advanced)) {
    const group=meta[field.key]?.group ?? field.label;
    groups.set(group,[...(groups.get(group) ?? []),field]);
  }
  const summary=(f:Field)=>{
    if(connected[f.overriddenBy ?? '']) return 'Connected · local fallback';
    if(f.kind!=='sampling' && f.kind!=='inference') {
      const value=node.config[f.key];
      return f.kind==='number' || f.kind==='boolean' || f.kind==='mode' ? f.label+' · '+String(value ?? 'Default') :
        value===undefined || value==='' ? 'Empty' : 'Configured';
    }
    const group=f.kind==='sampling'?'sampling':'options';
    const parameters=(manifest.parameterPorts ?? []).filter(p=>p.field===f.key && connected[p.id]);
    const controlled=Object.fromEntries(parameters.map(p=>[p.key,connected[p.id]!]));
    const defaults=provider?.generationDefaults?.[group] ?? {};
    const local=node.config[f.key] && typeof node.config[f.key]==='object' ? node.config[f.key] as Record<string,unknown> : {};
    const inherited=Object.fromEntries(Object.entries(defaults).filter(([k,v])=>v!==undefined && local[k]===undefined && !controlled[k]));
    const own=generationSummary(Object.fromEntries(Object.entries(local).filter(([k])=>!controlled[k])),controlled);
    const inheritedText=Object.keys(inherited).length ? 'Profile · '+generationSummary(inherited) : '';
    return [own==='Provider defaults'?'':own,inheritedText].filter(Boolean).join(' · ') || 'Provider defaults · effective value unknown';
  };
  const content=(field:Field)=><div key={field.key} className="presented-field">
    {render(field)}{meta[field.key]?.required && <small>Required</small>}{meta[field.key]?.hint && <small>{meta[field.key]?.hint}</small>}</div>;
  return <div className="presented-fields">
    {fields.filter(f=>!advanced(f)).map(content)}
    {[...groups].map(([group,items])=><details key={group} className="advanced-fields">
      <summary><span role="heading" aria-level={3}>{group==='Sampling'?'Sampling parameters':group}</span> <small>{items.map(summary).join(' / ')}</small></summary>
      {items.map(content)}
    </details>)}
  </div>;
}

export function ProviderLimits({provider,connected}:{provider?:Provider;connected?:boolean}) {
  if(connected || !provider) return null;
  const limits=provider.runtimeLimits;
  return <details className="advanced-fields"><summary>Runtime limits <small>Profile · {limits.requestDeadlineSeconds}s deadline</small></summary>
    <p>Request deadline · {limits.requestDeadlineSeconds}s</p>
    <p>Stream inactivity · {limits.streamInactivitySeconds}s</p>
    {limits.maxOutputTokens!==undefined && <p>Output ceiling · {limits.maxOutputTokens} tokens</p>}
  </details>;
}
