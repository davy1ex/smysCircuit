import { useState } from 'react';
import type { Run, RunEvent } from '@circuits/contracts';

const descriptions:Record<string,string>={
  'run.queued':'Run queued','run.started':'Run started','run.terminal':'Run finished',
  'node.started':'Node started','node.terminal':'Node finished','node.reused':'Pinned output reused',
  'inputs.resolved':'Inputs resolved','request.sent':'Provider request sent',
  'response.first-content':'First response content received','response.delta':'Response content received',
  'human.requested':'Waiting for operator','human.response':'Human response received',
  'human.approved':'Original proposal approved','human.edited':'Edited proposal approved',
  'human.submitted':'Human answer submitted','human.rejected':'Interaction rejected','human.cancelled':'Interaction cancelled',
  'run.resumed':'Execution resumed','usage.reported':'Provider usage reported','artifact.committed':'Output committed'
};
function elapsed(at:string,start:string) {
  const ms=Math.max(0,Date.parse(at)-Date.parse(start));
  if(!Number.isFinite(ms)) return '—';
  const minutes=Math.floor(ms/60000), seconds=Math.floor(ms/1000)%60;
  return '+'+String(minutes).padStart(2,'0')+':'+String(seconds).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
export function ExecutionConsole({events,run,names,onFocus}:{events:RunEvent[];run?:Run;names:Record<string,string>;onFocus:(id:string)=>void}) {
  const [raw,setRaw]=useState(false);
  return <section className="console" aria-label="Execution console">
    <div className="dock-heading"><strong>Execution events</strong>
      <button className={raw?'active':''} aria-label="Raw execution events" aria-pressed={raw} onClick={()=>setRaw(!raw)}>Raw</button>
    </div>
    <div className="event-list" role="log" aria-label={raw?'Raw execution events':'Execution events'}>
      {events.length ? events.map(ev=>raw ?
        <pre className="raw-event" key={ev.seq}>{JSON.stringify(ev,null,2)}</pre> :
        <div className="event-row" key={ev.seq}>
          <time dateTime={ev.at} title={ev.at}>{elapsed(ev.at,run?.startedAt ?? events[0]!.at)}</time>
          <span>{descriptions[ev.type] ?? ev.type.replace(/[._-]/g,' ')}</span>
          {ev.nodeId && (names[ev.nodeId] ?
            <button className="event-node" onClick={()=>onFocus(ev.nodeId!)}>{names[ev.nodeId]}</button> :
            <span className="unavailable-node">Unavailable node</span>)}
          {(ev.type==='node.terminal' || ev.type==='run.terminal') && typeof ev.data.status==='string' && <small>{ev.data.status}</small>}
          {ev.data.error && typeof ev.data.error==='string' ? <small className="status-error">{ev.data.error}</small> : null}
        </div>):'No recorded events.'}
    </div>
  </section>;
}
