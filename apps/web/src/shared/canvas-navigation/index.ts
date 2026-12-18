export type CanvasRect={x:number;y:number;width:number;height:number};
export type CanvasViewport={x:number;y:number;zoom:number};

// Coordinates are in the canvas's own client area, which excludes the dock.
export function comfortablyVisible(rect:CanvasRect,view:CanvasViewport,width:number,height:number,margin=48) {
  const left=rect.x*view.zoom+view.x, top=rect.y*view.zoom+view.y;
  const right=left+rect.width*view.zoom, bottom=top+rect.height*view.zoom;
  return left>=margin && top>=margin && right<=width-margin && bottom<=height-margin;
}
export function navigationDuration() {
  if(typeof document!=='undefined' && document.documentElement.dataset.animations==='false') return 0;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 280;
}
