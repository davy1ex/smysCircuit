import {ResearchProviderSettings} from '../../shared/research-settings.tsx';
import { useState,useEffect,useRef } from 'react';
import {CallMetrics} from '../../entities/inference-metrics/index.tsx';
import type {InferenceMetrics} from '@circuits/contracts';
import type { FormEvent } from 'react';
import {samplingConfigSchema,inferenceOptionsSchema,providerCapabilities,modelPriceSchema} from '@circuits/contracts';
import type { Provider,Dialect,Generation } from '@circuits/contracts';
import {GenerationEditor} from '../../shared/config-editors/generation.tsx';
import { api, message, ApiError } from '../../shared/api.ts';

const emptyPrice=()=>({input:'',output:'',currency:'',source:''});
function destination(value:string) {
  try {
    const url=new URL(value);
    return {endpoint:url.origin+url.pathname.replace(/\/+$/,''),local:['localhost','127.0.0.1'].includes(url.hostname)};
  } catch {return undefined;}
}

function ProbeHistory({id,refresh}:{id:string;refresh:number}) {
  const [rows,setRows]=useState<{status:string;at:string;metrics?:InferenceMetrics}[]>([]);
  useEffect(()=>{
    let current=true;
    void api<{status:string;at:string;metrics?:InferenceMetrics}[]>('/providers/'+id+'/probes')
      .then(data=>{if(current) setRows(data);}).catch(()=>{if(current) setRows([]);});
    return ()=>{current=false;};
  },[id,refresh]);
  if(!rows.length) return null;
  return <details><summary>Connection test history</summary>{rows.map((r,i)=><div key={i}>
    <p>{new Date(r.at).toLocaleString()} · {r.status}</p>
    {r.metrics && <CallMetrics attempt={{nodeId:'probe',status:'succeeded',inputs:{},metrics:r.metrics}}/>}
  </div>)}</details>;
}

