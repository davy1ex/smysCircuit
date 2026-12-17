import {useRef} from 'react';
import {useStore} from '@xyflow/react';

// Hysteresis prevents presentation flicker near the overview threshold.
export function detailLevel(zoom:number,previous:boolean) {
  return previous ? zoom<0.62 : zoom<0.50;
}
export function useSemanticZoom() {
  const previous=useRef(false);
  const overview=useStore(s=>detailLevel(s.transform[2],previous.current));
  previous.current=overview;
  const detailed=useStore(s=>s.transform[2]>=0.85);
  return {overview,detailed};
}
