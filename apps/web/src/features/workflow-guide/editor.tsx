import {useState} from 'react';
import {workflowDescriptionSchema} from '@circuits/contracts';
import type {Workflow,WorkflowDescription} from '@circuits/contracts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';

export function DescriptionEditor({graph,onSave,onClose}:{graph:Workflow;onSave:(d:WorkflowDescription|undefined)=>void;onClose:()=>void}) {
  const [draft,setDraft]=useState<WorkflowDescription>(graph.description ?? {
    version:1,title:graph.name,summary:'',useCase:'',resources:[],steps:[],outputs:[],regions:[],experiments:[],limitations:[]
  });
  const [error,setError]=useState('');
  const [target,setTarget]=useState('');
  const change=(patch:Partial<WorkflowDescription>)=>setDraft(d=>({...d,...patch}));
  const targets=[
    ...graph.nodes.map(n=>({key:'node:'+n.id,label:'Node · '+n.label,target:{kind:'node' as const,id:n.id}})),
    ...(graph.groups ?? []).map(g=>({key:'group:'+g.id,label:'Group · '+g.title,target:{kind:'group' as const,id:g.id}}))
  ];
  return <SurfaceDialog title="Workflow description" onClose={onClose}>
    <p>These fields travel with the workflow. Include only information safe to share.</p>
    {(['title','summary','useCase'] as const).map(key=><label className="field-stack" key={key}>
      {{title:'Title',summary:'Short description',useCase:'Intended use'}[key]}
      <textarea value={draft[key]} maxLength={key==='title'?200:1000} onChange={e=>change({[key]:e.target.value})}/></label>)}
    {(['resources','steps','outputs','experiments','limitations'] as const).map(key=><label className="field-stack" key={key}>
      {{resources:'Required resources',steps:'Usage steps',outputs:'Expected outputs',experiments:'Suggested experiments',limitations:'Limitations'}[key]} · one per line
      <textarea defaultValue={draft[key].join('\n')} onChange={e=>change({[key]:e.target.value.split('\n').map(s=>s.trim()).filter(Boolean)})}/></label>)}
    <h3>Graph destinations</h3>
    {draft.regions.map((r,i)=><div className="guide-region" key={i}>
      <strong>{r.label}</strong><textarea aria-label={'Description for '+r.label} value={r.description}
        onChange={e=>change({regions:draft.regions.map((v,j)=>j===i?{...v,description:e.target.value}:v)})}/>
      <button onClick={()=>change({regions:draft.regions.filter((_,j)=>j!==i)})}>Remove destination</button></div>)}
    <label className="field-stack">Add a node or group<select value={target} onChange={e=>setTarget(e.target.value)}>
      <option value="">Select destination</option>{targets.map(t=><option key={t.key} value={t.key}>{t.label}</option>)}</select></label>
    <button disabled={!target} onClick={()=>{
      const t=targets.find(t=>t.key===target);if(!t) return;
      change({regions:[...draft.regions,{label:t.label,description:'Describe this region.',target:t.target}]});setTarget('');
    }}>Add destination</button>
    {error && <p role="alert">{error}</p>}
    <footer><button onClick={()=>onSave(undefined)} disabled={!graph.description}>Remove description</button>
      <button onClick={onClose}>Cancel</button><button className="primary" onClick={()=>{
        const parsed=workflowDescriptionSchema.safeParse(draft);
        if(!parsed.success) {setError('Complete the title, description and intended use. Check field length limits.');return;}
        onSave(parsed.data);
      }}>Save description</button></footer>
  </SurfaceDialog>;
}
