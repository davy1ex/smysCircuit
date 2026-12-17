import {useState} from 'react';
import {messagesSchema,contextConfigSchema,makeContextDocument} from '@circuits/contracts';
import {TextAreaField} from '../text-editor/index.tsx';

export function MessagesEditor({value,onChange,inline=false}:{value:unknown;onChange:(v:unknown)=>void;inline?:boolean}) {
  const parsed=messagesSchema.safeParse(value);
  const items=parsed.success ? parsed.data : [];
  function move(i:number,offset:number) {
    const next=[...items]; [next[i],next[i+offset]]=[next[i+offset]!,next[i]!];onChange(next);
  }
  return <div className="messages-editor">
    {items.map((m,i)=><div key={i}>
      <select aria-label={'Message '+(i+1)+' role'} value={m.role} onChange={e=>onChange(items.map((x,j)=>j===i?{...x,role:e.target.value}:x))}>
        <option value="user">User</option><option value="assistant">Assistant</option>
      </select>
      {inline ? <textarea aria-label={'Message '+(i+1)+' content'} value={m.content}
        onChange={e=>onChange(items.map((x,j)=>j===i?{...x,content:e.target.value}:x))}/> :
        <TextAreaField label={'Message '+(i+1)+' content'} value={m.content} onChange={content=>onChange(items.map((x,j)=>j===i?{...x,content}:x))}/>}
      <button disabled={!i} onClick={()=>move(i,-1)}>↑</button>
      <button disabled={i===items.length-1} onClick={()=>move(i,1)}>↓</button>
      <button onClick={()=>onChange(items.filter((_,j)=>j!==i))}>Remove</button>
    </div>)}
    <button onClick={()=>onChange([...items,{role:'user',content:''}])}>Add message</button>
  </div>;
}

export function DocumentsEditor({value,onChange,inline=false}:{value:unknown;onChange:(v:unknown)=>void;inline?:boolean}) {
  const parsed=contextConfigSchema.safeParse({documents:value});
  const docs=parsed.success ? parsed.data.documents : [];
  const [expanded,setExpanded]=useState<Set<string>>(()=>new Set(docs[0]?[docs[0].sourceId]:[]));
  const [resolved,setResolved]=useState<string>();
  const change=(next:typeof docs)=>{setResolved(undefined);onChange(next);};
  function move(i:number,offset:number) {
    const next=[...docs];[next[i],next[i+offset]]=[next[i+offset]!,next[i]!];change(next);
  }
  function toggle(id:string) {
    setExpanded(old=>{const next=new Set(old);if(next.has(id)) next.delete(id);else next.add(id);return next;});
  }
  async function inspect() {
    if(resolved!==undefined) {setResolved(undefined);return;}
    setResolved(JSON.stringify(await Promise.all(docs.map(makeContextDocument)),null,2));
  }
  return <div className="documents-editor">
    {docs.map((d,i)=><div className="document-item" key={d.sourceId}>
      <button className="document-toggle" aria-expanded={expanded.has(d.sourceId)} onClick={()=>toggle(d.sourceId)}>
        {expanded.has(d.sourceId)?'▾':'▸'} {i+1}. {d.label} · {d.sensitivity}
      </button>
      {expanded.has(d.sourceId) && <div className="document-fields">
        <label className="field-stack">Title<input aria-label={'Document '+(i+1)+' title'} value={d.label} maxLength={200}
          onChange={e=>change(docs.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/></label>
        {inline ? <textarea aria-label={'Document '+(i+1)+' text'} value={d.text}
          onChange={e=>change(docs.map((x,j)=>j===i?{...x,text:e.target.value}:x))}/> :
          <TextAreaField label={'Document '+(i+1)+' text'} value={d.text}
            onChange={text=>change(docs.map((x,j)=>j===i?{...x,text}:x))}/>}
        <label className="field-row">Sensitivity<select aria-label={'Document '+(i+1)+' sensitivity'} value={d.sensitivity}
          onChange={e=>change(docs.map((x,j)=>j===i?{...x,sensitivity:e.target.value as 'normal'|'private'}:x))}>
          <option value="normal">Normal</option><option value="private">Private</option>
        </select></label>
      </div>}
      <div className="document-actions">
        <button aria-label={'Move document '+(i+1)+' up'} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
        <button aria-label={'Move document '+(i+1)+' down'} disabled={i===docs.length-1} onClick={()=>move(i,1)}>↓</button>
        <button aria-label={'Remove document '+(i+1)} onClick={()=>change(docs.filter((_,j)=>j!==i))}>Remove</button>
      </div>
    </div>)}
    <button disabled={docs.length>=200} onClick={()=>{
      const sourceId=crypto.randomUUID();
      change([...docs,{sourceId,label:'Text '+(docs.length+1),text:'',sensitivity:'normal'}]);
      setExpanded(old=>new Set([...old,sourceId]));
    }}>Add Text</button>
    <button onClick={()=>void inspect()}>{resolved===undefined?'Inspect resolved context':'Hide resolved context'}</button>
    {resolved!==undefined && <pre className="monitor-text">{resolved}</pre>}
  </div>;
}
