import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import type {Workflow,WorkflowPreview} from '@circuits/contracts';
import type {RegistryPort} from '@circuits/component-sdk';
import {projectPreview} from '../infrastructure/library.ts';

export const files:Record<string,string>={
  'hello-intelligence':'01-hello-intelligence','chatgpt-disassembled':'02-chatgpt-disassembled',
  'controlled-amnesia':'03-controlled-amnesia','internet-argument-machine':'04-internet-argument-machine',
  'broken-telephone':'05-broken-telephone','human-interlock':'06-human-interlock','brain-gym':'07-brain-gym',
  'context-laboratory':'08-context-laboratory','intellectual-department':'09-intellectual-department',
  'genesis-machine':'10-genesis-machine','temperature-bench':'11-temperature-bench','brain-gym-v2':'12-brain-gym-v2',
  'brain-gym-v3':'13-brain-gym-v3','adaptive-interview':'14-adaptive-interview','late-friend-amnesia':'15-late-friend-amnesia',
  'personal-context-laboratory':'16-personal-context-laboratory','digital-conscience':'17-digital-conscience',
  'writing-style-context':'18-writing-style-context','know-thyself':'19-know-thyself','copium-detector':'20-copium-detector',
  'chat-reconstructed':'21-chat-reconstructed','multichat':'22-multichat','intellectual-conference':'23-intellectual-conference',
  'useless-messenger':'24-useless-messenger','flip-flop-detector':'25-flip-flop-detector',
  'document-analysis':'26-document-analysis','personal-assistant':'27-personal-assistant',
  'draft-critique-rewrite':'28-draft-critique-rewrite','model-comparison':'29-model-comparison'
};
export type TemplateCategory='Core'|'Laboratory'|'Applications'|'Playground';
export type TemplateCard={id:string;name:string;category:TemplateCategory;description:string;exampleResult:string;
  resources:string[];selection?:'profile'|'file';preview:WorkflowPreview};
