import { useCallback, useEffect, useRef, useState } from 'react';
import type { Workflow, WorkflowRecord } from '@circuits/contracts';
import { api, ApiError, message } from '../../shared/api.ts';

export type SaveState = 'saved' | 'pending' | 'saving' | 'failed' | 'conflict';

export function useWorkflowPersistence(onSaved: (r: WorkflowRecord) => void) {
  const [record,setRecord]=useState<WorkflowRecord>();
  const [graph,setGraph]=useState<Workflow>();
  const [bindings,setBindings]=useState<Record<string,string>>({});
  const [state,setState]=useState<SaveState>('saved');
  const [error,setError]=useState('');
  const [dirty,setDirty]=useState(false);
  const recordRef=useRef<WorkflowRecord | undefined>(undefined);
  const graphRef=useRef<Workflow | undefined>(undefined);
  const bindingsRef=useRef<Record<string,string>>({});
  const viewport=useRef({x:0,y:0,zoom:1});
  const version=useRef(0), savedVersion=useRef(0);
  const contentVersion=useRef(0), savedContentVersion=useRef(0);
  const pending=useRef<Promise<WorkflowRecord | undefined> | undefined>(undefined);
  const failure=useRef<'failed'|'conflict' | undefined>(undefined);
  const timer=useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held=useRef(false);
  const clearTimer=useCallback(()=>{if(timer.current) clearTimeout(timer.current);timer.current=undefined;},[]);

  const flush=useCallback(async (retry=false):Promise<WorkflowRecord | undefined>=>{
    clearTimer();
    if (pending.current) return pending.current;
    if (failure.current==='conflict' || (failure.current && !retry)) return undefined;
    if (!recordRef.current || !graphRef.current) return undefined;
    if (savedVersion.current===version.current) return recordRef.current;
    failure.current=undefined;setError('');
    const task=(async()=>{
      while (savedVersion.current!==version.current) {
        const base=recordRef.current!, captured=version.current, content=contentVersion.current;
        const viewportOnly=content===savedContentVersion.current;
        const graph=structuredClone({...graphRef.current!,viewport:viewport.current});
        const providerBindings=structuredClone(bindingsRef.current);
        setState('saving');
        try {
          const saved=viewportOnly
            ? await api<WorkflowRecord>('/workflows/'+base.id+'/viewport','PUT',{revision:base.revision,viewport:graph.viewport})
            : await api<WorkflowRecord>('/workflows/'+base.id,'PUT',{revision:base.revision,graph,providerBindings});
          savedContentVersion.current=content;
          recordRef.current=saved;setRecord(saved);onSaved(saved);
          savedVersion.current=captured;
          const changed=version.current!==captured;
          setDirty(changed);setState(changed?'pending':'saved');
        } catch(e) {
          clearTimer();
          failure.current=e instanceof ApiError && e.code==='STALE' ? 'conflict' : 'failed';
          setState(failure.current);
          setError(e instanceof TypeError ? 'The local server could not be reached. Your edits are still in this tab. Retry when the server is available.' : message(e));
          setDirty(true);
          return undefined;
        }
      }
      return recordRef.current;
    })();
    pending.current=task;
    try {return await task;} finally {if(pending.current===task) pending.current=undefined;}
  },[clearTimer,onSaved]);

  const schedule=useCallback(()=>{
    clearTimer();
    if (!held.current && !failure.current) timer.current=setTimeout(()=>{void flush();},600);
  },[clearTimer,flush]);
  const changed=useCallback((presentationOnly=false)=>{
    version.current++;if(!presentationOnly) contentVersion.current++;setDirty(true);
    if(failure.current==='failed') {failure.current=undefined;setError('');}
    if (!failure.current) setState(pending.current?'saving':'pending');
    schedule();
  },[schedule]);
  const edit=useCallback((fn:(g:Workflow)=>Workflow)=>{
    if(!graphRef.current) return;
    const next=fn(graphRef.current);
    graphRef.current=next;setGraph(next);changed();
  },[changed]);
  const editBindings=useCallback((fn:(b:Record<string,string>)=>Record<string,string>)=>{
    const next=fn(bindingsRef.current);
    bindingsRef.current=next;setBindings(next);changed();
  },[changed]);
  const load=useCallback((r:WorkflowRecord,b:Record<string,string>)=>{
    clearTimer();
    recordRef.current=r;graphRef.current=structuredClone(r.definition);bindingsRef.current=b;
    viewport.current=r.definition.viewport;version.current=0;savedVersion.current=0;contentVersion.current=0;savedContentVersion.current=0;failure.current=undefined;
    setRecord(r);setGraph(graphRef.current);setBindings(b);setDirty(false);setState('saved');setError('');
  },[clearTimer]);
  const hold=useCallback(()=>{held.current=true;clearTimer();},[clearTimer]);
  const resume=useCallback(()=>{held.current=false;if(version.current!==savedVersion.current) schedule();},[schedule]);
  const markConflict=useCallback((reason:string)=>{
    if(version.current===savedVersion.current) {version.current++;contentVersion.current++;}
    failure.current='conflict';setDirty(true);setState('conflict');setError(reason);clearTimer();
  },[clearTimer]);
  const keepLocal=useCallback(async()=>{
    if(!recordRef.current || pending.current) return undefined;
    const latest=await api<WorkflowRecord>('/workflows/'+recordRef.current.id);
    recordRef.current=latest;setRecord(latest);onSaved(latest);
    failure.current=undefined;setError('');
    return flush(true);
  },[flush,onSaved]);

  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{if(version.current!==savedVersion.current) {e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',warn);
    return ()=>{window.removeEventListener('beforeunload',warn);clearTimer();};
  },[clearTimer]);
  return {record,graph,bindings,state,error,dirty,contentDirty:contentVersion.current!==savedContentVersion.current,recordRef,graphRef,viewport,edit,editBindings,changed,load,flush,hold,resume,keepLocal,markConflict};
}
