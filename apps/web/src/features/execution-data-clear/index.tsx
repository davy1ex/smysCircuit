import { useEffect, useState } from 'react';
import type { ExecutionDataPreview } from '@circuits/contracts';
import { SurfaceDialog } from '../../shared/text-editor/index.tsx';
import { api, message } from '../../shared/api.ts';

export function ClearExecutionData({workflowId,onClose,onCleared}:{
  workflowId:string; onClose:()=>void; onCleared:()=>void;
}) {
  const [preview,setPreview]=useState<ExecutionDataPreview>();
  const [error,setError]=useState('');
  const [pending,setPending]=useState(false);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    let alive=true;
    void api<ExecutionDataPreview>('/workflows/'+workflowId+'/execution-data').then(data=>{
      if(alive) setPreview(data);
    }).catch(e=>{if(alive) setError(message(e));});
    return ()=>{alive=false;};
  },[workflowId,refresh]);
  function reload() {setPreview(undefined);setError('');setRefresh(n=>n+1);}
  async function clear() {
    if(!preview || pending) return;
    setPending(true);setError('');
    try {
      await api('/workflows/'+workflowId+'/execution-data','DELETE',{confirmation:workflowId,token:preview.token});
      onCleared();
    } catch(e) {setError(message(e));setPending(false);setPreview(undefined);}
  }
  return <SurfaceDialog title="Clear execution data" onClose={()=>{if(!pending) onClose();}}>
    <p>Delete the recorded runs, generated outputs, intermediate artifacts, interaction history and pinned outputs for this workflow. This cannot be undone.</p>
    <p>The workflow, configured prompts, provider settings and saved knowledge remain intact.</p>
    {preview ? <p>{preview.runCount} runs · {preview.artifactCount} artifacts · {preview.eventCount} events · {preview.interactionCount} interactions · {preview.pinCount} pins</p> : !error && <p>Loading execution data…</p>}
    {preview?.active && <p role="alert">Finish or cancel the current execution first.</p>}
    {error && <p role="alert">{error}</p>}
    <footer>
      <button disabled={pending} onClick={onClose}>Cancel</button>
      {!preview && error && <button onClick={reload}>Refresh counts</button>}
      <button className="primary" disabled={pending || !preview || preview.active || (!preview.runCount && !preview.pinCount)} onClick={()=>void clear()}>
        {pending?'Clearing…':'Clear execution data'}
      </button>
    </footer>
  </SurfaceDialog>;
}