export function ProvidersDialog({ providers, onClose, onChange,embedded=false }: { providers:Provider[]; onClose:()=>void; onChange:()=>Promise<void>; embedded?:boolean }) {
  const [probeRefresh,setProbeRefresh]=useState(0);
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
  const [windowTokens,setWindowTokens]=useState('');
  const [dialect,setDialect]=useState<Dialect>('generic');
  const [reasoningModel,setReasoningModel]=useState(false);
  const [streamUsage,setStreamUsage]=useState(false);
  const initialized=useRef(false);
  const [price,setPrice]=useState(emptyPrice);
  const [generation,setGeneration]=useState<Generation>({});
  const [notice,setNotice] = useState('');
  const [trust,setTrust]=useState(false);
  const [confirmProbe,setConfirmProbe] = useState(false);
  const [busy,setBusy] = useState(false);
  const [preset,setPreset]=useState('');
  const [models,setModels]=useState<string[]|null>(null);
  const [diagnostic,setDiagnostic]=useState('');
  const [savedSignature,setSavedSignature]=useState('');
  const signature=JSON.stringify([alias,endpoint,model,stream,dialect,reasoningModel,streamUsage,generation,deadline,inactivity,tokens,windowTokens,key,removeKey,price]);
  const saved=!!selected && signature===savedSignature;
  useEffect(()=>{
    if(!initialized.current && providers.length) {
      initialized.current=true;select(providers.find(p=>p.isDefault) ?? providers[0]!);
    }
  },[providers]);
  function showError(e:unknown,operation:'profile'|'discovery'='profile') {
    const detail=message(e);
    const status=detail.match(/HTTP (\d+)/)?.[1];
    const advice:Record<string,string>={
      '400':operation==='discovery'?'Check the base URL and the server’s model listing API.':'Check the API dialect and generation parameters in Advanced.',
      '401':'Check the API key and save the profile again.',
      '404':'Check the base URL and model ID.',
      '429':'Check the provider rate limit or quota and try again later.'
    };
    const code=e instanceof ApiError?e.code:'';
    setNotice((status && advice[status]) || (code==='PROVIDER_CONNECTION'
      ? 'Check that the server is running and the base URL is reachable.'
      : code==='REQUEST_DEADLINE' || code==='STREAM_INACTIVITY' || /timed out/i.test(detail)
        ? 'The server timed out. Check its availability or increase the deadline in Advanced.'
        : code==='GENERATION' ? 'Review the API dialect and generation parameters in Advanced.'
        : 'Check the profile settings and try again.'));
    setDiagnostic((e instanceof ApiError ? e.code+' · ' : '')+detail);
  }
  function applyPreset(value:string) {
    setPreset(value);setModels(null);setNotice('');setDiagnostic('');
    const presets:Record<string,{name:string;url:string;dialect:Dialect}>={
      lm:{name:'LM Studio',url:'http://127.0.0.1:1234/v1',dialect:'lm-studio'},
      openai:{name:'OpenAI',url:'https://api.openai.com/v1',dialect:'openai'},
      custom:{name:'Custom',url:'',dialect:'generic'}
    };
    const p=presets[value];if(!p) return;
    if(!selected) {setAlias(p.name);setModel('');setKey('');}
    setPrice(emptyPrice());setWindowTokens('');setEndpoint(p.url);setDialect(p.dialect);setTrust(false);setReasoningModel(false);
  }
  async function discover() {
    setBusy(true);setNotice('');setDiagnostic('');
    try {
      const useStored=selected && selected.endpoint===destination(endpoint)?.endpoint && !key && !removeKey;
      const result=useStored
        ? await api<{supported:boolean;models:string[]}>('/providers/'+selected.id+'/models','POST',{revision:selected.revision})
        : await api<{supported:boolean;models:string[]}>('/provider-model-discovery','POST',{
          endpoint,...(key?{key}:{}),...(trust || (selected?.trusted && selected.endpoint===destination(endpoint)?.endpoint)?{trustEndpoint:true}:{})
        });
      setModels(result.models);
      setNotice(result.supported ? (result.models.length ? 'Models discovered. Select a model or enter its ID.' : 'No models returned. Enter a model ID manually.') : 'This endpoint does not expose /models. Enter a model ID manually.');
    } catch(e) {showError(e,'discovery');} finally {setBusy(false);}
  }
  async function makeDefault() {
    if(!selected) return;
    setBusy(true);
    try {
      const p=await api<Provider>('/providers/'+selected.id+'/default',selected.isDefault?'DELETE':'PUT',{revision:selected.revision});
      await onChange();setSelected(p);setNotice(selected.isDefault?'Default provider cleared.':'Default provider selected.');
    } catch(e) {showError(e);} finally {setBusy(false);}
  }
  function select(p: Provider | null) {
    initialized.current=true;
    setModels(null);setDiagnostic('');setPreset(p?.dialect==='lm-studio'?'lm':p?.dialect==='openai'?'openai':p?'custom':'');
    setSavedSignature(p ? JSON.stringify([p.alias,p.endpoint,p.model,p.stream,p.dialect ?? 'generic',p.reasoningModel ?? false,p.streamUsage ?? false,p.generationDefaults ?? {},String(p.runtimeLimits.requestDeadlineSeconds),String(p.runtimeLimits.streamInactivitySeconds),p.runtimeLimits.maxOutputTokens?.toString() ?? '',p.runtimeLimits.contextWindowTokens?.toString() ?? '','',false,
      p.price?{input:String(p.price.inputPerMillion),output:String(p.price.outputPerMillion),currency:p.price.currency,source:p.price.source}:emptyPrice()]) : '');
    setPrice(p?.price?{input:String(p.price.inputPerMillion),output:String(p.price.outputPerMillion),currency:p.price.currency,source:p.price.source}:emptyPrice());
    setSelected(p); setAlias(p?.alias ?? ''); setEndpoint(p?.endpoint ?? ''); setModel(p?.model ?? '');
    setStream(p?.stream ?? true); setKey(''); setRemoveKey(false); setNotice(''); setConfirmProbe(false);setTrust(false);
    setDeadline(String(p?.runtimeLimits.requestDeadlineSeconds ?? 60));
    setInactivity(String(p?.runtimeLimits.streamInactivitySeconds ?? 60));
    setTokens(p?.runtimeLimits.maxOutputTokens?.toString() ?? '');
    setWindowTokens(p?.runtimeLimits.contextWindowTokens?.toString() ?? '');
    setDialect(p?.dialect ?? 'generic');setReasoningModel(p?.reasoningModel ?? false);setStreamUsage(p?.streamUsage ?? false);setGeneration(p?.generationDefaults ?? {});
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice('');
    try {
      const configuredPrice=Object.values(price).some(Boolean)
        ? modelPriceSchema.parse({inputPerMillion:price.input===''?NaN:Number(price.input),outputPerMillion:price.output===''?NaN:Number(price.output),currency:price.currency,source:price.source}) : null;
      const p = await api<Provider>(selected ? '/providers/' + selected.id : '/providers', selected ? 'PUT' : 'POST',
        { alias, endpoint, model, stream, price:configuredPrice, dialect,reasoningModel,streamUsage,generationDefaults:generation,runtimeLimits:{requestDeadlineSeconds:Number(deadline),streamInactivitySeconds:Number(inactivity),...(tokens?{maxOutputTokens:Number(tokens)}:{}),...(windowTokens?{contextWindowTokens:Number(windowTokens)}:{})}, ...(trust ? {trustEndpoint:true} : {}), ...(key ? {key} : {}), ...(removeKey ? {removeKey:true} : {}) });
      await onChange(); select(p); setNotice('Provider saved.');
    } catch (e) { showError(e); } finally { setBusy(false); }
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
    setBusy(true);setDiagnostic('');
    try {
      await api('/providers/' + selected.id + '/probe','POST',{ approved:true, revision:selected.revision, endpoint:selected.endpoint, model:selected.model, maxCalls:1, sensitivity:'non-sensitive' });
      setNotice('Connection verified with one request.');
    } catch (e) { showError(e); } finally { setBusy(false); setConfirmProbe(false);setProbeRefresh(v=>v+1); }
  }
  const content = <>
    <ResearchProviderSettings/>
    {!embedded && <header className="dialog-head"><div><span className="eyebrow">LOCAL CONFIGURATION</span><h2>Models &amp; Providers</h2></div><button onClick={onClose} aria-label="Close settings">×</button></header>}
    <div className="provider-body"><aside><button className={!selected ? 'active' : ''} onClick={()=>select(null)}>＋ New profile</button>
      {providers.map(p=><button key={p.id} className={selected?.id === p.id ? 'active' : ''} onClick={()=>select(p)}>{p.alias}<small>{p.model}{p.isDefault?' · Default':''}</small></button>)}</aside>
      {selected?.managed ? <div className="managed-profile"><strong>Environment profile</strong>
        <p>{selected.endpoint} · {selected.model}</p><p>Managed through process environment variables.</p>
        <p>Request deadline {selected.runtimeLimits.requestDeadlineSeconds}s · Stream inactivity {selected.runtimeLimits.streamInactivitySeconds}s · Output limit {selected.runtimeLimits.maxOutputTokens ?? 'provider default'}</p>
        {!selected.trusted && <div className="consent"><label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {selected.endpoint} for inference</label>
          <button disabled={busy || !trust} onClick={()=>void trustManaged()}>Trust destination</button></div>}
        <div className="provider-tools">
          <button disabled={busy || !selected.trusted} onClick={()=>void discover()}>Discover models</button>
          <button disabled={busy || (!selected.trusted && !selected.isDefault)} onClick={()=>void makeDefault()}>{selected.isDefault?'Clear default':'Set as default'}</button>
        </div>
        {models && <p>{models.length?models.join(', '):'No models available from /models.'}</p>}
        <button disabled={busy || !selected.trusted || !saved} onClick={()=>setConfirmProbe(true)}>Test connection</button>
        {confirmProbe && <div className="consent"><p>Authorize one non-sensitive request to {selected.endpoint} using {selected.model}?</p>
          <div className="actions"><button onClick={()=>setConfirmProbe(false)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
      </div> : <form onSubmit={save}>
        <div className="provider-intro"><span className="eyebrow">MODEL CONNECTION</span><h3>{selected?'Connection profile':'Connect a model'}</h3>
          <p>Choose a preset, enter your model ID, then save. For local servers, start the server and load a model first.</p></div>
        <div className="provider-pair"><label>Connection preset<select value={preset} onChange={e=>applyPreset(e.target.value)}>
          <option value="">Choose a preset</option><option value="lm">LM Studio</option><option value="openai">OpenAI</option><option value="custom">Custom OpenAI-compatible</option>
        </select></label>
        <label>Profile name<input aria-label="Alias" required value={alias} onChange={e=>setAlias(e.target.value)} placeholder="Local model" /></label></div>
        <label>Endpoint base URL<input required type="url" value={endpoint} onChange={e=>{setEndpoint(e.target.value);setWindowTokens('');setPrice(emptyPrice());setTrust(false);}} placeholder="http://127.0.0.1:1234/v1" /><small>For a typical LM Studio server use http://127.0.0.1:1234/v1.</small></label>
        {needsTrust && <label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {target?.endpoint} for model requests</label>}
        <label>Model ID<input required value={model} onChange={e=>{setModel(e.target.value);setWindowTokens('');setPrice(emptyPrice());}} placeholder="Exact provider model ID" /><small>Copy the model ID from your provider.</small></label>
        <label>Bearer key {selected?.hasKey && <small>Stored securely</small>}<input type="password" autoComplete="new-password" value={key} onChange={e=>{setKey(e.target.value); setRemoveKey(false);}} placeholder="Optional, write-only" /></label>
        {selected?.hasKey && <label className="check"><input type="checkbox" checked={removeKey} onChange={e=>{setRemoveKey(e.target.checked);setKey('');}} /> Remove stored key</label>}
        {models && models.length>0 && <label>Discovered models<select value="" onChange={e=>{setModel(e.target.value);setWindowTokens('');setPrice(emptyPrice());setNotice('Save the selected model to apply it.');}}>
          <option value="">Choose a model</option>{models.map(m=><option key={m} value={m}>{m}</option>)}</select></label>}
        <div className="provider-tools">
          <button type="button" disabled={busy || !target || (needsTrust && !trust)} onClick={()=>void discover()}>Discover models</button>
          {selected && <>
          <button type="button" disabled={busy || (!selected.trusted && !selected.isDefault)} onClick={()=>void makeDefault()}>{selected.isDefault?'Clear default':'Set as default'}</button>
          {!saved && <small>Save changes before testing the connection.</small>}</>}
        </div>
        {selected && <small>The application default is used by chats and workflows without an explicit model binding.</small>}
        <p className="provider-capabilities">Chat Completions · {stream?'Streaming enabled':'Non-streaming'} · {dialect}. {dialect==='generic'?'Basic sampling compatibility is assumed.':'Parameter mappings follow the selected dialect.'} Model capabilities are unverified. See Advanced for supported parameters.</p>
        <details className="generation-compatibility"><summary>Model pricing</summary>
          <p>Optional tariff per million tokens. Leave all fields blank when unknown. Enter 0 explicitly for a free model.</p>
          <label>Input price per million<input type="number" min="0" step="any" value={price.input} onChange={e=>setPrice(p=>({...p,input:e.target.value}))}/></label>
          <label>Output price per million<input type="number" min="0" step="any" value={price.output} onChange={e=>setPrice(p=>({...p,output:e.target.value}))}/></label>
          <label>Currency code<input maxLength={3} placeholder="USD" value={price.currency} onChange={e=>setPrice(p=>({...p,currency:e.target.value.toUpperCase()}))}/></label>
          <label>Price source<input maxLength={200} placeholder="Provider price list or local estimate" value={price.source} onChange={e=>setPrice(p=>({...p,source:e.target.value}))}/></label>
        </details>
        <details className="generation-compatibility"><summary>Advanced · API and runtime settings</summary>
          <label>Context window tokens<input type="number" min="1" max="2147483647" step="1" value={windowTokens} onChange={e=>setWindowTokens(e.target.value)}/><small>Optional model limit from your provider. Leave blank when unknown.</small></label>
          <label className="check"><input type="checkbox" checked={stream} onChange={e=>setStream(e.target.checked)} /> Stream responses</label>
          <label className="check"><input type="checkbox" checked={dialect==='openai' || streamUsage} disabled={dialect==='openai'} onChange={e=>setStreamUsage(e.target.checked)}/> Request streaming token usage</label>
          <small>OpenAI requests usage automatically. Enable this for compatible servers that support stream_options. Usage appears only when the server returns it.</small>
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
        </details>
        <div className="actions"><button className="primary" disabled={busy || (needsTrust && !trust)}>Save profile</button>{selected && <button type="button" disabled={busy || !selected.trusted || !saved} onClick={()=>setConfirmProbe(true)}>Test connection</button>}</div>
        {confirmProbe && selected && <div className="consent"><strong>Authorize one request?</strong><p>{selected.endpoint} · {selected.model}</p><p>Input: “Reply with OK.” Non-sensitive. Maximum 1 call.</p><div className="actions"><button type="button" onClick={()=>setConfirmProbe(false)}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
        {diagnostic && <details><summary>Technical diagnostics</summary><pre>{diagnostic}</pre></details>}
      </form>}
    </div>
    {selected && <ProbeHistory key={selected.id} id={selected.id} refresh={probeRefresh}/>}
  </>;
  return embedded ? content : <div className="modal-backdrop" onMouseDown={onClose}><section className="dialog provider-dialog" role="dialog" aria-modal="true" aria-label="Provider settings" onMouseDown={e=>e.stopPropagation()}>{content}</section></div>;
}
