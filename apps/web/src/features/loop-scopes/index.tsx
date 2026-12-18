import {useState} from 'react';
import type {Node,NodeProps} from '@xyflow/react';
import {BOOLEAN,STRUCTURED,effectiveBudget} from '@circuits/contracts';
import type {LoopScope,Manifest,Workflow} from '@circuits/contracts';
import {useSettings} from '../../shared/settings-state/index.ts';
import {SurfaceDialog} from '../../shared/text-editor/index.tsx';

export type LoopFlowNode=Node<{loop:LoopScope;feedbackPath?:string;progress?:{iteration:number;reason?:string};edit:()=>void;focus:()=>void;readOnly:boolean},'loop'>;
export function LoopFrame({data}:NodeProps<LoopFlowNode>) {
  return <div className="loop-frame">
    {data.feedbackPath && <svg className="feedback-path" width="100%" height="100%"><path d={data.feedbackPath}/></svg>}
    <header className="loop-frame-header">
    <strong>{data.loop.label}</strong><span>{data.progress?data.progress.iteration+' / ': 'Max '}{data.loop.maxIterations}
      {data.progress?.reason?' · '+data.progress.reason.replaceAll('_',' '):''}</span>
    <button className="nodrag" onClick={e=>{e.stopPropagation();data.focus();}}>Focus scope</button>
    {!data.readOnly && <button className="nodrag" onClick={e=>{e.stopPropagation();data.edit();}}>Settings</button>}
  </header></div>;
}
export function LoopEditor({graph,catalog,existing,selection,save,remove,close}:{
  graph:Workflow;catalog:Manifest[];existing?:LoopScope;selection:string[];
  save:(loop:LoopScope)=>void;remove:(id:string)=>void;close:()=>void
}) {
  const members=existing?.members ?? selection;
  const nodes=graph.nodes.filter(n=>members.includes(n.id));
  const manifest=(id:string)=>{const n=nodes.find(n=>n.id===id);return catalog.find(m=>m.typeId===n?.type && m.version===n?.version);};
  const states=nodes.filter(n=>manifest(n.id)?.loopState);
  const refs=(type:string)=>nodes.flatMap(n=>(manifest(n.id)?.outputs ?? []).filter(p=>p.type===type).map(p=>({nodeId:n.id,port:p.id,label:n.label+' / '+p.id})));
  const stateRefs=refs(STRUCTURED), conditions=refs(BOOLEAN);
  const [label,setLabel]=useState(existing?.label ?? 'Feedback Loop');
  const [stateNode,setStateNode]=useState(existing?.stateNode ?? states[0]?.id ?? '');
  const [state,setState]=useState(existing?JSON.stringify(existing.stateSource):'');
  const [condition,setCondition]=useState(existing?JSON.stringify(existing.condition):'');
  const [max,setMax]=useState(existing?.maxIterations ?? 5);
  const key=(r:{nodeId:string;port:string})=>JSON.stringify({nodeId:r.nodeId,port:r.port});
  const valid=!!label.trim() && !!stateNode && !!state && !!condition && Number.isInteger(max) && max>=1 && max<=10;
  return <SurfaceDialog title="Bounded feedback scope" onClose={close}>
    <p>{nodes.length} selected components · Every member must depend on Loop State.</p>
    <label className="field-stack">Scope name<input value={label} onChange={e=>setLabel(e.target.value)}/></label>
    <label className="field-stack">Loop State<select value={stateNode} onChange={e=>setStateNode(e.target.value)}>
      <option value="">Select state component</option>{states.map(n=><option key={n.id} value={n.id}>{n.label}</option>)}</select></label>
    <label className="field-stack">Updated state<select value={state} onChange={e=>setState(e.target.value)}>
      <option value="">Select structured output</option>{stateRefs.map(r=><option key={key(r)} value={key(r)}>{r.label}</option>)}</select></label>
    <label className="field-stack">Stop when true<select value={condition} onChange={e=>setCondition(e.target.value)}>
      <option value="">Select Boolean output</option>{conditions.map(r=><option key={key(r)} value={key(r)}>{r.label}</option>)}</select></label>
    <label className="field-stack">Maximum iterations<input type="number" min={1} max={10} value={max} onChange={e=>setMax(Number(e.target.value))}/></label>
    <footer>{existing && <button onClick={()=>{remove(existing.id);close();}}>Remove scope and state node</button>}
      <button onClick={close}>Cancel</button><button className="primary" disabled={!valid} onClick={()=>{
        save({id:existing?.id ?? crypto.randomUUID(),label:label.trim(),members,stateNode,stateSource:JSON.parse(state),condition:JSON.parse(condition),maxIterations:max});close();
      }}>Save scope</button></footer>
  </SurfaceDialog>;
}
export function BudgetEditor({graph,save,close}:{graph:Workflow;save:(budget:Workflow['budget'])=>void;close:()=>void}) {
  const settings=useSettings();
  const [budget,setBudget]=useState(graph.budget ?? effectiveBudget(settings.record.overrides));
  const valid=Number.isInteger(budget.maxModelCalls) && budget.maxModelCalls>=1 && budget.maxModelCalls<=20 &&
    Number.isInteger(budget.activeSeconds) && budget.activeSeconds>=1 && budget.activeSeconds<=3600;
  return <SurfaceDialog title="Execution budgets" onClose={close}>
    <p>Source · {graph.budget ? 'Workflow override' : 'Application defaults'}</p>
    <label className="field-stack">Maximum model calls<input type="number" min={1} max={20} value={budget.maxModelCalls}
      onChange={e=>setBudget({...budget,maxModelCalls:Number(e.target.value)})}/></label>
    <label className="field-stack">Active seconds<input type="number" min={1} max={3600} value={budget.activeSeconds}
      onChange={e=>setBudget({...budget,activeSeconds:Number(e.target.value)})}/></label>
    <p>Active seconds cover the entire workflow across all model calls. Human waiting is excluded. Provider deadlines remain in force.</p>
    <footer>{graph.budget && <button onClick={()=>{save(undefined);close();}}>Use application defaults</button>}<button onClick={close}>Cancel</button><button disabled={!valid} onClick={()=>{save(budget);close();}}>Save budget</button></footer>
  </SurfaceDialog>;
}
