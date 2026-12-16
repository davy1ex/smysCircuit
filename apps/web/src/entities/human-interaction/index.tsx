import {useState} from 'react';
import type {HumanAction,Interaction} from '@circuits/contracts';

export function HumanInteraction({interaction,onAction}:{interaction:Interaction;onAction:(a:HumanAction)=>Promise<void>}) {
  const {request}=interaction;
  const original=typeof request.value.value==='string' ? request.value.value : JSON.stringify(request.value.value,null,2);
  const [value,setValue]=useState(request.mode==='review'?original:'');
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  async function send(action:HumanAction) {
    if(sending) return;
    setSending(true);setError('');
    try {await onAction(action);} catch(e) {setError(e instanceof Error?e.message:'Action failed');}
    finally {setSending(false);}
  }
  return <section className="human-interaction nodrag nowheel" aria-label="Human interaction">
    <strong>{request.mode==='response'?'HUMAN RESPONSE':'HUMAN INTERLOCK'}</strong>
    <small>{request.mode==='response'?'WAITING FOR ANSWER':'WAITING FOR OPERATOR'}</small>
    <label className="field-stack">{request.mode==='response'?'Question':'Proposed task'}
      <textarea aria-label="Original proposal" readOnly value={original} rows={5}/>
    </label>
    {request.mode!=='approval' && <label className="field-stack">{request.mode==='response'?'Your answer':'Edited task'}
      <textarea aria-label={request.mode==='response'?'Your answer':'Edited task'} value={value} maxLength={200000} rows={5} onChange={e=>setValue(e.target.value)}/>
    </label>}
    <div className="human-actions">
      <button disabled={sending} onClick={()=>void send({action:request.mode==='response'?'cancel':'reject'})}>{request.mode==='response'?'Cancel':'Reject'}</button>
      {request.mode!=='response' && <button disabled={sending} onClick={()=>void send({action:'approve'})}>Approve original</button>}
      {request.mode==='review' && <button className="human-primary" disabled={sending || !value.length} onClick={()=>void send({action:'edit',value})}>Approve edited</button>}
      {request.mode==='response' && <button className="human-primary" disabled={sending || !value.length} onClick={()=>void send({action:'submit',value})}>Submit answer</button>}
    </div>
    {error && <p role="alert" className="status-error">{error}</p>}
  </section>;
}
