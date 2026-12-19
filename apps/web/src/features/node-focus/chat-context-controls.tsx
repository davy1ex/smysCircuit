import {useEffect,useState} from 'react';
import type {ChatKnowledgeSource,HumanProfile,LocalTextFile,Run} from '@circuits/contracts';

export type ChatPreferences={excluded:string[];knowledge:ChatKnowledgeSource[];partial?:string};
export function useChatPreferences(key:string,run?:Run,initialExcluded?:string[]) {
  const storage='smys.chat.context.v1.'+key;
  const [prefs,setPrefs]=useState<ChatPreferences>(()=>{
    try {const saved=localStorage.getItem(storage);if(saved) return JSON.parse(saved) as ChatPreferences;} catch {/* Use recorded selection. */}
    return {excluded:run?.scope?.excludedConversationEvents ?? [],knowledge:run?.scope?.chatKnowledge ?? []};
  });
  useEffect(()=>{
    if(!initialExcluded?.length) return;
    try {if(localStorage.getItem(storage)) return;} catch {/* Optional storage. */}
    setPrefs(old=>{
      const next={...old,excluded:[...new Set([...old.excluded,...initialExcluded])]};
      try {localStorage.setItem(storage,JSON.stringify(next));} catch {/* Optional storage. */}
      return next;
    });
  },[storage,JSON.stringify(initialExcluded)]);
  function update(next:ChatPreferences) {
    setPrefs(next);
    try {localStorage.setItem(storage,JSON.stringify(next));} catch {/* Selection remains in this view. */}
  }
  return {prefs,update,toggle:(id:string)=>update({...prefs,excluded:prefs.excluded.includes(id)?prefs.excluded.filter(x=>x!==id):[...prefs.excluded,id]})};
}

export function ChatKnowledgePicker({sources,change,profiles,files,error}:{sources:ChatKnowledgeSource[];change:(s:ChatKnowledgeSource[])=>void;
  profiles:HumanProfile[];files:LocalTextFile[];error:string}) {
  function key(s:ChatKnowledgeSource) {return s.kind==='profile'?'profile:'+s.profileId+'/'+s.sectionId:s.kind==='file'?'file:'+s.fileId:'artifact:'+s.artifactId;}
  function row(source:ChatKnowledgeSource,label:string,privateSource:boolean) {
    const selected=sources.some(s=>key(s)===key(source));
    return <label key={key(source)}><input type="checkbox" checked={selected} disabled={!selected && sources.length>=10}
      onChange={e=>change(e.target.checked?[...sources,source.kind==='artifact'?source:{...source,allowPrivate:privateSource}]:sources.filter(s=>key(s)!==key(source)))}/>
      {label}{privateSource?' · private':''}</label>;
  }
  return <section className="chat-knowledge-picker"><h4>Knowledge sources</h4>
    <p>Select sources for the next request. Selecting a private source enables its use in this chat. External transfer requires approval.</p>
    {profiles.flatMap(p=>p.sections.map(s=>row({kind:'profile',profileId:p.id,sectionId:s.id,allowPrivate:false},p.name+' / '+s.name,s.sensitivity==='private')))}
    {files.map(f=>row({kind:'file',fileId:f.id,allowPrivate:false},f.name,f.sensitivity==='private'))}
    {sources.filter(s=>s.kind==='profile'?!profiles.some(p=>p.id===s.profileId && p.sections.some(x=>x.id===s.sectionId)):s.kind==='file'?!files.some(f=>f.id===s.fileId):false).map(s=><p key={key(s)}>Unavailable · {key(s)}
      <button onClick={()=>change(sources.filter(x=>key(x)!==key(s)))}>Remove</button></p>)}
    {!profiles.length && !files.length && <small>No local Knowledge sources available.</small>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
