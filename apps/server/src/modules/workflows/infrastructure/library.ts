import type {WorkflowCard,WorkflowPreview,PreviewColor,PreviewBox} from '@circuits/contracts';
import type {RegistryPort} from '@circuits/component-sdk';
import type {Store} from '../../../shared/store.ts';
import {SafeError} from '../../../shared/errors.ts';

const empty=(state:'empty'|'unavailable'):WorkflowPreview=>({version:1,state,nodes:[],groups:[],loops:[],edges:[]});
const colors=new Set<PreviewColor>(['cyan','violet','amber','neutral','green','red']);
const finite=(n:unknown):n is number=>typeof n==='number' && Number.isFinite(n) && Math.abs(n)<=1e9;
type RawNode={id?:string;type?:string;version?:string;position?:{x?:number;y?:number};size?:{width?:number;height?:number}};
type RawGroup={position?:{x?:number;y?:number};size?:{width?:number;height?:number};color?:PreviewColor};
type RawGraph={nodes?:RawNode[];groups?:RawGroup[];edges?:{source:string;target:string;sourcePort?:string;enabled:boolean}[];loops?:{members:string[]}[]};

// Construct a new object from geometry and fixed palette values only.
export function projectPreview(raw:unknown,registry:RegistryPort):WorkflowPreview {
  if(!raw || typeof raw!=='object') return empty('unavailable');
  const g=raw as RawGraph;
  if(!Array.isArray(g.nodes) || g.nodes.length>100) return empty('unavailable');
  if(!g.nodes.length) return empty('empty');
  const nodes:PreviewBox[]=[], index=new Map<string,number>(), boxes=new Map<string,PreviewBox>();
  for(const n of g.nodes) {
    if(!n || !finite(n.position?.x) || !finite(n.position?.y) || typeof n.id!=='string') return empty('unavailable');
    const m=typeof n.type==='string' && typeof n.version==='string' ? registry.get(n.type,n.version)?.manifest : undefined;
    const accent=m?.presentation?.accent ?? (m ? m.behavior==='human'?'amber':m.renderer==='markdown'?'neutral':m.capabilities.includes('llm')?'violet':'cyan' : 'neutral');
    const box:PreviewBox={x:n.position.x,y:n.position.y,
      width:finite(n.size?.width) && n.size.width>0 ? n.size.width : 300,
      height:finite(n.size?.height) && n.size.height>0 ? n.size.height : 240,
      color:colors.has(accent)?accent:'neutral',...(!m?{unknown:true}:{})};
    index.set(n.id,nodes.length);boxes.set(n.id,box);nodes.push(box);
  }
  const groups:PreviewBox[]=[];
  for(const f of (Array.isArray(g.groups)?g.groups:[]).slice(0,100)) {
    if(f && finite(f.position?.x) && finite(f.position?.y) && finite(f.size?.width) && finite(f.size?.height) && f.size.width>0 && f.size.height>0)
      groups.push({x:f.position.x,y:f.position.y,width:f.size.width,height:f.size.height,color:f.color && colors.has(f.color)?f.color:'neutral'});
  }
  const edges=(Array.isArray(g.edges)?g.edges:[]).slice(0,250).flatMap(e=>{
    if(!e || typeof e!=='object') return [];
    const source=index.get(e.source),target=index.get(e.target);
    if(source===undefined || target===undefined) return [];
    const n=g.nodes![source]!, manifest=n.type && n.version ? registry.get(n.type,n.version)?.manifest : undefined;
    const type=manifest?.outputs.find(p=>p.id===e.sourcePort)?.type ?? '';
    const color:PreviewColor=type==='context'?'red':type==='messages' || type==='model-ref' || type.includes('config') || type.includes('options')?'violet':'cyan';
    return [{source,target,enabled:e.enabled===true,color}];
  });
  const loops=(Array.isArray(g.loops)?g.loops:[]).slice(0,20).flatMap(l=>{
    if(!l || !Array.isArray(l.members)) return [];
    const b=l.members.flatMap(id=>boxes.has(id)?[boxes.get(id)!]:[]);
    if(!b.length) return [];
    const x=Math.min(...b.map(n=>n.x))-16,y=Math.min(...b.map(n=>n.y))-16;
    return [{x,y,width:Math.max(...b.map(n=>n.x+n.width))-x+16,height:Math.max(...b.map(n=>n.y+n.height))-y+16}];
  });
  return {version:1,state:'graph',nodes,groups,loops,edges};
}

type Row={id:string;revision:number;name:string|null;definition:string|null;description:string;favorite:number;modified_at:string|null;opened_at:string|null;preview_revision:number|null;preview:string|null};
export class WorkflowLibrary {
  constructor(private store:Store,private registry:RegistryPort) {}
  private rows(id?:string):Row[] {
    return this.store.db.prepare(`SELECT w.id,w.revision,
      CASE WHEN json_valid(w.definition) THEN json_extract(w.definition,'$.name') END AS name,
      CASE WHEN l.preview_revision=w.revision AND l.preview IS NOT NULL AND json_valid(l.preview) THEN NULL ELSE w.definition END AS definition,
      l.description,l.favorite,l.modified_at,l.opened_at,l.preview_revision,l.preview
      FROM workflows w JOIN workflow_library l ON l.workflow_id=w.id `+(id?'WHERE w.id=?':'ORDER BY w.rowid')).all(...(id?[id]:[])) as Row[];
  }
  cards(id?:string):WorkflowCard[] {
    return this.rows(id).map(r=>{
      let preview:WorkflowPreview;
      if(r.definition===null && r.preview) {
        try {preview=JSON.parse(r.preview) as WorkflowPreview;} catch {preview=empty('unavailable');}
      } else {
        let graph:unknown={};
        try {graph=JSON.parse(r.definition ?? '{}') as unknown;} catch { /* Legacy invalid JSON */ }
        preview=projectPreview(graph,this.registry);
        this.store.db.prepare('UPDATE workflow_library SET preview_revision=?,preview=? WHERE workflow_id=?')
          .run(r.revision,JSON.stringify(preview),r.id);
      }
      return {id:r.id,revision:r.revision,name:typeof r.name==='string'?r.name:'Unavailable project',
        description:r.description,favorite:!!r.favorite,modifiedAt:r.modified_at,openedAt:r.opened_at,preview};
    });
  }
  update(id:string,patch:{description?:string;favorite?:boolean;opened?:boolean}):WorkflowCard {
    if(!this.rows(id).length) throw new SafeError('NOT_FOUND','Workflow not found',404);
    if(patch.description!==undefined) this.store.db.prepare('UPDATE workflow_library SET description=?,modified_at=? WHERE workflow_id=?')
      .run(patch.description,new Date().toISOString(),id);
    if(patch.favorite!==undefined) this.store.db.prepare('UPDATE workflow_library SET favorite=? WHERE workflow_id=?').run(Number(patch.favorite),id);
    if(patch.opened) this.store.db.prepare('UPDATE workflow_library SET opened_at=? WHERE workflow_id=?').run(new Date().toISOString(),id);
    return this.cards(id)[0]!;
  }
  freeName(base:string):string {
    const names=new Set(this.rows().map(r=>typeof r.name==='string'?r.name.toLocaleLowerCase():''));
    if(!names.has(base.toLocaleLowerCase())) return base;
    base=base.replace(/ \(\d+\)$/,'');
    for(let i=2;;i++) {
      const suffix=' ('+i+')',name=base.slice(0,200-suffix.length)+suffix;
      if(!names.has(name.toLocaleLowerCase())) return name;
    }
  }
}
