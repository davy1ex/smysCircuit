import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {useTemplate} from './helpers/library.ts';
import {openWorkflowGuide as openOperator} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Page,Locator,APIRequestContext} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399', folder='docs/images/c00511';
async function capture(page:Page,name:string) {
  if(process.env.CAPTURE_C00511) {
    mkdirSync(folder,{recursive:true});
    await page.screenshot({path:folder+'/'+name+'.png'});
  }
}
async function open(page:Page,label:string,provider:string) {
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await useTemplate(page,label);
  const editor=page.locator('.document-editor.visible');
  await expectActiveWorkflow(page,label);
  await openOperator(page);
  await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(provider);
  await editor.getByRole('button',{name:'Conversation',exact:true}).click();
  const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
  await expect(view).toBeVisible();
  return view;
}
async function latest(request:APIRequestContext) {
  const workflows=await (await request.get('/api/workflows')).json() as WorkflowRecord[];
  const runs=await (await request.get('/api/workflows/'+workflows.at(-1)!.id+'/runs')).json() as Run[];
  return runs[0]!;
}
async function waitRun(request:APIRequestContext,id:string,status:string,iteration?:number) {
  await expect.poll(async()=>{
    const r=await (await request.get('/api/runs/'+id)).json() as Run;
    return r.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration));
  },{timeout:45000}).toBe(true);
}
async function ready(view:Locator) {
  await expect(view.getByText('Session actions')).toBeVisible();
}
async function start(view:Locator,request:APIRequestContext) {
  await view.getByRole('button',{name:'Run workflow'}).click();
  await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
  await expect.poll(async()=>{try{return (await latest(request)).status;}catch{return undefined;}},{timeout:15000}).toBe('waiting_for_human');
  if(await view.getByRole('heading',{name:'Chat Reconstructed'}).count()) await ready(view);
  return (await latest(request)).id;
}
async function send(view:Locator,text:string) {
  const human=view.getByRole('region',{name:'Human interaction'});
  await human.getByRole('textbox',{name:'Message'}).fill(text);
  await human.getByRole('button',{name:'Send'}).click();
}
const responses=[
  'Start with the smallest reversible change. Measure the result against the original goal.',
  '## Trade-offs\n\n| Option | Cost |\n| --- | --- |\n| Pilot | Low |\n| Rewrite | High |\n\nA pilot reduces uncertainty. The estimate is $C = t \\times r$.',
  'What evidence would change our minds? A new architecture adds migration and coordination costs.',
  'Explore a bridge layer that lets the old and new designs coexist.',
  'A metric can become a goal of its own. Measure useful outcomes and review the measurement cost.',
  "## A reversible experiment\n\nPilot a shared checklist for one recurring handoff.\n\n- **Measure:** record rework and time spent waiting.\n- **Review:** compare quality and workload after two weeks.\n\nExpand if the team sees a useful improvement. Keep the old process available for rollback.",
  "## Pilot checklist\n\nStart with one team and a recurring handoff. Agree on the outcome before changing the process. Keep a record of the current time, error rate and rework.\n\n### 1. Establish the baseline\n\nObserve a representative week. Ask the people doing the work which delays are avoidable and which protect quality.\n\n### 2. Try one change\n\nUse a shared checklist for the handoff. Keep the existing route available so the team can roll back quickly.\n\n| Measure | Before | Pilot |\n| --- | --- | --- |\n| Handoff time | 30 min | 24 min |\n| Rework | 4 cases | 3 cases |\n\n### 3. Review the result\n\nCompare the same kind of work over equal periods. Relative improvement can be calculated as $\\Delta = (b-a)/a$.\n\n```ts\nconst before = 30;\nconst after = 24;\nconst reduction = (before - after) / before;\n```\n\nAsk whether the change moved work to another team. If quality declined, review the cause before expanding the pilot.\n\n### 4. Decide\n\nKeep the change if the evidence supports it. Otherwise restore the earlier process and test a different bottleneck."
];
test('conversation polish preserves rounds, drafts, routing and execution',async({page,request})=>{
  test.setTimeout(180000);
  const order=[0,1,1,2,5,4,6];
  const f=await fixture('stream',Array.from({length:40},(_,i)=>responses[order[i] ?? i%responses.length]!),1100);
  try {
    const p=await (await request.post('/api/providers',{headers:{origin},data:{
      alias:'polish-fixture',endpoint:f.endpoint,model:'fixture-model',stream:true}})).json() as Provider;
    await page.setViewportSize({width:1440,height:900});await page.goto('/');
    let view=await open(page,'Chat Reconstructed — Conventional AI Messenger',p.id);
    let id=await start(view,request);
    const human=()=>view.getByRole('region',{name:'Human interaction'});
    const input=()=>human().getByRole('textbox',{name:'Message'});
    await expect(human().getByRole('checkbox')).toHaveCount(0);
    await input().fill('How can we improve a process without working longer?');
    await input().press('Shift+Enter');await input().press('x');await input().press('Backspace');
    await expect(input()).toHaveValue(/\n$/);
    await input().press('Enter');
    await expect(view.getByText('Streaming · uncommitted')).toBeVisible();
    await capture(page,'02-chat-streaming');
    await waitRun(request,id,'waiting_for_human',2);await ready(view);
    await input().fill('How should we measure the pilot?');await input().press('Enter');
    await waitRun(request,id,'waiting_for_human',3);await ready(view);
    await capture(page,'01-chat-turns');
    await input().fill('Unsent draft');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
    view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await expect(input()).toHaveValue('Unsent draft');
    await view.getByText('Session actions').click();await view.getByRole('button',{name:'End session'}).click();
    await waitRun(request,id,'succeeded');
    await view.getByRole('button',{name:'Back to graph'}).click();

    await page.setViewportSize({width:1920,height:1080});
    view=await open(page,'MultiChat — Independent Perspectives',p.id);id=await start(view,request);
    await send(view,'How can we improve productivity without longer hours?');
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await capture(page,'06-multichat-generating');
    await waitRun(request,id,'waiting_for_human',2);await ready(view);
    await expect(view.locator('.conversation-panel')).toHaveCount(3);
    await expect(view.locator('.conversation-panel').getByText('Completed',{exact:true})).toHaveCount(3);
    await capture(page,'03-multichat-round');
    await page.setViewportSize({width:1280,height:800});
    await view.locator('.conversation-scroll').evaluate(el=>{el.scrollTop=0;});
    await capture(page,'12-multichat-laptop');
    const before=f.requests.length;
    await human().getByRole('checkbox',{name:'Engineer'}).uncheck();
    await human().getByRole('checkbox',{name:'Inventor'}).uncheck();
    await input().fill('Why measure productivity at all?');
    await input().dispatchEvent('keydown',{key:'Enter',isComposing:true});
    expect(f.requests).toHaveLength(before);
    await input().press('Enter');
    await waitRun(request,id,'waiting_for_human',3);await ready(view);
    expect(f.requests).toHaveLength(before+1);
    const second=view.getByRole('region',{name:'Round 2'});
    await expect(second.locator('[data-participant="engineer"]')).toContainText('Not addressed');
    await expect(second.locator('[data-participant="inventor"]')).toContainText('Not addressed');
    await expect(second.locator('[data-participant="critic"]')).toContainText('A metric can become');
    await expect(human().getByRole('checkbox',{name:'Engineer'})).not.toBeChecked();
    await expect(human().getByRole('checkbox',{name:'Critic'})).toBeChecked();
    await page.setViewportSize({width:1920,height:1080});
    await view.locator('.conversation-scroll').evaluate(el=>{el.scrollTop=0;});
    await capture(page,'04-critic-followup');
    await second.locator('[data-participant="critic"]').getByText('•••').click();
    await second.locator('[data-participant="critic"]').getByRole('button',{name:'Expand response'}).click();
    await expect(page.getByRole('dialog',{name:'Critic · Response'})).toBeVisible();
    await page.getByRole('dialog',{name:'Critic · Response'}).getByRole('button',{name:'Close view'}).click();
    await second.locator('[data-participant="critic"]').getByText('•••').click();
    await second.getByRole('button',{name:'Locate on canvas'}).click();
    await expect(view).toHaveCount(0);
    await capture(page,'10-graph-navigation');
    await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
    view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await human().getByRole('checkbox',{name:'Critic'}).uncheck();
    await human().getByRole('checkbox',{name:'Inventor'}).check();
    await input().fill('Describe the pilot in more detail.');await input().press('Enter');
    await waitRun(request,id,'waiting_for_human',4);await ready(view);
    const inventor=view.getByRole('region',{name:'Round 3'}).locator('[data-participant="inventor"]');
    await expect(inventor).toContainText('Pilot checklist');
    await inventor.getByText('•••').click();
    await inventor.getByRole('button',{name:'Expand response'}).click();
    await capture(page,'05-multichat-long-markdown');
    await page.getByRole('dialog',{name:'Inventor · Response'}).getByRole('button',{name:'Close view'}).click();
    await view.getByText('Session actions').click();await view.getByRole('button',{name:'End session'}).click();
    await waitRun(request,id,'succeeded');await view.getByRole('button',{name:'Back to graph'}).click();

    await page.setViewportSize({width:1440,height:900});
    view=await open(page,'Intellectual Conference — Programmable Group Discussion',p.id);id=await start(view,request);
    await view.getByRole('textbox',{name:'Your answer'}).fill('Should we replace a working system with a new architecture?');
    await view.getByRole('button',{name:'Submit answer'}).click();
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await expect(view.locator('.from-model')).toHaveCount(3,{timeout:15000});
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await capture(page,'07-conference');
    await waitRun(request,id,'succeeded');
    await view.getByRole('button',{name:'Back to graph'}).click();
    view=await open(page,'The Useless Messenger — AI Talking to AI',p.id);id=await start(view,request);
    await view.getByRole('textbox',{name:'Your answer'}).fill('Can an office meeting improve itself?');
    await view.getByRole('button',{name:'Submit answer'}).click();
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await expect(view.locator('.from-model')).toHaveCount(3,{timeout:15000});
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await capture(page,'08-autonomous-running');
    await waitRun(request,id,'succeeded');
    await expect(view.getByText('Configured stop condition met.')).toBeVisible();
    await expect(view.getByRole('region',{name:'Human interaction'})).toHaveCount(0);
    await capture(page,'09-autonomous-completed');
    if(process.env.CAPTURE_C00511) writeFileSync(folder+'/fixture-requests.json',JSON.stringify({
      source:'Actual requests to a deterministic loopback fixture. No live inference.',requests:f.requests.map(r=>r.body)
    },null,2)+'\n');
  } finally {await f.close();}
});
