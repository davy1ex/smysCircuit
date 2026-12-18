import {ConversationExcerpt,ParticipantExcerpt} from '../../entities/conversation/index.tsx';
import {GraphThumbnail} from '../../shared/graph-thumbnail.tsx';
import {Icon} from '../../shared/icons.tsx';
import type {IconName} from '../../shared/icons.tsx';
import type {WorkflowPreview} from '@circuits/contracts';

type Panel={title:string;text:string;icon:IconName};
type Recipe=
  | {kind:'chat';turns:{speaker:string;text:string;kind:'human'|'assistant'}[]}
  | {kind:'columns';panels:Panel[];prompt?:string}
  | {kind:'document';document:string;lines:string[];findings:Panel[]}
  | {kind:'profile';name:string;traits:string[];answer:string}
  | {kind:'sequence';panels:Panel[]}
  | {kind:'exercise';task:string;attempt:string;hint:string}
  | {kind:'checks';checks:Panel[];verdict:string};
const panel=(title:string,text:string,icon:IconName='viewer'):Panel=>({title,text,icon});
const columns=(...panels:Panel[]):Recipe=>({kind:'columns',panels});
const sequence=(...panels:Panel[]):Recipe=>({kind:'sequence',panels});
const checks=(verdict:string,...items:Panel[]):Recipe=>({kind:'checks',checks:items,verdict});
const chat=(...texts:string[]):Recipe=>({kind:'chat',turns:texts.map((text,i)=>({text,speaker:i%2?'Assistant':'You',kind:i%2?'assistant':'human'}))});

