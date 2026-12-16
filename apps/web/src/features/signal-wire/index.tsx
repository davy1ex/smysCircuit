import { BaseEdge, getBezierPath } from '@xyflow/react';
import type { Edge, EdgeProps } from '@xyflow/react';
export type SignalEdge = Edge<{active:boolean},'signal'>;
export function SignalWire(props:EdgeProps<SignalEdge>) {
  const [path]=getBezierPath(props);
  const active=!!props.data?.active;
  return <g className={'signal-wire '+(active?'active-signal ':'')+(props.selected?'selected-signal':'')}>
    <path d={path} className="wire-halo" />
    <BaseEdge id={props.id} path={path} className="wire-core" interactionWidth={22}/>
    {active && <path d={path} className="wire-pulse" />}
  </g>;
}
