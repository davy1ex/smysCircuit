import {useEffect, useRef, useState} from 'react';

export function SurfaceDialog({title,children,onClose,fullScreen=false}:{title:string;children:React.ReactNode;onClose:()=>void;fullScreen?:boolean}) {
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    const previous=document.activeElement as HTMLElement|null;
    dialog.showModal();
    return ()=>{dialog.close();previous?.focus();};
  },[]);
  return <dialog ref={ref} role="dialog" className={'surface-dialog'+(fullScreen?' full-surface':'')} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}>
    <header><h2>{title}</h2><button aria-label="Close expanded view" onClick={onClose}>×</button></header>
    {children}
  </dialog>;
}

export function ExpandedText({title,value,onSave,onClose,saveLabel='Save text',maxLength=200000}:{
  title:string;value:string;onSave:(value:string)=>void;onClose:()=>void;saveLabel?:string;maxLength?:number
}) {
  const [draft,setDraft]=useState(value);
  return <SurfaceDialog title={title} onClose={onClose} fullScreen>
    <textarea className="expanded-text" aria-label={title} autoFocus maxLength={maxLength} value={draft} onChange={e=>setDraft(e.target.value)}/>
    <footer><button onClick={onClose}>Cancel</button><button className="primary" onClick={()=>{onSave(draft);onClose();}}>{saveLabel}</button></footer>
  </SurfaceDialog>;
}

export function TextAreaField({label,value,onChange,rows=4,maxLength=200000,placeholder}:{
  label:string;value:string;onChange:(value:string)=>void;rows?:number;maxLength?:number;placeholder?:string
}) {
  const [expanded,setExpanded]=useState(false);
  return <div className="text-area-field">
    <textarea aria-label={label} rows={rows} maxLength={maxLength} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>
    <button className="expand-text" aria-label={'Expand '+label} onClick={()=>setExpanded(true)}>Expand</button>
    {expanded && <ExpandedText title={label} value={value} maxLength={maxLength} onSave={onChange} onClose={()=>setExpanded(false)}/>}
  </div>;
}
