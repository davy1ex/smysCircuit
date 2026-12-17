import { BaseEdge, getBezierPath } from '@xyflow/react';
import { useEffect, useState } from 'react';
import type { Edge, EdgeProps } from '@xyflow/react';

import type { Delivery } from '../../shared/execution-view/index.ts';
import { recentDelivery } from '../../shared/execution-view/index.ts';
import {portClass} from '../../shared/component-presentation/index.ts';
export type SignalEdge = Edge<{delivery?:Delivery; signalType?:string;inactive?:boolean;activePath?:boolean},'signal'>;
export function SignalWire(props:EdgeProps<SignalEdge>) {
  const [path]=getBezierPath(props);
  const delivery=props.data?.delivery;
  const age=recentDelivery(delivery,Date.now());
  const [,tick]=useState(0);
  useEffect(()=>{
    if(!delivery) return;
    const remaining=600-(Date.now()-Date.parse(delivery.at));
    if(remaining<=0 || !Number.isFinite(remaining)) return;
    const timer=setTimeout(()=>tick(n=>n+1),remaining);
    return ()=>clearTimeout(timer);
  },[delivery?.seq,delivery?.at]);
  return <g className={'signal-wire '+portClass(props.data?.signalType ?? 'text')+' '+(props.selected?'selected-signal':'')+(props.data?.inactive?' inactive-signal':'')+(props.data?.activePath?' active-path':'')}>
    <path d={path} className="wire-halo" />
    <BaseEdge id={props.id} path={path} className="wire-core" interactionWidth={22}/>
    {delivery && age!==undefined && <path key={delivery.seq} d={path} className="wire-delivery" style={{animationDelay:'-'+age+'ms'}} />}
  </g>;
}
