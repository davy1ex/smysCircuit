import {useEffect,useState} from 'react';
import {api,message} from './api.ts';
import {SurfaceDialog} from './text-editor/index.tsx';

export type ResearchStatus={provider:'brave';endpoint:string;configured:boolean};
export const researchStatus=()=>api<ResearchStatus>('/research/provider');

export function ResearchProviderSettings({onConfigured}:{onConfigured?:()=>void}) {
  const [configured,setConfigured]=useState(false),[key,setKey]=useState(''),[trust,setTrust]=useState(false),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{void researchStatus().then(v=>setConfigured(v.configured)).catch(e=>setNotice(message(e)));},[]);
  async function save(value:string|null) {
    if(busy) return;
    setBusy(true);setNotice('');
    try {
      const result=await api<ResearchStatus>('/research/provider','PUT',{key:value,...(trust?{trustEndpoint:true}:{})});
      setConfigured(result.configured);setKey('');setTrust(false);setNotice('Search settings saved.');
      window.dispatchEvent(new Event('smys-research-settings-changed'));
      if(result.configured && value) onConfigured?.();
    } catch(e) {setNotice(message(e));}
    finally {setBusy(false);}
  }
  return <section className="settings-section"><h3>Web Search · Brave</h3>
    <p>{configured?'Key configured':'No search key configured'}. Search queries are sent to https://api.search.brave.com when authorized.</p>
    <label>Brave Search API key<input autoFocus={!!onConfigured} type="password" autoComplete="new-password" value={key} onChange={e=>setKey(e.target.value)}/></label>
    <label><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust https://api.search.brave.com for search</label>
    <button disabled={busy || !key || !trust} onClick={()=>void save(key)}>Save search key</button>
    {configured && <button disabled={busy} onClick={()=>void save(null)}>Remove search key</button>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
export function BraveSettingsDialog({close,configured}:{close:()=>void;configured:()=>void}) {
  return <SurfaceDialog title="Brave Search settings" onClose={close}>
    <p>Configure the Web Search provider used by Models &amp; Providers.</p>
    <ResearchProviderSettings onConfigured={configured}/>
    <footer><button onClick={close}>Close settings</button></footer>
  </SurfaceDialog>;
}
