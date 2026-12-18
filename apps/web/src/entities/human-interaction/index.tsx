import {createContext,useContext,useEffect,useRef,useState} from 'react';
import type {HumanAction,Interaction,InteractionSpec,ProfileProposal} from '@circuits/contracts';
import {SurfaceDialog,TextAreaField} from '../../shared/text-editor/index.tsx';
import {Markdown} from '../../shared/markdown/index.tsx';
import {participantColor} from '../../shared/participant-color.ts';

const Drafts=createContext<{values:Record<string,string>;set:(id:string,value:string)=>void}>({values:{},set:()=>{}});
export const useHumanDrafts=()=>useContext(Drafts);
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

type HumanProps={interaction:Interaction;history?:Interaction[];onAction:(a:HumanAction)=>Promise<void>;renderOriginal?:(text:string)=>React.ReactNode;focused?:boolean;inline?:boolean;conversationBusy?:boolean;onStop?:()=>void};
export function isConversationComposerSpec(spec:InteractionSpec|undefined) {
  return !!spec && spec.presentation==='conversation' && spec.fields.length===2 &&
    spec.fields.some(f=>f.id==='text' && !f.options) && spec.fields.some(f=>f.id==='recipients' && f.options) &&
    spec.actions.some(a=>a.id==='send') && spec.actions.every(a=>a.id==='send' || a.id==='end');
}
export function HumanInteraction(props:HumanProps) {
  if(props.interaction.request.profileReview) return <ProfileReviewInteraction {...props} proposal={props.interaction.request.profileReview}/>;
  const spec=props.interaction.request.specification;
  if(spec && isConversationComposerSpec(spec)) return <ConversationComposer {...props} spec={spec}/>;
  return props.interaction.request.specification
    ? <AdaptiveHumanInteraction {...props} spec={props.interaction.request.specification}/>
    : <LegacyHumanInteraction {...props}/>;
}
function ProfileReviewInteraction({interaction,proposal,onAction,focused=false}:HumanProps & {proposal:ProfileProposal}) {
  const drafts=useContext(Drafts),key=interaction.id+'/profile-review';
  const [revealed,setRevealed]=useState<string[]>([]);
  const [sending,setSending]=useState(false),[error,setError]=useState('');
  type Entry={selected:boolean;content:string};
  let saved:Record<string,Entry>={};
  try {saved=JSON.parse(drafts.values[key] ?? '{}') as Record<string,Entry>;} catch {/* Start with the proposal. */}
  const entries=Object.fromEntries(proposal.changes.map(c=>[c.sectionId,saved[c.sectionId] ?? {selected:true,content:c.content}])) as Record<string,Entry>;
  function update(id:string,patch:Partial<Entry>) {drafts.set(key,JSON.stringify({...entries,[id]:{...entries[id],...patch}}));}
  async function send(action:HumanAction) {
    if(sending) return;
    setSending(true);setError('');
    try {await onAction(action);} catch(e) {setError(e instanceof Error?e.message:'Review failed');} finally {setSending(false);}
  }
  const unseen=proposal.changes.some(c=>c.sensitivity==='private' && entries[c.sectionId]?.selected && !revealed.includes(c.sectionId));
  return <section className={'human-interaction profile-review nodrag nowheel'+(focused?' human-focused':'')} aria-label="Profile change review">
    <div className="profile-review-content"><strong>Review profile changes</strong><small>Target revision {proposal.expectedRevision} · {proposal.changes.length} proposed</small>
    <p>Choose sections and edit their proposed content before approving. Refresh keeps selected edits and creates a new review.</p>
    {!proposal.changes.length && <p>No changes were proposed.</p>}
    {proposal.changes.map(c=><section className="profile-review-section" key={c.sectionId}>
      <label><input type="checkbox" checked={entries[c.sectionId]!.selected} onChange={e=>update(c.sectionId,{selected:e.target.checked})}/> {c.name} · {c.operation}</label>
      <small>{c.provenance.kind} · round {c.provenance.round} · {c.sensitivity}</small>
      {c.sensitivity==='private' && !revealed.includes(c.sectionId) ?
        <button onClick={()=>setRevealed(old=>[...old,c.sectionId])}>Reveal private section</button> : <>
          <details><summary>Existing content</summary><Markdown text={c.existing || '(Empty section)'}/></details>
          {c.provenance.evidence && <details><summary>Model-reported evidence</summary><Markdown text={c.provenance.evidence}/></details>}
          <div className="field-stack"><span>Proposed content</span><TextAreaField label={'Proposed '+c.name} value={entries[c.sectionId]!.content}
            onChange={content=>update(c.sectionId,{content})}/></div>
        </>}
    </section>)}</div>
    <div className="human-actions"><button disabled={sending} onClick={()=>void send({action:'reject'})}>Reject proposal</button>
      <button disabled={sending} onClick={()=>void send({action:'refresh-profile',
        changes:proposal.changes.filter(c=>entries[c.sectionId]!.selected).map(c=>({sectionId:c.sectionId,content:entries[c.sectionId]!.content}))})}>Refresh against current profile</button>
      <button className="human-primary" disabled={sending || unseen} onClick={()=>void send({action:'review-profile',
        changes:proposal.changes.filter(c=>entries[c.sectionId]!.selected).map(c=>({sectionId:c.sectionId,content:entries[c.sectionId]!.content}))})}>Approve selected changes</button></div>
    {error && <p role="alert">{error}</p>}
  </section>;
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
  const validField=(id:string)=>{
    const field=spec.fields.find(f=>f.id===id), value=values[id];
    if(!value?.trim()) return false;
    if(!field?.options) return true;
    try {const selected:unknown=JSON.parse(value);return Array.isArray(selected) && selected.length>0;} catch {return false;}
  };
  return <section className={'human-interaction adaptive-interaction nodrag nowheel'+(spec.presentation==='conversation'?' conversation-composer':'')+(focused?' human-focused':'')} aria-label="Human interaction">
    <div className="adaptive-content">
    <strong>{spec.title}</strong><small>WAITING FOR HUMAN</small>
    {spec.instructions && <p>{spec.instructions}</p>}
    {spec.presentation!=='conversation' && <div className="adaptive-task"><Markdown text={spec.task}/></div>}
    {spec.context && <details><summary>Relevant information</summary><Markdown text={spec.context}/></details>}
    {spec.feedback && <div className="adaptive-feedback"><small>Latest feedback</small><Markdown text={spec.feedback}/></div>}
    {spec.progress && <div className="adaptive-progress"><span>{spec.progress.label ?? 'Progress'} · {spec.progress.current} / {spec.progress.total}</span>
      <progress value={Math.min(spec.progress.current,spec.progress.total)} max={spec.progress.total}/></div>}
    {spec.fields.map(field=><div className="field-stack" key={field.id}><span>{field.label}{field.required?' *':''}</span>
      {field.options ? <fieldset><legend>{field.label}</legend>{field.options.map(option=>{
        let selected:string[]=[];try {selected=JSON.parse(values[field.id] ?? '[]') as string[];} catch { /* Empty selection */ }
        return <label key={option.id}><input type="checkbox" checked={selected.includes(option.id)} onChange={e=>{
          const next=e.target.checked?[...selected,option.id]:selected.filter(id=>id!==option.id);
          drafts.set(draftKey,JSON.stringify({...values,[field.id]:JSON.stringify(next)}));
        }}/>{option.label}</label>;
      })}</fieldset> : spec.presentation==='conversation' ?
      <textarea aria-label={field.label} placeholder={field.placeholder ?? 'Write a message…'} value={values[field.id] ?? ''} maxLength={field.maxLength}
        onChange={e=>drafts.set(draftKey,JSON.stringify({...values,[field.id]:e.target.value}))}/> : <TextAreaField label={field.label} value={values[field.id] ?? ''} maxLength={field.maxLength} placeholder={field.placeholder}
        onChange={v=>drafts.set(draftKey,JSON.stringify({...values,[field.id]:v}))}/>}</div>)}
    {spec.state && Object.keys(spec.state).length>0 && <details><summary>Session state</summary>
      <dl>{Object.entries(spec.state).map(([key,v])=><div key={key}><dt>{key}</dt><dd>{String(v ?? '—')}</dd></div>)}</dl></details>}
    {!!history.length && <details><summary>Previous interactions ({history.length})</summary>
      {history.map(i=><section key={i.id}><strong>{i.request.specification?.title ?? 'Interaction'}</strong>
        <Markdown text={i.request.specification?.task ?? String(i.request.value.value)}/>
        <pre>{JSON.stringify(i.action,null,2)}</pre></section>)}</details>}
    </div>
    <div className="human-actions adaptive-actions">{spec.actions.map(action=><button key={action.id}
      className={action.presentation==='primary'?'human-primary':action.presentation==='danger'?'human-danger':''}
      title={action.description} disabled={sending || !action.enabled || [...spec.fields.filter(f=>f.required).map(f=>f.id),...action.requiredFields].some(id=>!validField(id))}
      onClick={()=>void send({action:'choose',id:action.id,values})}>{action.label}</button>)}
      {spec.showCancel!==false && <button disabled={sending} onClick={()=>void send({action:'cancel'})}>Cancel run</button>}
    </div>
    {error && <p role="alert" className="status-error">{error}</p>}
  </section>;
}

