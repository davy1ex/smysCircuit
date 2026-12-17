import {createContext,useContext,useEffect,useState} from 'react';
import type {HumanAction,Interaction,InteractionSpec} from '@circuits/contracts';
import {SurfaceDialog,TextAreaField} from '../../shared/text-editor/index.tsx';
import {Markdown} from '../../shared/markdown/index.tsx';

const Drafts=createContext<{values:Record<string,string>;set:(id:string,value:string)=>void}>({values:{},set:()=>{}});
export function HumanDraftProvider({children}:{children:React.ReactNode}) {
  const [values,setValues]=useState<Record<string,string>>({});
  return <Drafts.Provider value={{values,set:(id,value)=>setValues(old=>({...old,[id]:value}))}}>{children}</Drafts.Provider>;
}
function LegacyHumanInteraction({interaction,history=[],onAction,renderOriginal,focused=false,inline=false}:{interaction:Interaction;history?:Interaction[];onAction:(a:HumanAction)=>Promise<void>;renderOriginal?:(text:string)=>React.ReactNode;focused?:boolean;inline?:boolean}) {
  const {request}=interaction;
  const original=typeof request.value.value==='string' ? request.value.value : JSON.stringify(request.value.value,null,2);
  const drafts=useContext(Drafts);
  const value=drafts.values[interaction.id] ?? (request.mode==='review'?original:'');
  const setValue=(value:string)=>drafts.set(interaction.id,value);
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  const [expanded,setExpanded]=useState(false);
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{
    const timer=setInterval(()=>setNow(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const seconds=Math.max(0,Math.floor((now-Date.parse(interaction.at))/1000));
  async function send(action:HumanAction) {
    if(sending) return;
    setSending(true);setError('');
    try {await onAction(action);} catch(e) {setError(e instanceof Error?e.message:'Action failed');}
    finally {setSending(false);}
  }
  return <section className={'human-interaction nodrag nowheel'+(focused?' human-focused':'')} aria-label="Human interaction">
    <strong>{request.mode==='response'?'HUMAN RESPONSE':'HUMAN INTERLOCK'}</strong>
    <small>{interaction.iteration?'Attempt '+interaction.iteration+' · ':''}{request.mode==='response'?'WAITING FOR ANSWER':'WAITING FOR OPERATOR'} · {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</small>
    {focused && <small>Requested {new Date(interaction.at).toLocaleString()}</small>}
    {focused ? <div className="human-original"><h3>{request.mode==='response'?'Question':'Original proposal'}</h3><Markdown text={original}/></div> :
      renderOriginal ? <div className="field-stack"><span>{request.mode==='response'?'Question':'Original proposal'}</span>
      {renderOriginal(original)}<details><summary>View source</summary>
        <textarea aria-label="Original proposal" readOnly value={original} rows={5}/></details></div> :
      <label className="field-stack">{request.mode==='response'?'Question':'Original proposal'}
        <textarea aria-label="Original proposal" readOnly value={original} rows={5}/>
      </label>}
    {!focused && !inline && <button onClick={()=>setExpanded(true)}>Expand original</button>}
    {expanded && <SurfaceDialog title="Original proposal" onClose={()=>setExpanded(false)}>
      <textarea className="expanded-text" aria-label="Original proposal expanded" readOnly value={original}/>
      <footer><button onClick={()=>setExpanded(false)}>Close view</button></footer>
    </SurfaceDialog>}
    {request.mode!=='approval' && <div className="field-stack"><span>{request.mode==='response'?'Your answer':'Edited task'}</span>
      {focused || inline ? <textarea aria-label={request.mode==='response'?'Your answer':'Edited task'} value={value} maxLength={200000} onChange={e=>setValue(e.target.value)}/> :
        <TextAreaField label={request.mode==='response'?'Your answer':'Edited task'} value={value} onChange={setValue}/>}
    </div>}
    {!!history.length && <details><summary>Previous answers ({history.length})</summary>
      {history.map(i=><section key={i.id}><strong>Attempt {i.iteration}</strong>
        <p>Question</p><pre>{String(i.request.value.value)}</pre>
        <p>Answer</p><pre>{i.action && 'value' in i.action?i.action.value:'No answer recorded'}</pre></section>)}
    </details>}
    <div className="human-actions">
      <button disabled={sending} onClick={()=>void send({action:request.mode==='response'?'cancel':'reject'})}>{request.mode==='response'?'Cancel':'Reject'}</button>
      {request.mode!=='response' && <button disabled={sending} onClick={()=>void send({action:'approve'})}>Approve original</button>}
      {request.mode==='review' && <button className="human-primary" disabled={sending || !value.length} onClick={()=>void send({action:'edit',value})}>Approve edited</button>}
      {request.mode==='response' && <button className="human-primary" disabled={sending || !value.length} onClick={()=>void send({action:'submit',value})}>Submit answer</button>}
    </div>
    {error && <p role="alert" className="status-error">{error}</p>}
  </section>;
}

type HumanProps={interaction:Interaction;history?:Interaction[];onAction:(a:HumanAction)=>Promise<void>;renderOriginal?:(text:string)=>React.ReactNode;focused?:boolean;inline?:boolean};
export function HumanInteraction(props:HumanProps) {
  return props.interaction.request.specification
    ? <AdaptiveHumanInteraction {...props} spec={props.interaction.request.specification}/>
    : <LegacyHumanInteraction {...props}/>;
}
function AdaptiveHumanInteraction({interaction,spec,history=[],onAction,focused=false}:HumanProps & {spec:InteractionSpec}) {
  const drafts=useContext(Drafts);
  const draftKey=interaction.id+'/values';
  let values:Record<string,string>={};
  try {values=JSON.parse(drafts.values[draftKey] ?? '{}') as Record<string,string>;} catch { /* Start with an empty draft. */ }
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  async function send(action:HumanAction) {
    if(sending) return;
    setSending(true);setError('');
    try {await onAction(action);} catch(e) {setError(e instanceof Error?e.message:'Action failed');}
    finally {setSending(false);}
  }
  return <section className={'human-interaction adaptive-interaction nodrag nowheel'+(focused?' human-focused':'')} aria-label="Human interaction">
    <div className="adaptive-content">
    <strong>{spec.title}</strong><small>WAITING FOR HUMAN</small>
    {spec.instructions && <p>{spec.instructions}</p>}
    <div className="adaptive-task"><Markdown text={spec.task}/></div>
    {spec.context && <details><summary>Relevant information</summary><Markdown text={spec.context}/></details>}
    {spec.feedback && <div className="adaptive-feedback"><small>Latest feedback</small><Markdown text={spec.feedback}/></div>}
    {spec.progress && <div className="adaptive-progress"><span>{spec.progress.label ?? 'Progress'} · {spec.progress.current} / {spec.progress.total}</span>
      <progress value={Math.min(spec.progress.current,spec.progress.total)} max={spec.progress.total}/></div>}
    {spec.fields.map(field=><div className="field-stack" key={field.id}><span>{field.label}{field.required?' *':''}</span>
      <TextAreaField label={field.label} value={values[field.id] ?? ''} maxLength={field.maxLength} placeholder={field.placeholder}
        onChange={v=>drafts.set(draftKey,JSON.stringify({...values,[field.id]:v}))}/></div>)}
    {spec.state && Object.keys(spec.state).length>0 && <details><summary>Session state</summary>
      <dl>{Object.entries(spec.state).map(([key,v])=><div key={key}><dt>{key}</dt><dd>{String(v ?? '—')}</dd></div>)}</dl></details>}
    {!!history.length && <details><summary>Previous interactions ({history.length})</summary>
      {history.map(i=><section key={i.id}><strong>{i.request.specification?.title ?? 'Interaction'}</strong>
        <Markdown text={i.request.specification?.task ?? String(i.request.value.value)}/>
        <pre>{JSON.stringify(i.action,null,2)}</pre></section>)}</details>}
    </div>
    <div className="human-actions adaptive-actions">{spec.actions.map(action=><button key={action.id}
      className={action.presentation==='primary'?'human-primary':action.presentation==='danger'?'human-danger':''}
      title={action.description} disabled={sending || !action.enabled || [...spec.fields.filter(f=>f.required).map(f=>f.id),...action.requiredFields].some(id=>!values[id]?.trim())}
      onClick={()=>void send({action:'choose',id:action.id,values})}>{action.label}</button>)}
      {spec.showCancel!==false && <button disabled={sending} onClick={()=>void send({action:'cancel'})}>Cancel run</button>}
    </div>
    {error && <p role="alert" className="status-error">{error}</p>}
  </section>;
}