const core=['hello-intelligence','chat-reconstructed','multichat','document-analysis','personal-assistant','draft-critique-rewrite','model-comparison'];
const laboratory=['chatgpt-disassembled','controlled-amnesia','late-friend-amnesia','context-laboratory','temperature-bench','flip-flop-detector','personal-context-laboratory'];
const playground=['genesis-machine','internet-argument-machine','broken-telephone','useless-messenger'];
const titles:Record<string,string>={'hello-intelligence':'Basic Inference','chat-reconstructed':'Chat with Memory','multichat':'MultiChat','brain-gym':'Brain Gym','brain-gym-v2':'Brain Gym v2','brain-gym-v3':'Brain Gym v3','copium-detector':'Copium Detector'};
const descriptions:Record<string,string>={
 'chatgpt-disassembled':'Inspect how instructions, context and messages form a model request.',
 'controlled-amnesia':'Compare critics with and without an opinion in their context.',
 'late-friend-amnesia':'Compare responses with facts, opinions and identity context.',
 'internet-argument-machine':'Generate opposing arguments and evaluate their reasoning.',
 'broken-telephone':'Follow a task through five sequential text relays.',
 'human-interlock':'Review or edit a decoded task before the executor receives it.',
 'context-laboratory':'Compare requests with and without explicit context.',
 'intellectual-department':'Review independent arguments and synthesize an assessment.',
 'temperature-bench':'Compare responses with different sampling settings.',
 'brain-gym':'Practice an exercise and submit an answer for evaluation.',
 'brain-gym-v2':'Practice with bounded feedback and numeric answer checks.',
 'adaptive-interview':'Answer an interviewer who adapts the next question.',
 'personal-context-laboratory':'Compare requests using selected local knowledge sources.',
 'digital-conscience':'Evaluate a decision against selected personal criteria.',
 'writing-style-context':'Explore writing with explicitly selected style context.',
 'document-analysis':'Analyze a selected local document and summarize its key points.',
 'personal-assistant':'Ask for help using an explicitly selected profile section.',
 'draft-critique-rewrite':'Draft a text, critique it and rewrite it using the feedback.',
 'model-comparison':'Send the same question to two independently bound models and compare their answers.'
};
const results:Record<string,string>={
 'chatgpt-disassembled':'Request · Explain a lunar eclipse.\nSystem · Answer concisely.\nResponse · The Earth passes between the Sun and Moon.',
 'controlled-amnesia':'Critic A · The proposal lacks evidence.\nCritic B · The proposal sounds convincing.\nContext · Only B received the opinion.',
 'late-friend-amnesia':'Facts only · More measurements are needed.\nWith opinion · The plan seems promising.\nWith identity · The same evidence receives a different emphasis.',
 'internet-argument-machine':'For · A shared bell could simplify maintenance.\nAgainst · Public clocks offer precise time.\nEvaluation · Compare costs and accessibility.',
 'broken-telephone':'Original · Deliver the blue notebook on Friday.\nRelay 3 · Deliver a notebook this week.\nFinal · Deliver the notebook.',
 'human-interlock':'Decoded task · Prepare a reading room proposal.\nReview · Edit the opening hours.\nExecutor · Draft the revised proposal.',
 'context-laboratory':'Without context · Suggest a general plan.\nWith context · Include the stated time limit.\nComparison · The second plan uses the supplied constraint.',
 'intellectual-department':'Advocate · Pilot the proposal.\nReviewer · Staffing is unresolved.\nDirector · Test a staffed pilot first.',
 'temperature-bench':'Low sampling · Use a weekly checklist.\nMedium sampling · Build a shared calendar.\nHigh sampling · Try a rotating planning board.',
 'adaptive-interview':'Interviewer · What would you like to learn?\nYou · Sketching.\nInterviewer · Which sketching skill should we start with?',
 'personal-context-laboratory':'Baseline · Plan a full afternoon.\nPersonal · Reserve a short session.\nContext · The fictional profile prefers short sessions.',
 'digital-conscience':'Decision · Delay a project launch.\nPrinciples · Communicate uncertainty.\nAssessment · Explain the delay and its trade-offs.',
 'writing-style-context':'Source · Fictional posts use short sentences.\nDraft · The library opens Sunday. Bring a book.',
 'know-thyself':'Interviewer · What work habits matter to you?\nYou · I prefer a written plan.\nReview · Add this preference to the selected profile?',
 'intellectual-conference':'Proposer · Test a reading room.\nCritic · Check staffing.\nReviewer · Start with a small pilot.',
 'useless-messenger':'Participant A · Any updates?\nParticipant B · No updates yet.\nParticipant C · I will relay that message.',
 'flip-flop-detector':'Position A · Conditional.\nPosition B · Oppose.\nComparison · The categorical positions differ.',
 'hello-intelligence':'Question · Why does the Moon change shape?\nAnswer · We see different portions of its sunlit half.',
 'chat-reconstructed':'You · Suggest a name for a café.\nAssistant · The Paper Lantern.\nYou · Make it shorter.\nAssistant · Lantern.',
 'multichat':'You · How should we design a reading room?\nEngineer · Start with flexible lighting.\nCritic · Check accessibility and noise.\nInventor · Add movable book islands.',
 'brain-gym':'Task · What is 7 × 8?\nHint · Think of 7 × 4, then double it.\nAnswer · 56',
 'brain-gym-v2':'Task · What is 7 × 8?\nHint · Double 28.\nCheck · 56 — correct',
 'brain-gym-v3':'Task · Solve 7 × 8.\nHint · Double 28.\nNext task · Try 6 × 9.',
 'copium-detector':'Logic · The conclusion needs more evidence.\nBias · The explanation favors the speaker.\nValues · The stated principle is relevant.\nVerdict · Plausible, with unresolved assumptions.',
 'document-analysis':'Document · A fictional library opens on Sundays.\nKey point · Weekend access is expanding.\nQuestion · How will staffing be covered?',
 'personal-assistant':'Selected profile · Prefers short planning sessions.\nPlan · Reserve two 25-minute blocks for priorities.',
 'draft-critique-rewrite':'Draft · Open a reading room.\nCritique · Specify access and staffing.\nRewrite · Pilot an accessible, staffed reading room.',
 'model-comparison':'Model A · Offer smaller portions and donation options.\nModel B · Track waste first, then adjust purchasing.',
 'genesis-machine':'Idea · A shared neighborhood tool shelf.\nReview · Check maintenance and access.\nSynthesis · Pilot with a simple lending log.'
};
export function readTemplate(id:string):Workflow {
  if(!Object.hasOwn(files,id)) throw new Error('Unknown template');
  return JSON.parse(readFileSync(resolve('examples/workflows/'+files[id]+'.json'),'utf8')) as Workflow;
}
export function templateCard(id:string,registry:RegistryPort):TemplateCard {
  const g=readTemplate(id),d=g.description;
  const category:TemplateCategory=core.includes(id)?'Core':laboratory.includes(id)?'Laboratory':playground.includes(id)?'Playground':'Applications';
  return {id,name:titles[id] ?? d?.title ?? g.name,category,description:descriptions[id] ?? d?.summary ?? 'Explore this editable circuit and its connected steps.',
    exampleResult:results[id] ?? (d?.outputs.join('\n') || 'Inspect the output viewer after an explicit run.'),
    resources:id==='document-analysis'?['Select a local text or Markdown document and configure a model binding.']:
      id==='personal-assistant'?['Select a local profile section and configure a model binding.']:
      id==='model-comparison'?['Configure model A and model B bindings independently.']:
      d?.resources ?? ['Configure the required model bindings before running.'],
    ...(id==='personal-assistant'?{selection:'profile' as const}:id==='document-analysis'?{selection:'file' as const}:{}),
    preview:projectPreview(g,registry)};
}
