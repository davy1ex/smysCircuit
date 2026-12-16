import { useEffect, useState } from 'react';
import type { PromptPreset } from '@circuits/contracts';
import { api, message } from '../../shared/api.ts';

export function PromptLibraryDialog({initial,onClose,onLoad}:{initial?:string;onClose:()=>void;onLoad?:(text:string)=>void}) {
  const [items,setItems]=useState<PromptPreset[]>([]);
  const [selected,setSelected]=useState<string>();
  const [name,setName]=useState('');
  const [content,setContent]=useState(initial ?? '');
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(false);
  const current=items.find(p=>p.id===selected);
  function choose(p?:PromptPreset) {
    setSelected(p?.id);setName(p?.name ?? '');setContent(p?.content ?? '');setEditing(!!p && !p.builtin);setError('');
  }
  async function reload() {setItems(await api<PromptPreset[]>('/prompts'));}
  useEffect(()=>{void reload().catch(e=>setError(message(e)));},[]);
  async function save(duplicate=false) {
    try {
      const update=current && !current.builtin && !duplicate;
      const p=await api<PromptPreset>(update?'/prompts/'+current.id:'/prompts',update?'PUT':'POST',{
        name:duplicate ? name+' copy' : name,content,...(update?{revision:current.revision}:{})
      });
      await reload();choose(p);
    } catch(e) {setError(message(e));}
  }
  async function remove() {
    if(!current || current.builtin || !window.confirm('Delete this preset? Existing nodes keep their copied instructions.')) return;
    try {await api('/prompts/'+current.id,'DELETE',{revision:current.revision});await reload();choose();}
    catch(e) {setError(message(e));}
  }
  return <div className="modal-backdrop"><section className="dialog provider-dialog" role="dialog" aria-label="Prompt Library">
    <div className="dialog-head"><h2>Prompt Library</h2><button onClick={onClose} aria-label="Close prompt library">×</button></div>
    <p>Loading copies instructions into the node. Existing nodes stay unchanged when presets are edited.</p>
    <div className="provider-body"><aside>
      <button onClick={()=>choose()}>New preset</button>
      {items.map(p=><button key={p.id} className={p.id===selected?'active':''} onClick={()=>choose(p)}>{p.name}<small>{p.builtin?'Built-in':'User preset'} · r{p.revision}</small></button>)}
    </aside><div className="prompt-form">
      <label>Name<input value={name} onChange={e=>setName(e.target.value)} disabled={!!current?.builtin}/></label>
      <label>Instructions<textarea rows={10} value={content} onChange={e=>setContent(e.target.value)} disabled={!!current?.builtin}/></label>
      <div className="actions">
        {onLoad && <button onClick={()=>onLoad(content)}>Load into node</button>}
        {initial!==undefined && current && !current.builtin && <button onClick={()=>setContent(initial)}>Use node instructions</button>}
        {current && <button onClick={()=>void save(true)}>Duplicate</button>}
        {current && !current.builtin && <button onClick={()=>void remove()}>Delete</button>}
        {!current?.builtin && <button className="primary" disabled={!name.trim()} onClick={()=>void save()}>{editing?'Save changes':'Create preset'}</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </div></div>
  </section></div>;
}
