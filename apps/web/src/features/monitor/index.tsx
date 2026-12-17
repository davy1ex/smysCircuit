import {useEffect,useState} from 'react';
import type {Manifest,Run} from '@circuits/contracts';

export function monitorTelemetry(run:Run|undefined,catalog:Manifest[]) {
  const attempts=run?.attempts ?? [];
  const models=attempts.filter(a=>catalog.some(m=>m.typeId===a.component?.type && m.version===a.component?.version && m.capabilities.includes('llm')));
  const started=models.filter(a=>a.request!==undefined);
  const completed=models.filter(a=>a.status==='succeeded' && Object.values(a.outputs ?? {}).some(v=>!!v.id));
  const usage=started.map(a=>a.usage?.total_tokens);
  const tokens=usage.length && usage.every(v=>typeof v==='number') ? (usage as number[]).reduce((a,b)=>a+b,0) : undefined;
  const active=attempts.find(a=>a.status==='waiting_for_human' || a.status==='running');
  const failure=attempts.find(a=>a.status==='failed');
  return {unique:new Set(attempts.map(a=>a.nodeId)).size,invocations:attempts.filter(a=>a.startedAt).length,completed:attempts.filter(a=>a.status==='succeeded').length,scheduled:attempts.length,
    callsStarted:run?.calls ?? 0,callsCompleted:completed.length,tokens,active,failure};
}
export function elapsedLabel(start:string|undefined,end:string|undefined,now:number) {
  if(!start) return '—';
  const ms=(end ? Date.parse(end) : now)-Date.parse(start);
  if(!Number.isFinite(ms)) return '—';
  const seconds=Math.floor(Math.max(0,ms)/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
export type MonitorActivity={nodeId:string;label?:string;status:'running'|'waiting_for_human'};
export function MonitorMetrics({run,catalog,nodeCount,activity}:{run?:Run;catalog:Manifest[];nodeCount:number;activity?:MonitorActivity|null}) {
  const [now,setNow]=useState(Date.now);
  const live=!!run && ['queued','running','waiting_for_human'].includes(run.status);
  useEffect(()=>{
    if(!live) return;
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[live]);
  const m=monitorTelemetry(run,catalog);
  const active=activity===undefined ? m.active : activity;
  const total=run ? m.scheduled : nodeCount;
  const progress=total ? Math.round(m.completed/total*100) : 0;
  return <>
    <span className="metric"><small>Elapsed</small><span title="Wall time, including human waiting">{elapsedLabel(run?.startedAt,run?.endedAt,now)}</span></span>
    <span className="metric"><small>Components</small><span>{m.unique || nodeCount} unique · {m.invocations} invocations</span>
      <span className="metric-progress" role="progressbar" aria-label="Completed components" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <i style={{width:progress+'%'}}/></span></span>
    <span className="metric" title="Completed means a committed inference output"><small>Inference</small><span>{m.callsStarted} calls started · {m.callsCompleted} completed</span></span>
    <span className="metric"><small>Usage</small><span>Tokens {m.tokens ?? 'unknown'}</span></span>
    {active && <span>{active.status==='waiting_for_human'?'Waiting':'Active'} · {active.label ?? active.nodeId}</span>}
    {m.failure && <span className="status-error" role="status">{m.failure.label ?? m.failure.nodeId} · {m.failure.error ?? run?.error ?? 'Component failed'}</span>}
  </>;
}
