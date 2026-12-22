import {useEffect,useState} from 'react';
import {searchEndpointSchema} from '@circuits/contracts';
import type {ResearchStatus,SearchProvider} from '@circuits/contracts';
import {api,message} from './api.ts';
import {SurfaceDialog} from './text-editor/index.tsx';

export const researchStatus=()=>api<ResearchStatus>('/research/provider');
export function searchDestination(status:ResearchStatus,provider?:SearchProvider) {
  const selected=provider ?? status.provider;
  return {provider:selected,endpoint:selected==='brave'?'https://api.search.brave.com':status.searxng.endpoint,
    configured:selected==='brave'?status.brave.configured:status.searxng.configured};
}

export function ResearchProviderSettings({onConfigured}:{onConfigured?:()=>void}) {
  const [status,setStatus]=useState<ResearchStatus>(),[provider,setProvider]=useState<SearchProvider>('brave');
  const [key,setKey]=useState(''),[endpoint,setEndpoint]=useState(''),[trust,setTrust]=useState(false),[notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  function accept(result:ResearchStatus) {
    setStatus(result);setProvider(result.provider);setEndpoint(result.searxng.endpoint);
    setKey('');setTrust(false);
    window.dispatchEvent(new Event('smys-research-settings-changed'));
  }
  useEffect(()=>{void researchStatus().then(v=>{setStatus(v);setProvider(v.provider);setEndpoint(v.searxng.endpoint);})
    .catch(e=>setNotice(message(e))).finally(()=>setLoading(false));},[]);
  const valid=searchEndpointSchema.safeParse(endpoint).success;
  async function save(value?:string|null) {
    if(busy) return;
    setBusy(true);setNotice('');
    try {
      const body=provider==='brave' && value!==undefined ? {key:value,...(trust?{trustEndpoint:true}:{})} :
        {provider,...(provider==='searxng'?{endpoint,trustEndpoint:true}:{})};
      const result=await api<ResearchStatus>('/research/provider','PUT',body);
      accept(result);setNotice('Search settings saved.');
      if(result.configured) onConfigured?.();
    } catch(e) {setNotice(message(e));}
    finally {setBusy(false);}
  }
  async function test() {
    setBusy(true);setNotice('');
    try {
      const result=await api<ResearchStatus>('/research/provider/test','POST',{provider:'searxng'});
      accept(result);setNotice(result.searxng.message ?? 'Connection test finished.');
      if(result.searxng.configured) onConfigured?.();
    } catch(e) {setNotice(message(e));}
    finally {setBusy(false);}
  }
  const savedEndpoint=!!status?.searxng.endpoint && searchEndpointSchema.safeParse(endpoint).success &&
    searchEndpointSchema.parse(endpoint)===status.searxng.endpoint;
  if(loading) return <section className="settings-section" aria-label="Search providers">
    <h3>Search providers</h3><p role="status">Loading search settings…</p>
  </section>;
  return <section className="settings-section" aria-label="Search providers"><h3>Search providers</h3>
    <label>Search provider<select aria-label="Search provider" value={provider} onChange={e=>{setProvider(e.target.value as SearchProvider);setTrust(false);setNotice('');}}>
      <option value="brave">Brave</option><option value="searxng">SearXNG</option>
    </select></label>
    {provider==='brave'?<>
      <p>{status?.brave.configured?'Key configured':'No search key configured'}. Search queries are sent to https://api.search.brave.com when authorized.</p>
      <label>Brave Search API key<input autoFocus={!!onConfigured} type="password" autoComplete="new-password" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <label><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust https://api.search.brave.com for search</label>
      <button disabled={busy || !key || !trust} onClick={()=>void save(key)}>Save search key</button>
      {status?.brave.configured && <><button disabled={busy} onClick={()=>void save()}>Use Brave</button>
        <button disabled={busy} onClick={()=>void save(null)}>Remove search key</button></>}
    </>:<>
      <label>Base URL<input type="url" placeholder="http://127.0.0.1:8080" value={endpoint} onChange={e=>{setEndpoint(e.target.value);setTrust(false);}}/></label>
      {endpoint && !valid && <p role="alert">Enter a valid HTTP or HTTPS base URL without credentials, query or fragment.</p>}
      <p>Queries go to this server. Public instances can see your searches. HTTP sends data without encryption.</p>
      <label><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust this SearXNG endpoint for search</label>
      <button disabled={busy || !valid || !trust} onClick={()=>void save()}>Save SearXNG settings</button>
      <p>JSON API · {savedEndpoint ? status?.searxng.jsonStatus : 'unsaved URL'}</p>
      <button disabled={busy || !savedEndpoint} onClick={()=>void test()}>Test connection</button>
      <small>The test sends a fixed search query to the saved server.</small>
      {status?.searxng.message && savedEndpoint && <p>{status.searxng.message}</p>}
    </>}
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
