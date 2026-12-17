import { NodeResizer, useViewport } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { GroupFrame, NodeStatus } from '@circuits/contracts';

export type FrameFlowNode=Node<{frame:GroupFrame;readOnly?:boolean;summary:{status:NodeStatus|'idle';completed:number;total:number;active?:string};
  resize:(id:string,position:{x:number;y:number},size:{width:number;height:number})=>void},'frame'>;
export function FrameCard({data,selected}:NodeProps<FrameFlowNode>) {
  const {frame,summary,resize}=data;
  const {zoom}=useViewport();
  return <div className={'group-frame '+frame.color+' '+summary.status+(selected?' frame-selected':'')+(data.readOnly && zoom<0.7?' frame-compact':'')}
    style={{'--frame-opacity':frame.opacity,'--group-title-size':Math.min(60,Math.max(20,14/zoom))+'px',
      '--group-status-size':Math.min(42,Math.max(12,11/zoom))+'px'} as React.CSSProperties}>
    <NodeResizer isVisible={selected && !data.readOnly} minWidth={160} minHeight={100} maxWidth={20000} maxHeight={20000}
      onResizeEnd={(_,p)=>resize(frame.id,{x:p.x,y:p.y},{width:p.width,height:p.height})}/>
    <header className="group-header"><strong>{frame.title}</strong>
      {summary.status!=='idle' && <small title={summary.active ? 'Member: '+summary.active : undefined}>
        {summary.status==='succeeded'?'completed':summary.status.replaceAll('_',' ')} · {summary.completed}/{summary.total}{summary.active ? ' · '+summary.active : ''}
      </small>}
    </header>
  </div>;
}
