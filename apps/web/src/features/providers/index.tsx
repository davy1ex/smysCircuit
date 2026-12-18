import { useState } from 'react';
import type { FormEvent } from 'react';
import {samplingConfigSchema,inferenceOptionsSchema,providerCapabilities} from '@circuits/contracts';
import type { Provider,Dialect,Generation } from '@circuits/contracts';
import {GenerationEditor} from '../../shared/config-editors/generation.tsx';
import { api, message } from '../../shared/api.ts';

function destination(value:string) {
  try {
    const url=new URL(value);
    return {endpoint:url.origin+url.pathname.replace(/\/+$/,''),local:['localhost','127.0.0.1'].includes(url.hostname)};
  } catch {return undefined;}
}

export function ProvidersDialog({ providers, onClose, onChange,embedded=false }: { providers:Provider[]; onClose:()=>void; onChange:()=>Promise<void>; embedded?:boolean }) {
  const [selected,setSelected] = useState<Provider | null>(null);
  const [alias,setAlias] = useState('');
  const [endpoint,setEndpoint] = useState('');
  const [model,setModel] = useState('');
  const [key,setKey] = useState('');
  const [removeKey,setRemoveKey] = useState(false);
  const [stream,setStream] = useState(true);
  const [deadline,setDeadline]=useState('60');
  const [inactivity,setInactivity]=useState('60');
  const [tokens,setTokens]=useState('');
  const [dialect,setDialect]=useState<Dialect>('generic');
  const [reasoningModel,setReasoningModel]=useState(false);
  const [generation,setGeneration]=useState<Generation>({});
  const [notice,setNotice] = useState('');
  const [trust,setTrust]=useState(false);
  const [confirmProbe,setConfirmProbe] = useState(false);
  const [busy,setBusy] = useState(false);
  function select(p: Provider | null) {
    setSelected(p); setAlias(p?.alias ?? ''); setEndpoint(p?.endpoint ?? ''); setModel(p?.model ?? '');
    setStream(p?.stream ?? true); setKey(''); setRemoveKey(false); setNotice(''); setConfirmProbe(false);setTrust(false);
    setDeadline(String(p?.runtimeLimits.requestDeadlineSeconds ?? 60));
    setInactivity(String(p?.runtimeLimits.streamInactivitySeconds ?? 60));
    setTokens(p?.runtimeLimits.maxOutputTokens?.toString() ?? '');
    setDialect(p?.dialect ?? 'generic');setReasoningModel(p?.reasoningModel ?? false);setGeneration(p?.generationDefaults ?? {});
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice('');
    try {
      const p = await api<Provider>(selected ? '/providers/' + selected.id : '/providers', selected ? 'PUT' : 'POST',
        { alias, endpoint, model, stream, dialect,reasoningModel,generationDefaults:generation,runtimeLimits:{requestDeadlineSeconds:Number(deadline),streamInactivitySeconds:Number(inactivity),...(tokens?{maxOutputTokens:Number(tokens)}:{})}, ...(trust ? {trustEndpoint:true} : {}), ...(key ? {key} : {}), ...(removeKey ? {removeKey:true} : {}) });
      await onChange(); select(p); setNotice('Provider saved.');
    } catch (e) { setNotice(message(e)); } finally { setBusy(false); }
  }
  const target=destination(endpoint);
  const needsTrust=!!target && !target.local && !(selected?.trusted && selected.endpoint===target.endpoint);
  async function trustManaged() {
    if(!selected || !trust) return;
    setBusy(true);
    try {
      const p=await api<Provider>('/providers/'+selected.id+'/trust','POST',{approved:true,revision:selected.revision,endpoint:selected.endpoint});
      await onChange();select(p);setNotice('Destination trusted.');
    } catch(e) {setNotice(message(e));} finally {setBusy(false);}
  }
  async function probe() {
    if (!selected) return;
    setBusy(true);
    try {
      await api('/providers/' + selected.id + '/probe','POST',{ approved:true, revision:selected.revision, endpoint:selected.endpoint, model:selected.model, maxCalls:1, sensitivity:'non-sensitive' });
      setNotice('Connection verified with one request.');
    } catch (e) { setNotice(message(e)); } finally { setBusy(false); setConfirmProbe(false); }
  }
  const content = <>
    {!embedded && <header className="dialog-head"><div><span className="eyebrow">LOCAL CONFIGURATION</span><h2>Models &amp; Providers</h2></div><button onClick={onClose} aria-label="Close settings">×</button></header>}
    <div className="provider-body"><aside><button className={!selected ? 'active' : ''} onClick={()=>select(null)}>＋ New profile</button>
      {providers.map(p=><button key={p.id} className={selected?.id === p.id ? 'active' : ''} onClick={()=>select(p)}>{p.alias}<small>{p.model}</small></button>)}</aside>
      {selected?.managed ? <div className="managed-profile"><strong>Environment profile</strong>
        <p>{selected.endpoint} · {selected.model}</p><p>Managed through process environment variables.</p>
        <p>Request deadline {selected.runtimeLimits.requestDeadlineSeconds}s · Stream inactivity {selected.runtimeLimits.streamInactivitySeconds}s · Output limit {selected.runtimeLimits.maxOutputTokens ?? 'provider default'}</p>
        {!selected.trusted && <div className="consent"><label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {selected.endpoint} for inference</label>
          <button disabled={busy || !trust} onClick={()=>void trustManaged()}>Trust destination</button></div>}
        <button disabled={busy || !selected.trusted} onClick={()=>setConfirmProbe(true)}>Test connection</button>
        {confirmProbe && <div className="consent"><p>Authorize one non-sensitive request to {selected.endpoint} using {selected.model}?</p>
          <div className="actions"><button onClick={()=>setConfirmProbe(false)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
      </div> : <form onSubmit={save}>
        <p className="provider-help">For LM Studio, start the local server with a model loaded. Use its base URL and exact model ID below. Saving makes no model request.</p>
        <label>Alias<input required value={alias} onChange={e=>setAlias(e.target.value)} placeholder="local-model" /></label>
        <label>Endpoint base URL<input required type="url" value={endpoint} onChange={e=>{setEndpoint(e.target.value);setTrust(false);}} placeholder="http://127.0.0.1:1234/v1" /><small>For a typical LM Studio server use http://127.0.0.1:1234/v1.</small></label>
        {needsTrust && <label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {target?.endpoint} for inference</label>}
        <label>Model ID<input required value={model} onChange={e=>setModel(e.target.value)} placeholder="Exact provider model ID" /><small>Copy the model ID from your provider.</small></label>
        <label>Bearer key {selected?.hasKey && <small>Stored securely</small>}<input type="password" autoComplete="new-password" value={key} onChange={e=>{setKey(e.target.value); setRemoveKey(false);}} placeholder="Optional, write-only" /></label>
        {selected?.hasKey && <label className="check"><input type="checkbox" checked={removeKey} onChange={e=>{setRemoveKey(e.target.checked);setKey('');}} /> Remove stored key</label>}
        <label className="check"><input type="checkbox" checked={stream} onChange={e=>setStream(e.target.checked)} /> Stream responses</label>
        <details className="generation-compatibility"><summary>Generation compatibility</summary>
          <label>API dialect<select value={dialect} onChange={e=>setDialect(e.target.value as Dialect)}>
            <option value="generic">Generic compatible · assumed</option><option value="openai">OpenAI</option>
            <option value="lm-studio">LM Studio</option><option value="vllm">vLLM</option>
          </select></label>
          <label className="check"><input type="checkbox" checked={reasoningModel} onChange={e=>setReasoningModel(e.target.checked)}/> Conservative OpenAI reasoning model policy</label>
          <GenerationEditor kind="sampling" value={generation.sampling} onChange={sampling=>setGeneration(g=>({...g,sampling:samplingConfigSchema.parse(sampling)}))}/>
          <GenerationEditor kind="inference" value={generation.options} onChange={options=>setGeneration(g=>({...g,options:inferenceOptionsSchema.parse(options)}))}/>
          <details><summary>Supported fields</summary>
            {Object.entries(providerCapabilities(dialect,reasoningModel).fields).map(([key,field])=><small key={key}>{key} → {field.field}</small>)}
            {providerCapabilities(dialect,reasoningModel).warnings.map(w=><small key={w}>{w}</small>)}
          </details>
          <small>Compatibility is configured manually. Provider behavior can vary by model.</small>
        </details>
        <section className="runtime-limits" aria-label="Runtime limits"><h3>Runtime limits</h3>
          <label>Request deadline (seconds)<input type="number" required min="1" max="3600" step="1" value={deadline} onChange={e=>setDeadline(e.target.value)}/></label>
          <label>Stream inactivity (seconds)<input type="number" required min="1" max="3600" step="1" value={inactivity} onChange={e=>setInactivity(e.target.value)}/></label>
          <label>Maximum output tokens<input type="number" min="1" max="131072" step="1" placeholder="Provider default" value={tokens} onChange={e=>setTokens(e.target.value)}/></label>
          <small>The deadline covers the entire request, including streaming. Inactivity resets on generation progress. Local models can start at 300 seconds per request and 120 seconds of inactivity. Workflow active time is limited separately.</small>
          <small>Transport limits remain active. Streams allow 16 MiB total and 1 MiB per frame. Visible output is limited to 256 KiB.</small>
        </section>
        <div className="actions"><button className="primary" disabled={busy || (needsTrust && !trust)}>Save profile</button>{selected && <button type="button" disabled={busy || !selected.trusted} onClick={()=>setConfirmProbe(true)}>Test connection</button>}</div>
        {confirmProbe && selected && <div className="consent"><strong>Authorize one request?</strong><p>{selected.endpoint} · {selected.model}</p><p>Input: “Reply with OK.” Non-sensitive. Maximum 1 call.</p><div className="actions"><button type="button" onClick={()=>setConfirmProbe(false)}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
      </form>}
    </div>
  </>;
  return embedded ? content : <div className="modal-backdrop" onMouseDown={onClose}><section className="dialog provider-dialog" role="dialog" aria-modal="true" aria-label="Provider settings" onMouseDown={e=>e.stopPropagation()}>{content}</section></div>;
}
