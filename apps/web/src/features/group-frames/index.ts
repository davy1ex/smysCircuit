import type { CircuitNode, GroupFrame, NodeStatus, Run, Workflow } from '@circuits/contracts';

export function fitFrame(nodes:CircuitNode[], fallback={x:0,y:0}, measured:Record<string,{width:number;height:number}>={}):Pick<GroupFrame,'position'|'size'> {
  if(!nodes.length) return {position:fallback,size:{width:420,height:240}};
  const x=Math.min(...nodes.map(n=>n.position.x))-36, y=Math.min(...nodes.map(n=>n.position.y))-72;
  return {position:{x,y},size:{
    width:Math.max(...nodes.map(n=>n.position.x+(n.size?.width ?? measured[n.id]?.width ?? 300)))+36-x,
    height:Math.max(...nodes.map(n=>n.position.y+(n.size?.height ?? measured[n.id]?.height ?? 360)))+36-y
  }};
}
export function createFrame(graph:Workflow, members:string[], id:string, position={x:0,y:0}, measured:Record<string,{width:number;height:number}>={}):GroupFrame {
  const available=members.filter(id=>!graph.groups?.some(g=>g.members.includes(id)));
  return {id,title:'Group Frame',...fitFrame(graph.nodes.filter(n=>available.includes(n.id)),position,measured),
    color:'cyan',opacity:0.06,members:available};
}
export function setMembers(groups:GroupFrame[], groupId:string, members:string[]):GroupFrame[] {
  const ids=new Set(members);
  return groups.map(g=>g.id===groupId ? {...g,members:[...ids]} : {...g,members:g.members.filter(id=>!ids.has(id))});
}
export function moveFrames(graph:Workflow, positions:Record<string,{x:number;y:number}>):Workflow {
  const moved=new Map<string,{x:number;y:number}>();
  const groups=graph.groups?.map(g=>{
    const p=positions[g.id]; if(!p) return g;
    for(const id of g.members) moved.set(id,{x:p.x-g.position.x,y:p.y-g.position.y});
    return {...g,position:p};
  });
  return {...graph,groups,nodes:graph.nodes.map(n=>{
    const delta=moved.get(n.id);
    return delta ? {...n,position:{x:n.position.x+delta.x,y:n.position.y+delta.y}} :
      positions[n.id] ? {...n,position:positions[n.id]!} : n;
  })};
}
export function groupSummary(group:GroupFrame, run?:Run, observed?:Record<string,NodeStatus>):{status:NodeStatus|'idle';completed:number;total:number;active?:string} {
  const snapshot=run?.groups?.find(g=>g.id===group.id);
  if(!run || !snapshot) return {status:'idle',completed:0,total:0};
  const attempts=[...new Map(run.attempts.filter(a=>snapshot.members.includes(a.nodeId)).map(a=>[a.nodeId,a])).values()];
  const states=attempts.map(a=>({...a,status:observed?.[a.nodeId] ?? a.status}));
  const status=(['failed','waiting_for_human','running','interrupted','cancelled','queued','skipped','inactive','succeeded'] as NodeStatus[])
    .find(s=>states.some(a=>a.status===s)) ?? 'idle';
  const active=states.find(a=>a.status==='running' || a.status==='waiting_for_human' || a.status==='failed');
  const terminalStatus=(status==='skipped' || status==='queued') && (run.status==='cancelled' || run.status==='interrupted') ? run.status : status;
  return {status:terminalStatus,completed:states.filter(a=>a.status==='succeeded').length,total:attempts.length,active:active?.nodeId};
}

export { FrameCard } from './frame.tsx';
export type { FrameFlowNode } from './frame.tsx';
