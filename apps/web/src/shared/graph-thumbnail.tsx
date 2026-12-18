import type {PreviewColor,WorkflowPreview} from '@circuits/contracts';
import {Icon} from './icons.tsx';
const palette:Record<PreviewColor,string>={cyan:'#48c7d7',violet:'#a68aef',amber:'#dfb15d',neutral:'#8396a0',green:'#56b88b',red:'#dd7878'};
export function GraphThumbnail({preview}:{preview:WorkflowPreview}) {
  if(preview.state!=='graph') return <div className="graph-thumbnail thumbnail-placeholder">
    <Icon name={preview.state==='empty'?'wire':'inspect'} size={28}/><span>{preview.state==='empty'?'Empty circuit':'Preview unavailable'}</span>
  </div>;
  const boxes=[...preview.nodes,...preview.groups,...preview.loops];
  const wirePoints=preview.edges.flatMap(e=>{
    const s=preview.nodes[e.source],t=preview.nodes[e.target];if(!s || !t) return [];
    const x=s.x+s.width,tx=t.x,d=Math.max(40,Math.abs(tx-x)*.45);
    return [x+d,tx-d];
  });
  const left=Math.min(...boxes.map(b=>b.x),...wirePoints),top=Math.min(...boxes.map(b=>b.y));
  const right=Math.max(...boxes.map(b=>b.x+b.width),...wirePoints),bottom=Math.max(...boxes.map(b=>b.y+b.height));
  const pad=Math.max(30,Math.max(right-left,bottom-top)*0.035);
  return <div className="graph-thumbnail"><svg aria-hidden="true" viewBox={`${left-pad} ${top-pad} ${Math.max(1,right-left+pad*2)} ${Math.max(1,bottom-top+pad*2)}`} preserveAspectRatio="xMidYMid meet">
    {preview.groups.map((b,i)=><rect key={'g'+i} x={b.x} y={b.y} width={b.width} height={b.height} rx={14}
      fill={palette[b.color]} fillOpacity=".08" stroke={palette[b.color]} strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>)}
    {preview.loops.map((b,i)=><rect key={'l'+i} x={b.x} y={b.y} width={b.width} height={b.height} rx={12}
      fill="none" stroke="#d3a9ed" strokeDasharray="4 3" strokeWidth="1.4" vectorEffect="non-scaling-stroke"/>)}
    {preview.edges.map((e,i)=>{
      const s=preview.nodes[e.source],t=preview.nodes[e.target];if(!s || !t) return null;
      const x=s.x+s.width,y=s.y+s.height*.5,tx=t.x,ty=t.y+t.height*.5,d=Math.max(40,Math.abs(tx-x)*.45);
      return <path key={'e'+i} d={`M${x},${y} C${x+d},${y} ${tx-d},${ty} ${tx},${ty}`} fill="none"
        stroke={palette[e.color] ?? palette.cyan} strokeOpacity={e.enabled ? .75 : .22} strokeWidth="1.25" vectorEffect="non-scaling-stroke" strokeDasharray={e.enabled?undefined:'3 3'}/>;
    })}
    {preview.nodes.map((b,i)=><g key={'n'+i}>
      <rect x={b.x} y={b.y} width={b.width} height={b.height} rx={14} fill="#1e303b" stroke={palette[b.color]} strokeWidth="1.3" strokeDasharray={b.unknown?'4 3':undefined} vectorEffect="non-scaling-stroke"/>
      {preview.nodes.length<=32 && <rect x={b.x+8} y={b.y+8} width={Math.max(1,b.width-16)} height={Math.min(32,b.height*.2)} rx={6} fill={palette[b.color]} fillOpacity=".72"/>}
    </g>)}
  </svg></div>;
}
