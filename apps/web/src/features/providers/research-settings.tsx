import {useEffect,useState} from 'react';
import {api,message} from '../../shared/api.ts';

export function ResearchProviderSettings() {
  const [configured,setConfigured]=useState(false),[key,setKey]=useState(''),[trust,setTrust]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{void api<{configured:boolean}>('/research/provider').then(v=>setConfigured(v.configured)).catch(e=>setNotice(message(e)));},[]);
  async function save(value:string|null) {
    try {
      const result=await api<{configured:boolean}>('/research/provider','PUT',{key:value,...(trust?{trustEndpoint:true}:{})});
      setConfigured(result.configured);setKey('');setTrust(false);setNotice('Search settings saved.');
    } catch(e) {setNotice(message(e));}
  }
  return <section className="settings-section"><h3>Web Search · Brave</h3>
    <p>{configured?'Key configured':'No search key configured'}. Search queries are sent to https://api.search.brave.com when authorized.</p>
    <label>Brave Search API key<input type="password" autoComplete="new-password" value={key} onChange={e=>setKey(e.target.value)}/></label>
    <label><input type="checkbox" checked={trust} onChange={e=>setTrust(e.target.checked)}/> Trust https://api.search.brave.com for search</label>
    <button disabled={!key || !trust} onClick={()=>void save(key)}>Save search key</button>
    {configured && <button onClick={()=>void save(null)}>Remove search key</button>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
