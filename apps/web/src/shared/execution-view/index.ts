import type { ArtifactValue, CircuitEdge, NodeStatus, Run, RunEvent } from '@circuits/contracts';

export type Delivery = { seq:number; at:string; artifactId:string };
export type ExecutionView = {
  runId:string;
  live:boolean;
  lastSeq:number;
  nodes:Record<string,NodeStatus>;
  deliveries:Record<string,Delivery>;
  attempts?:Record<string,string>;
};
export const deliveryKey=(source:string,port:string,target:string,input:string)=>
  JSON.stringify([source,port,target,input]);
export function deliveryForEdge(view:ExecutionView|undefined,runId:string|undefined,edge:CircuitEdge):Delivery|undefined {
  if(!edge.enabled || !view || view.runId!==runId) return undefined;
  return view.deliveries[deliveryKey(edge.source,edge.sourcePort,edge.target,edge.targetPort)];
}
export function executionView(run:Run):ExecutionView {
  return {
    runId:run.id,live:run.status==='queued' || run.status==='running' || run.status==='waiting_for_human',lastSeq:0,
    nodes:Object.fromEntries(run.attempts.map(a=>[a.nodeId,a.status])),deliveries:{}
  };
}
const terminal=(s:NodeStatus)=>!['queued','running','waiting_for_human'].includes(s);
const terminalStatuses:NodeStatus[]=['succeeded','failed','cancelled','interrupted','skipped','inactive','limited'];

// The subscription supplies its run identity. Selection and workflow edits never enter this reducer.
export function applyExecutionEvent(view:ExecutionView,runId:string,event:RunEvent):ExecutionView {
  if(view.runId!==runId || event.seq<=view.lastSeq) return view;
  let next={...view,lastSeq:event.seq};
  if(!view.live) return next;
  const id=event.nodeId;
  if(id && typeof event.data.attemptId==='string' && view.attempts?.[id] &&
    view.attempts[id]!==event.data.attemptId && event.type!=='node.started') return next;
  if(event.type==='node.started' && id && typeof event.data.attemptId==='string')
    next={...next,attempts:{...view.attempts,[id]:event.data.attemptId}};
  if(event.type==='loop.iteration') {
    const members=Array.isArray(event.data.members)?event.data.members.filter((v):v is string=>typeof v==='string'):[];
    const nodes={...view.nodes}, attempts={...view.attempts};
    for(const member of members) {nodes[member]='queued';delete attempts[member];}
    next={...next,nodes,attempts,deliveries:{}};
  }
  if(event.type==='node.started' && id && (!view.nodes[id] || !terminal(view.nodes[id]!) || typeof event.data.iteration==='number'))
    next={...next,nodes:{...view.nodes,[id]:'running'}};
  if(event.type==='node.terminal' && id) {
    const status=event.data.status as NodeStatus;
    if(terminalStatuses.includes(status)) next={...next,nodes:{...view.nodes,[id]:status}};
  }
  if(event.type==='human.requested' && id) next={...next,nodes:{...view.nodes,[id]:'waiting_for_human'}};
  if(event.type==='node.reused' && id) next={...next,nodes:{...view.nodes,[id]:'skipped'}};
  if(event.type==='inputs.resolved' && id && !terminal(view.nodes[id] ?? 'queued')) {
    const inputs=event.data.inputs as Record<string,ArtifactValue[]>|undefined;
    const deliveries={...view.deliveries};
    if(inputs && typeof inputs==='object') for(const [port,values] of Object.entries(inputs)) {
      if(!Array.isArray(values)) continue;
      for(const value of values) {
        // Only committed artifacts resolved by the executor have an identity and source.
        if(!value?.id || !value.source) continue;
        const {nodeId,port:sourcePort}=value.source;
        deliveries[deliveryKey(nodeId,sourcePort,id,port)]={seq:event.seq,at:event.at,artifactId:value.id};
      }
    }
    next={...next,deliveries};
  }
  if(event.type==='run.terminal') {
    const status=event.data.status;
    const end:NodeStatus=status==='cancelled'?'cancelled':status==='interrupted'?'interrupted':status==='failed'?'failed':'skipped';
    next={...next,live:false,nodes:Object.fromEntries(Object.entries(view.nodes).map(([id,s])=>[id,terminal(s)?s:s==='queued'?'skipped':end]))};
  }
  return next;
}
export function recentDelivery(delivery:Delivery|undefined,now:number):number|undefined {
  if(!delivery) return undefined;
  const age=now-Date.parse(delivery.at);
  return Number.isFinite(age) && age>=0 && age<600 ? age : undefined;
}
