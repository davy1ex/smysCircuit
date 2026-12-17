import { NodeResizer } from '@xyflow/react';
import {useSemanticZoom} from '../../shared/semantic-zoom/index.ts';
import type { Node, NodeProps } from '@xyflow/react';
import type { GroupFrame, NodeStatus } from '@circuits/contracts';

export type FrameFlowNode=Node<{frame:GroupFrame;readOnly?:boolean;summary:{status:NodeStatus|'idle';completed:number;total:number;active?:string};
  focus:(id:string)=>void;resize:(id:string,position:{x:number;y:number},size:{width:number;height:number})=>void},'frame'>;
export function FrameCard({data,selected}:NodeProps<FrameFlowNode>) {
  const {frame,summary,resize,focus}=data;
  const {overview}=useSemanticZoom();
  return <div data-narrow={frame.size.width<500} className={'group-frame '+frame.color+' '+summary.status+(selected?' frame-selected':'')+(overview?' frame-compact':'')}
    style={{'--frame-opacity':frame.opacity} as React.CSSProperties}>
    <NodeResizer isVisible={selected && !data.readOnly} minWidth={160} minHeight={100} maxWidth={20000} maxHeight={20000}
      onResizeEnd={(_,p)=>resize(frame.id,{x:p.x,y:p.y},{width:p.width,height:p.height})}/>
    <header className="group-header"><strong title={frame.title}>{frame.title}</strong>
      {summary.status!=='idle' && <small title={summary.active ? 'Member: '+summary.active : undefined}>
        {summary.status==='succeeded'?'completed':summary.status.replaceAll('_',' ')} · {summary.completed}/{summary.total}{summary.active ? ' · '+summary.active : ''}
      </small>}
      <button className="nodrag group-focus" aria-label={'Focus group '+frame.title} title={'Focus group '+frame.title} onClick={e=>{e.stopPropagation();focus(frame.id);}}>◎</button>
    </header>
  </div>;
}
