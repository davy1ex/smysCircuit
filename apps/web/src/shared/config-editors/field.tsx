import {KnowledgeSourceField} from '../knowledge-source/index.tsx';
import type {CircuitNode,Field,Provider} from '@circuits/contracts';
import {GenerationEditor} from './generation.tsx';
import {TypedField,NumberSlider} from './typed.tsx';
import {DocumentsEditor,MessagesEditor} from './index.tsx';
import {TextAreaField} from '../text-editor/index.tsx';

export function ConfigField({node,field,connected,parameterConnections,readOnly,providers,bindings,update,selectProvider}:{
  node:CircuitNode;field:Field;connected?:string;parameterConnections?:Record<string,string>;readOnly?:boolean;providers:Provider[];bindings:Record<string,string>;
  update:(id:string,config:Record<string,unknown>)=>void;selectProvider:(id:string,key:string,provider:string)=>void
}) {
  const f=field, value=node.config[f.key];
  const change=(v:unknown)=>update(node.id,{[f.key]:v});
  if(connected && f.kind!=='sampling' && f.kind!=='inference') return <div className="connected-source">
    <p>{f.label} · connected to {connected} · connection takes precedence</p>
    <details><summary>Saved local fallback</summary><ConfigField node={node} field={field} readOnly={readOnly}
      providers={providers} bindings={bindings} update={update} selectProvider={selectProvider}/></details>
  </div>;
  if(readOnly) return <p>{f.label} · Read-only</p>;
  if(f.kind==='sampling' || f.kind==='inference') return <section><h3>{f.label}</h3>
    <GenerationEditor kind={f.kind} value={value} onChange={change} connected={parameterConnections} groupConnected={connected}/></section>;
  if(f.kind==='number' || f.kind==='boolean') return <>
    <TypedField node={node} field={f} value={value} change={change}/>
    {node.type==='core.number' && f.key==='value' && <NumberSlider node={node} change={change}/>}
  </>;
  if(f.kind==='profile-source' || f.kind==='file-source' || f.kind==='profile-target') return <KnowledgeSourceField kind={f.kind==='profile-target'?'target':f.kind==='profile-source'?'profile':'file'} config={node.config} onChange={patch=>update(node.id,patch)}/>;
  if(f.kind==='provider') return <label className="field-stack">{f.label}
    <select value={bindings[String(value ?? '')] ?? ''} onChange={e=>selectProvider(node.id,f.key,e.target.value)}>
      <option value="">{providers.find(p=>p.isDefault)?.trusted?'Use application default':'Select provider'}</option>{providers.map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
    </select></label>;
  if(f.kind==='documents') return <section><h3>{f.label}</h3><DocumentsEditor value={value} onChange={change}/></section>;
  if(f.kind==='json') return <section><h3>{f.label}</h3><MessagesEditor value={value} onChange={change}/></section>;
  if(f.kind==='mode' || f.kind==='sensitivity') return <div className="field-stack"><label>{f.label}
    <select value={String(value ?? '')} onChange={e=>change(e.target.value)}>
      {(f.options ?? ['normal','private']).map(v=><option key={v}>{v}</option>)}</select></label>
    {f.help && <small>{f.help}</small>}
    {f.optionHelp && <details><summary>Presentation preview</summary>
      {(f.options ?? []).map(v=><div key={v}><p><strong>{v}</strong> · {f.optionHelp?.[v]}</p>
        {f.optionPreview?.[v] && <span aria-hidden="true" className={'field-layout-preview '+f.optionPreview[v]}><i/><i/><i/><i/></span>}</div>)}</details>}</div>;
  if(!f.multiline) return <label className="field-stack">{f.label}<input aria-label={node.label+' '+f.label} value={String(value ?? '')}
    maxLength={f.maxLength} onChange={e=>change(e.target.value)}/></label>;
  return <label className="field-stack">{f.label}<TextAreaField label={node.label+' '+f.label} value={String(value ?? '')}
    maxLength={f.maxLength} onChange={change}/></label>;
}