function ConversationComposer({interaction,spec,onAction,conversationBusy=false,onStop}:HumanProps & {spec:InteractionSpec}) {
  const drafts=useContext(Drafts);
  const textKey=interaction.runId+'/'+interaction.nodeId+'/conversation-text';
  const selectionKey=interaction.runId+'/'+interaction.nodeId+'/recipients';
  const options=spec.fields.find(f=>f.id==='recipients')!.options!;
  const sendAction=spec.actions.find(a=>a.id==='send')!;
  const endAction=spec.actions.find(a=>a.id==='end');
  const [sending,setSending]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  let selected=options.map(o=>o.id);
  if(drafts.values[selectionKey]!==undefined) try {
    const saved:unknown=JSON.parse(drafts.values[selectionKey]!);
    if(Array.isArray(saved)) selected=options.filter(o=>saved.includes(o.id)).map(o=>o.id);
  } catch {/* Use the available recipients. */}
  const value=drafts.values[textKey] ?? '';
  const selection=(ids:string[])=>drafts.set(selectionKey,JSON.stringify(ids));
  async function submit(id:'send'|'end') {
    if(conversationBusy || lock.current || id==='send' && (!sendAction.enabled || !value.trim() || !selected.length)) return;
    if(id==='end' && !endAction?.enabled) return;
    lock.current=true;setSending(true);setError('');
    try {
      await onAction({action:'choose',id,values:id==='send'?{text:value,recipients:JSON.stringify(selected)}:{}});
      if(id==='send') drafts.set(textKey,'');
    } catch(e) {setError(e instanceof Error?e.message:'Action failed');}
    finally {lock.current=false;setSending(false);}
  }
  return <section className="conversation-composer" aria-label="Human interaction">
    {options.length>1 && <div className="recipient-chips" aria-label="Recipients">
      <span>Send to</span>
      <button className="recipient-all" disabled={sending} onClick={()=>selection(options.map(o=>o.id))}>All</button>
      {options.map((o,i)=><label key={o.id} className={'recipient-chip '+(selected.includes(o.id)?'selected':'')}
        style={{'--participant-color':participantColor(i)} as React.CSSProperties}>
        <input type="checkbox" checked={selected.includes(o.id)} disabled={sending} onChange={e=>
          selection(e.target.checked?[...selected,o.id]:selected.filter(id=>id!==o.id))}/>{o.label}
      </label>)}
      <small>{selected.length} recipient{selected.length===1?'':'s'}</small>
    </div>}
    <div className="composer-input">
      <textarea aria-label={spec.fields.find(f=>f.id==='text')!.label} placeholder={spec.fields.find(f=>f.id==='text')!.placeholder ?? 'Write a message…'}
        value={value} disabled={sending} maxLength={spec.fields.find(f=>f.id==='text')!.maxLength} rows={2}
        onChange={e=>drafts.set(textKey,e.target.value)} onKeyDown={e=>{
          if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229) {
            e.preventDefault();if(!e.repeat && !conversationBusy) void submit('send');
          }
        }}/>
      {conversationBusy && onStop ? <button className="stop" onClick={onStop}>Stop run</button> :
        <button className="human-primary" disabled={sending || !sendAction.enabled || !value.trim() || !selected.length}
          onClick={()=>void submit('send')}>Send</button>}
    </div>
    {endAction && !conversationBusy && <details className="composer-menu"><summary>Session actions</summary>
      <button disabled={sending || !endAction.enabled} onClick={()=>void submit('end')}>{endAction.label}</button></details>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
