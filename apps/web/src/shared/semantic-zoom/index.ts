import {useRef} from 'react';
import {useViewport} from '@xyflow/react';

export function detailLevel(zoom:number,previous:boolean) {
  return previous ? zoom<0.62 : zoom<0.50;
}
export function useSemanticZoom() {
  const {zoom}=useViewport();
  const previous=useRef(false);
  previous.current=detailLevel(zoom,previous.current);
  return {zoom,overview:previous.current};
}
