import {useEffect,useState} from 'react';
import type {Manifest,Provider,Workflow,WorkflowRecord} from '@circuits/contracts';
import {ConfigField} from '../../shared/config-editors/field.tsx';
import {api,message} from '../../shared/api.ts';

type Readiness={ready:true;calls:number}|{ready:false;code:string;message:string};
type Props={
  graph:Workflow;record?:WorkflowRecord;saveState:string;catalog:Manifest[];
  providers:Provider[];bindings:Record<string,string>;readOnly?:boolean;executing?:boolean;
  update:(id:string,config:Record<string,unknown>)=>void;
  selectProvider:(id:string,field:string,providerId:string)=>void;
  bind:(alias:string,providerId:string)=>void;configureProviders:()=>void;openKnowledge:()=>void;
  toggleWire:(id:string,enabled:boolean)=>void;
  locate:(id:string)=>void;focusGroup:(id:string)=>void;inspect:(id:string)=>void;
};
export function WorkflowGuide({graph,record,saveState,catalog,providers,bindings,readOnly,executing,update,selectProvider,bind,configureProviders,openKnowledge,toggleWire,locate,focusGroup,inspect}:Props) {
  const [check,setCheck]=useState<{revision:number;result?:Readiness;error?:string}>();
  const [knowledgeRevision,setKnowledgeRevision]=useState(0);
  const description=graph.description;
  useEffect(()=>{
    const changed=()=>setKnowledgeRevision(n=>n+1);
    window.addEventListener('knowledge-changed',changed);
    return ()=>window.removeEventListener('knowledge-changed',changed);
  },[]);
  useEffect(()=>{
    if(!description || !record || saveState!=='saved') return;
    let alive=true;
    setCheck(undefined);
    const timer=setTimeout(()=>{
      void api<Readiness>('/workflows/'+record.id+'/readiness','POST',{revision:record.revision})
        .then(result=>{if(alive) setCheck({revision:record.revision,result});})
        .catch(e=>{if(alive) setCheck({revision:record.revision,error:message(e)});});
    },250);
    return ()=>{alive=false;clearTimeout(timer);};
  },[description,record?.id,record?.revision,saveState,providers,knowledgeRevision]);
  if(!description) return null;
  const manifest=(n:Workflow['nodes'][number])=>catalog.find(m=>m.typeId===n.type && m.version===n.version);
  const used=new Set(graph.nodes.filter(n=>!graph.edges.some(e=>e.enabled && e.source===n.id) && !manifest(n)?.resourceSource).map(n=>n.id));
  for(let i=0;i<graph.nodes.length;i++) for(const e of graph.edges) if(e.enabled && used.has(e.target)) used.add(e.source);
  const fields=graph.nodes.filter(n=>used.has(n.id)).flatMap(node=>(manifest(node)?.fields ?? []).filter(f=>
    !(f.overriddenBy && graph.edges.some(e=>e.enabled && e.target===node.id && e.targetPort===f.overriddenBy))
  ).map(field=>({node,field})));
  const providerFields=fields.filter(x=>x.field.kind==='provider');
  const aliases=[...new Set(providerFields.map(x=>String(x.node.config[x.field.key] ?? '')).filter(Boolean))];
  const resources=graph.nodes.flatMap(node=>(manifest(node)?.fields ?? [])
    .filter(field=>['profile-source','file-source','profile-target'].includes(field.kind)).map(field=>({node,field})));
  const result=saveState==='saved' && check?.revision===record?.revision ? check?.result : undefined;
  const missingProviders=providerFields.filter(({node,field})=>{
    const alias=String(node.config[field.key] ?? '');
    const p=providers.find(p=>p.id===bindings[alias]) ?? providers.find(p=>p.isDefault);
    return (!!alias && !graph.bindings.some(b=>b.kind==='provider' && b.alias===alias)) || !p?.trusted;
  });
  const unselected=resources.filter(({node,field})=>used.has(node.id) && (!node.config[field.key] ||
    (field.kind==='profile-source' && !node.config.sectionId)));
  return <section className="workflow-guide" aria-label="Workflow guide">
    <h2>{description.title}</h2><p>{description.summary}</p>
    {!executing && description.useCase && <p className="guide-purpose">{description.useCase}</p>}
    {!executing && <p className="guide-readiness" role="status">{saveState!=='saved' ? 'Saving changes…' :
      result?.ready ? 'Ready to run · up to '+result.calls+(result.calls===1?' model call':' model calls') :
      result && !result.ready ? 'Configuration required · '+(missingProviders.length?'Select a model provider before running.':result.message) :
      check?.error && check.revision===record?.revision ? 'Readiness unavailable · '+check.error : 'Checking configuration…'}</p>}
    {!!providerFields.length && <section className="guide-setup"><h3>Model provider</h3>
      {!providers.length && <p>Add a model provider to run this workflow. For LM Studio, start its local server and enter the model ID shown there.</p>}
      {!readOnly && aliases.map(alias=><label key={alias}>{aliases.length===1?'Provider':'Provider · '+alias}
        <select aria-label={'Bind provider '+alias} value={bindings[alias] ?? providers.find(p=>p.isDefault)?.id ?? ''} onChange={e=>{if(e.target.value) bind(alias,e.target.value);}}>
          <option value="">Select configured provider</option>
          {providers.map(p=><option key={p.id} value={p.id} disabled={!p.trusted}>{p.alias} · {p.model}{!p.trusted?' · trust required':''}</option>)}
        </select></label>)}
      {!readOnly && providerFields.filter(x=>!x.node.config[x.field.key]).map(({node,field})=><label key={node.id}>{node.label}
        <select value="" onChange={e=>selectProvider(node.id,field.key,e.target.value)}>
          <option value="">{providers.find(p=>p.isDefault)?.trusted?'Use application default':'Select configured provider'}</option>{providers.filter(p=>p.trusted).map(p=><option key={p.id} value={p.id}>{p.alias} · {p.model}</option>)}
        </select></label>)}
      {!!missingProviders.length && <p role="status">Select a configured provider above to send this workflow’s model requests.</p>}
      {!readOnly && <button className={!providers.length?'primary':undefined} onClick={configureProviders}>Configure providers</button>}
    </section>}
    {resources.map(({node,field})=><section className="guide-setup" key={node.id+field.key}><h3>{node.label}</h3>
      {readOnly ? <button onClick={()=>inspect(node.id)}>Inspect source</button> :
        <ConfigField node={node} field={field} providers={providers} bindings={bindings} update={update} selectProvider={selectProvider}/>}
      {!readOnly && field.kind!=='profile-target' && graph.edges.filter(e=>e.source===node.id).map(e=>
        <button key={e.id} onClick={()=>toggleWire(e.id,!e.enabled)}>{e.enabled?'Disconnect':'Reconnect'} to {graph.nodes.find(n=>n.id===e.target)?.label ?? e.target}</button>)}
    </section>)}
    {!!resources.length && !readOnly && <button onClick={openKnowledge}>Open Knowledge library</button>}
    {!!unselected.length && <p role="status">Select the required local knowledge sources above.</p>}
    {!!result && !result.ready && !missingProviders.length && !unselected.length &&
      <button onClick={()=>{const region=description.regions.find(r=>r.target.kind==='node' && result.message.includes(graph.nodes.find(n=>n.id===r.target.id)?.label ?? '\u0000'));
        if(region?.target.kind==='node') inspect(region.target.id);else if(resources[0]) inspect(resources[0].node.id);
      }} disabled={!resources.length && !description.regions.some(r=>r.target.kind==='node' && result.message.includes(graph.nodes.find(n=>n.id===r.target.id)?.label ?? '\u0000'))}>Inspect configuration</button>}
    <details className="guide-details"><summary>How to use this workflow</summary>
      <p>{description.useCase}</p><ol>{description.steps.map(s=><li key={s}>{s}</li>)}</ol>
      <h3>Requirements</h3><ul>{description.resources.map(s=><li key={s}>{s}</li>)}</ul>
      <h3>Expected outputs</h3><ul>{description.outputs.map(s=><li key={s}>{s}</li>)}</ul>
      <h3>Limitations</h3><ul>{description.limitations.map(s=><li key={s}>{s}</li>)}</ul>
      <h3>Explore the circuit</h3>
      {description.regions.map((r,index)=>{
        const target=r.target;
        const exists=target.kind==='node'?graph.nodes.some(n=>n.id===target.id):graph.groups?.some(g=>g.id===target.id);
        return <div className="guide-region" key={target.kind+target.id+index}><strong>{r.label}</strong><p>{r.description}</p>
          <button disabled={!exists} onClick={()=>target.kind==='node'?locate(target.id):focusGroup(target.id)}>{exists?'Locate on canvas':'Unavailable'}</button>
          {exists && target.kind==='node' && <button onClick={()=>inspect(target.id)}>Inspect</button>}</div>;
      })}
      <h3>Try next</h3><ul>{description.experiments.map(s=><li key={s}>{s}</li>)}</ul>
    </details>
  </section>;
}
export {DescriptionEditor} from './editor.tsx';