// Prepared fictional excerpts. No run objects, local resources or provider calls are needed.
const recipes:Record<string,Recipe>={
  'hello-intelligence':chat('Why does the Moon change shape?','We see different portions of its sunlit half.'),
  'chat-reconstructed':chat('Suggest a café name.','The Paper Lantern.','Make it shorter.','Lantern.'),
  multichat:{kind:'columns',prompt:'Design a reading room',panels:[
    panel('Engineer','Flexible lighting.','settings'),panel('Critic','Check access and noise.','inspect'),panel('Inventor','Movable book islands.','activity')]},
  'document-analysis':{kind:'document',document:'Library report',lines:['Sunday opening begins in May.','Weekend visits rose by 20%.'],findings:[panel('Key point','Demand is rising.','check'),panel('Question','Who covers staffing?','inspect')]},
  'personal-assistant':{kind:'profile',name:'Alex Morgan',traits:['Short sessions','Written plans'],answer:'Reserve two 25-minute blocks for priorities.'},
  'draft-critique-rewrite':sequence(panel('Draft','Open a reading room.','source'),panel('Critique','Specify staffing.','inspect'),panel('Rewrite','Pilot a staffed room.','check')),
  'model-comparison':{kind:'columns',prompt:'Reduce food waste',panels:[panel('Model A','Offer smaller portions.','model'),panel('Model B','Track waste weekly.','model')]},
  'brain-gym':{kind:'exercise',task:'7 × 8 = ?',attempt:'My answer · 54',hint:'Double 7 × 4.'},
  'brain-gym-v2':{kind:'exercise',task:'7 × 8 = ?',attempt:'My answer · 54',hint:'Double 28, then retry.'},
  'brain-gym-v3':{kind:'exercise',task:'7 × 8 = ?',attempt:'My answer · 54',hint:'Try doubling 28.'},
  'copium-detector':checks('Plausible · evidence incomplete',panel('Logic','Assumptions','check'),panel('Bias','Self-interest','inspect'),panel('Values','Consistent','check')),
  'chatgpt-disassembled':sequence(panel('System','Answer concisely.','sliders'),panel('Context','Lunar eclipse','book'),panel('Response','Earth blocks sunlight.','viewer')),
  'controlled-amnesia':columns(panel('Without opinion','Needs evidence.','viewer'),panel('With opinion','Seems promising.','viewer')),
  'late-friend-amnesia':columns(panel('Facts','More data needed.'),panel('Opinion','Promising plan.'),panel('Identity','Emphasis changes.')),
  'internet-argument-machine':checks('Compare the trade-offs',panel('For','Lower costs'),panel('Against','Less precision')),
  'broken-telephone':sequence(panel('Original','Blue notebook Friday'),panel('Relay','Notebook this week'),panel('Final','Deliver notebook')),
  'human-interlock':sequence(panel('Decode','Prepare a proposal'),panel('Review','Edit hours','inspect'),panel('Execute','Revised proposal','check')),
  'context-laboratory':columns(panel('No context','General plan'),panel('With context','Fits the time limit')),
  'intellectual-department':sequence(panel('Advocate','Pilot the plan'),panel('Review','Check staffing','inspect'),panel('Director','Start small','check')),
  'genesis-machine':sequence(panel('Idea','Shared tool shelf','activity'),panel('Review','Check maintenance','inspect'),panel('Synthesis','Pilot a lending log','check')),
  'temperature-bench':columns(panel('Low','Weekly checklist'),panel('Medium','Shared calendar'),panel('High','Rotating board')),
  'adaptive-interview':{kind:'chat',turns:[{speaker:'Interviewer',text:'What would you learn?',kind:'assistant'},{speaker:'You',text:'Sketching',kind:'human'},{speaker:'Interviewer',text:'Which skill first?',kind:'assistant'}]},
  'personal-context-laboratory':columns(panel('Baseline','Plan an afternoon'),panel('Personal','Use short sessions')),
  'digital-conscience':checks('Explain the delay',panel('Principles','Communicate'),panel('Goals','Quality')),
  'writing-style-context':{kind:'document',document:'Style notes',lines:['Short sentences.','Clear headings.'],findings:[panel('Draft','The library opens Sunday.','source')]},
  'know-thyself':sequence(panel('Interview','Work habits?'),panel('Draft','Written plans'),panel('Review','Approve profile','check')),
  'intellectual-conference':columns(panel('Proposer','Test a pilot'),panel('Critic','Check staffing'),panel('Reviewer','Start small')),
  'useless-messenger':{kind:'chat',turns:[{speaker:'A',text:'Any updates?',kind:'assistant'},{speaker:'B',text:'None yet.',kind:'assistant'},{speaker:'C',text:'I will relay that.',kind:'assistant'}]},
  'flip-flop-detector':checks('Positions differ',panel('Model A','Conditional'),panel('Model B','Oppose'))
};
const colors=['#48c7d7','#b39af8','#e5b567'];
export function TemplateVisualPreview({id,preview,large=false}:{id:string;preview:WorkflowPreview;large?:boolean}) {
  const r=recipes[id];
  const content=!r?<GraphThumbnail preview={preview}/>:r.kind==='chat'?<ConversationExcerpt turns={r.turns}/>:
    r.kind==='columns'?<div className="tpl-columns">{r.prompt && <div className="tpl-prompt"><Icon name="source"/>{r.prompt}</div>}
      <ParticipantExcerpt participants={r.panels.map((p,i)=>({name:p.title,text:p.text,color:colors[i%3]!}))}/></div>:
    r.kind==='document'?<div className="tpl-document"><div className="tpl-paper"><strong><Icon name="book"/>{r.document}</strong>
      {r.lines.map(l=><span key={l}>{l}</span>)}</div><div className="tpl-findings">{r.findings.map(p=><PreviewPanel key={p.title} p={p}/>)}</div></div>:
    r.kind==='profile'?<div className="tpl-profile"><div className="tpl-person"><span className="tpl-avatar">AM</span><strong>{r.name}</strong>
      <div className="tpl-tags">{r.traits.map(t=><span key={t}>{t}</span>)}</div></div>
      <div className="tpl-answer"><Icon name="viewer"/><span>{r.answer}</span></div></div>:
    r.kind==='sequence'?<div className="tpl-sequence">{r.panels.map((p,i)=><div className="tpl-step" key={p.title}>
      <span className="tpl-step-number">{i+1}</span><PreviewPanel p={p}/></div>)}</div>:
    r.kind==='exercise'?<div className="tpl-exercise"><strong>{r.task}</strong><div className="tpl-attempt">{r.attempt}</div>
      <div className="tpl-hint"><Icon name="activity"/><span>{r.hint}</span></div></div>:
    <div className="tpl-checks"><div>{r.checks.map(p=><PreviewPanel key={p.title} p={p}/>)}</div>
      <div className="tpl-verdict"><Icon name="check"/><span>{r.verdict}</span></div></div>;
  return <div className={'template-visual '+(large?'large ':'')+(r?'visual-'+r.kind:'visual-graph')} aria-hidden="true">{content}</div>;
}
function PreviewPanel({p}:{p:Panel}) {
  return <div className="tpl-panel"><strong><Icon name={p.icon}/>{p.title}</strong><span>{p.text}</span></div>;
}
