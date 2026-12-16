import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Provider } from '@circuits/contracts';
import { api, message } from '../../shared/api.ts';

function destination(value:string) {
  try {
    const url=new URL(value);
    return {endpoint:url.origin+url.pathname.replace(/\/+$/,''),local:['localhost','127.0.0.1'].includes(url.hostname)};
  } catch {return undefined;}
}

export function ProvidersDialog({ providers, onClose, onChange }: { providers:Provider[]; onClose:()=>void; onChange:()=>Promise<void> }) {
  const [selected,setSelected] = useState<Provider | null>(null);
  const [alias,setAlias] = useState('');
  const [endpoint,setEndpoint] = useState('');
  const [model,setModel] = useState('');
  const [key,setKey] = useState('');
  const [removeKey,setRemoveKey] = useState(false);
  const [stream,setStream] = useState(true);
  const [notice,setNotice] = useState('');
  const [trust,setTrust]=useState(false);
  const [confirmProbe,setConfirmProbe] = useState(false);
  const [busy,setBusy] = useState(false);
  function select(p: Provider | null) {
    setSelected(p); setAlias(p?.alias ?? ''); setEndpoint(p?.endpoint ?? ''); setModel(p?.model ?? '');
    setStream(p?.stream ?? true); setKey(''); setRemoveKey(false); setNotice(''); setConfirmProbe(false);setTrust(false);
  }
  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNotice('');
    try {
      const p = await api<Provider>(selected ? '/providers/' + selected.id : '/providers', selected ? 'PUT' : 'POST',
        { alias, endpoint, model, stream, ...(trust ? {trustEndpoint:true} : {}), ...(key ? {key} : {}), ...(removeKey ? {removeKey:true} : {}) });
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
  return <div className="modal-backdrop" onMouseDown={onClose}><section className="dialog provider-dialog" role="dialog" aria-modal="true" aria-label="Provider settings" onMouseDown={e=>e.stopPropagation()}>
    <header className="dialog-head"><div><span className="eyebrow">LOCAL CONFIGURATION</span><h2>Provider profiles</h2></div><button onClick={onClose} aria-label="Close settings">×</button></header>
    <div className="provider-body"><aside><button className={!selected ? 'active' : ''} onClick={()=>select(null)}>＋ New profile</button>
      {providers.map(p=><button key={p.id} className={selected?.id === p.id ? 'active' : ''} onClick={()=>select(p)}>{p.alias}<small>{p.model}</small></button>)}</aside>
      {selected?.managed ? <div className="managed-profile"><strong>Environment profile</strong>
        <p>{selected.endpoint} · {selected.model}</p><p>Managed through process environment variables.</p>
        {!selected.trusted && <div className="consent"><label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {selected.endpoint} for inference</label>
          <button disabled={busy || !trust} onClick={()=>void trustManaged()}>Trust destination</button></div>}
        <button disabled={busy || !selected.trusted} onClick={()=>setConfirmProbe(true)}>Test connection</button>
        {confirmProbe && <div className="consent"><p>Authorize one non-sensitive request to {selected.endpoint} using {selected.model}?</p>
          <div className="actions"><button onClick={()=>setConfirmProbe(false)}>Cancel</button><button className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
      </div> : <form onSubmit={save}>
        <label>Alias<input required value={alias} onChange={e=>setAlias(e.target.value)} placeholder="local-model" /></label>
        <label>Endpoint base URL<input required type="url" value={endpoint} onChange={e=>{setEndpoint(e.target.value);setTrust(false);}} placeholder="http://127.0.0.1:1234/v1" /></label>
        {needsTrust && <label className="check"><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust {target?.endpoint} for inference</label>}
        <label>Model ID<input required value={model} onChange={e=>setModel(e.target.value)} placeholder="Exact provider model ID" /></label>
        <label>Bearer key {selected?.hasKey && <small>Stored securely</small>}<input type="password" autoComplete="new-password" value={key} onChange={e=>{setKey(e.target.value); setRemoveKey(false);}} placeholder="Optional, write-only" /></label>
        {selected?.hasKey && <label className="check"><input type="checkbox" checked={removeKey} onChange={e=>{setRemoveKey(e.target.checked);setKey('');}} /> Remove stored key</label>}
        <label className="check"><input type="checkbox" checked={stream} onChange={e=>setStream(e.target.checked)} /> Stream responses</label>
        <div className="actions"><button className="primary" disabled={busy || (needsTrust && !trust)}>Save profile</button>{selected && <button type="button" disabled={busy || !selected.trusted} onClick={()=>setConfirmProbe(true)}>Test connection</button>}</div>
        {confirmProbe && selected && <div className="consent"><strong>Authorize one request?</strong><p>{selected.endpoint} · {selected.model}</p><p>Input: “Reply with OK.” Non-sensitive. Maximum 1 call.</p><div className="actions"><button type="button" onClick={()=>setConfirmProbe(false)}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={()=>void probe()}>Authorize test</button></div></div>}
        {notice && <p role="status">{notice}</p>}
      </form>}
    </div>
  </section></div>;
}
