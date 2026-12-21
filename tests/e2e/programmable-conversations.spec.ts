import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {useTemplate} from './helpers/library.ts';
import {openWorkflowGuide as openOperator} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext,Locator} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {clickWire} from './helpers.ts';

const origin='http://127.0.0.1:4399';
const folder='docs/images/c0051';
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0051) {
    mkdirSync(folder,{recursive:true});
    await page.screenshot({path:folder+'/'+name+'.png'});
  }
}
async function openTemplate(page:Page,label:string,providerId:string) {
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await useTemplate(page,label);
  const editor=page.locator('.document-editor.visible');
  await expectActiveWorkflow(page,label);
  await openOperator(page);
  await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(providerId);
  await expect(editor.getByRole('button',{name:'Conversation',exact:true})).toBeVisible();
  return editor;
}
async function conversation(editor:Locator,page:Page) {
  await editor.getByRole('button',{name:'Conversation',exact:true}).click();
  const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
  await expect(view).toBeVisible();return view;
}
async function latest(request:APIRequestContext) {
  const response=await request.get('/api/workflows');
  const workflows=await response.json() as WorkflowRecord[];
  const current=workflows.at(-1)!;
  const runs=await (await request.get('/api/workflows/'+current.id+'/runs')).json() as Run[];
  return {workflow:current,run:runs[0]};
}
async function waitFor(request:APIRequestContext,id:string,status:string,iteration?:number) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=await (await request.get('/api/runs/'+id)).json() as Run;
    return run.status===status && (!iteration || run.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration));
  },{timeout:30000}).toBe(true);
  return run!;
}
async function start(view:Locator,request:APIRequestContext) {
  await view.getByRole('button',{name:'Run workflow'}).click();
  await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
  await expect.poll(async()=>{try{return (await latest(request)).run?.status;}catch{return undefined;}},{timeout:15000}).toBe('waiting_for_human');
  if(await view.getByRole('heading',{name:'Chat Reconstructed'}).count())
    await expect(view.getByText('Session actions')).toBeVisible();
  const {run}=await latest(request);
  return run!;
}
async function send(view:Locator,text:string,recipients:string[]) {
  const human=view.getByRole('region',{name:'Human interaction'});
  await human.getByRole('textbox',{name:'Message'}).fill(text);
  for(const checkbox of await human.getByRole('checkbox').all()) {
    const name=await checkbox.evaluate(el=>el.parentElement?.textContent?.trim() ?? '');
    await checkbox.setChecked(recipients.includes(name));
  }
  await human.getByRole('button',{name:'Send',exact:true}).click();
}

test('programmable conversation templates, real fixture streams and inspection',async({page:initialPage,request,browser})=>{
  test.setTimeout(300000);
  let page=initialPage;
  const reviewContexts:Awaited<ReturnType<typeof browser.newContext>>[]=[];
  async function freshWorkspace() {
    await page.close();
    const context=await browser.newContext({baseURL:origin,viewport:{width:1280,height:800}});
    reviewContexts.push(context);page=await context.newPage();await page.goto('/');
  }
  const responses=Array.from({length:40},(_,i)=>
    'Fixture response '+(i+1)+'.\n\n'+[
      'A working project benefits from a measured migration. Identify the constraints and test the smallest change first.',
      'Check the assumptions behind the proposal. Compare maintenance costs and establish a rollback path.',
      'Explore a small prototype and an incremental alternative. Measure both before choosing a direction.'
    ][i%3]);
  const f=await fixture('stream',responses,800);
  try {
    const response=await request.post('/api/providers',{headers:{origin},data:{alias:'conversation-fixture',endpoint:f.endpoint,model:'fixture-model',stream:true}});
    expect(response.ok()).toBeTruthy();
    const provider=await response.json() as Provider;
    await page.setViewportSize({width:1280,height:800});await page.goto('/');
    let editor=await openTemplate(page,'Chat Reconstructed — Conventional AI Messenger',provider.id);
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await shot(page,'01-chat-graph');
    let view=await conversation(editor,page);
    let run=await start(view,request);
    await send(view,'CHAT_TOPIC_SENTINEL',['Assistant']);
    await waitFor(request,run.id,'waiting_for_human',2);
    await send(view,'CHAT_FOLLOWUP_SENTINEL',['Assistant']);
    await waitFor(request,run.id,'waiting_for_human',3);
    await expect(view.getByRole('textbox',{name:'Message'})).toHaveValue('');
    await expect(view.getByText('CHAT_FOLLOWUP_SENTINEL')).toBeVisible();
    expect(JSON.stringify(f.requests[1]!.body)).toContain('CHAT_TOPIC_SENTINEL');
    await shot(page,'02-messenger');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await editor.locator('.react-flow__node[data-id="model-assistant"] .node-header').dblclick();
    let inspection=page.getByRole('dialog',{name:/Assistant · Node Focus/});
    await inspection.getByText('Actual provider request').click();
    await expect(inspection).toContainText('CHAT_TOPIC_SENTINEL');
    await inspection.locator('details').filter({hasText:'Actual provider request'}).locator('pre').scrollIntoViewIfNeeded();
    await shot(page,'10-message-history-inspection');
    const callsBeforeSwitch=f.requests.length;
    await inspection.getByRole('button',{name:'Close expanded view'}).click();
    view=await conversation(editor,page);
    await expect(view.getByRole('status')).toContainText('Waiting for human input');
    expect((await latest(request)).run?.id).toBe(run.id);
    expect(f.requests).toHaveLength(callsBeforeSwitch);
    await view.getByText('Session actions').click();
    await view.getByRole('button',{name:'End session'}).click();
    await waitFor(request,run.id,'succeeded');
    await view.getByRole('button',{name:'Back to graph'}).click();

    // Disconnect the explicit memory port for a new immutable run.
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    const memoryWire=editor.locator('.react-flow__edge[data-id="wire-7"] .wire-core');
    await clickWire(page,memoryWire,'wire-7');
    await expect(editor.locator('.react-flow__edge.selected')).toHaveAttribute('data-id','wire-7');
    await page.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Disable wire'}).click();
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    view=await conversation(editor,page);run=await start(view,request);
    await send(view,'DISCONNECTED_FIRST',['Assistant']);await waitFor(request,run.id,'waiting_for_human',2);
    await send(view,'DISCONNECTED_SECOND',['Assistant']);await waitFor(request,run.id,'waiting_for_human',3);
    const disconnected=f.requests.at(-1)!.body;
    expect(JSON.stringify(disconnected)).not.toContain('DISCONNECTED_FIRST');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await editor.locator('.react-flow__node[data-id="model-assistant"] .node-header').dblclick();
    inspection=page.getByRole('dialog',{name:/Assistant · Node Focus/});
    await inspection.getByText('Actual provider request').click();
    await expect(inspection).toContainText('DISCONNECTED_SECOND');
    await expect(inspection.locator('details').filter({hasText:'Actual provider request'})).not.toContainText('DISCONNECTED_FIRST');
    await inspection.locator('details').filter({hasText:'Actual provider request'}).locator('pre').scrollIntoViewIfNeeded();
    await shot(page,'11-memory-disconnected');
    await inspection.getByRole('button',{name:'Close expanded view'}).click();
    view=await conversation(editor,page);
    await view.getByText('Session actions').click();
    await view.getByRole('button',{name:'End session'}).click();await waitFor(request,run.id,'succeeded');
    await view.getByRole('button',{name:'Back to graph'}).click();

    await freshWorkspace();
    editor=await openTemplate(page,'MultiChat — Independent Perspectives',provider.id);
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await shot(page,'03-multichat-graph');
    await page.setViewportSize({width:1920,height:1080});
    view=await conversation(editor,page);run=await start(view,request);
    await send(view,'ALL_PERSPECTIVES_SENTINEL',['Engineer','Critic','Inventor']);
    await waitFor(request,run.id,'waiting_for_human',2);
    await expect(view.locator('.conversation-panel')).toHaveCount(3);
    await expect(view.getByRole('textbox',{name:'Message'})).toHaveValue('');
    await expect(view.getByText('Fixture response 7.',{exact:false})).toBeVisible();
    await shot(page,'04-multichat-comparison');
    const before=f.requests.length;
    await send(view,'CRITIC_ONLY_SENTINEL',['Critic']);
    await waitFor(request,run.id,'waiting_for_human',3);
    expect(f.requests).toHaveLength(before+1);
    expect(JSON.stringify(f.requests.at(-1)!.body)).toContain('CRITIC_ONLY_SENTINEL');
    await expect(view.getByRole('textbox',{name:'Message'})).toHaveValue('');
    await expect(view.getByRole('region',{name:'Round 2'}).locator('[data-participant="engineer"]')).toContainText('Not addressed');
    await shot(page,'05-selected-recipient');
    await view.getByRole('button',{name:'Back to graph'}).click();

    // Inspect an actual recorded request from a model component.
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await editor.locator('.react-flow__node[data-id="model-critic"] .node-header').dblclick();
    const modelFocus=page.getByRole('dialog',{name:/Critic · Node Focus/});
    await modelFocus.getByText('Actual provider request').click();
    await expect(modelFocus).toContainText('CRITIC_ONLY_SENTINEL');
    await modelFocus.locator('details').filter({hasText:'Actual provider request'}).locator('pre').scrollIntoViewIfNeeded();
    await shot(page,'12-provider-request-isolation');
    await modelFocus.getByRole('button',{name:'Close expanded view'}).click();
    view=await conversation(editor,page);
    await view.getByText('Session actions').click();
    await view.getByRole('button',{name:'End session'}).click();await waitFor(request,run.id,'succeeded');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await page.setViewportSize({width:1280,height:800});
    await freshWorkspace();
    editor=await openTemplate(page,'Intellectual Conference — Programmable Group Discussion',provider.id);
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await shot(page,'06-conference-graph');
    view=await conversation(editor,page);run=await start(view,request);
    const conferenceStart=f.requests.length;
    await view.getByRole('textbox',{name:'Your answer'}).fill('SHARED_TOPIC_SENTINEL');
    await view.getByRole('button',{name:'Submit answer'}).click();
    await waitFor(request,run.id,'succeeded');
    expect(f.requests).toHaveLength(conferenceStart+9);
    expect(JSON.stringify(f.requests[conferenceStart+1]!.body)).toContain('Fixture response '+(conferenceStart+1)+'.');
    expect(JSON.stringify(f.requests[conferenceStart+2]!.body)).toContain('Fixture response '+(conferenceStart+2)+'.');
    await expect(view.getByText('SHARED_TOPIC_SENTINEL')).toBeVisible();
    await shot(page,'07-shared-attribution');
    await view.getByRole('button',{name:'Back to graph'}).click();

    await freshWorkspace();
    editor=await openTemplate(page,'The Useless Messenger — AI Talking to AI',provider.id);
    view=await conversation(editor,page);run=await start(view,request);
    const autonomousStart=f.requests.length;
    await view.getByRole('textbox',{name:'Your answer'}).fill('AUTONOMOUS_TOPIC_SENTINEL');
    await view.getByRole('button',{name:'Submit answer'}).click();
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await shot(page,'08-autonomous-in-progress');
    const done=await waitFor(request,run.id,'succeeded');
    expect(f.requests).toHaveLength(autonomousStart+9);
    expect(done.calls).toBe(9);expect(done.loops?.['conversation-loop']?.reason).toBe('condition');
    await expect(view.getByRole('status')).toContainText('Session ended');
    await expect(view.getByText('Configured stop condition met.')).toBeVisible();
    await view.getByText('Configured stop condition met.').scrollIntoViewIfNeeded();
    await shot(page,'09-automatic-completion');
    await view.getByRole('button',{name:'Back to graph'}).click();
    if(process.env.CAPTURE_C0051) writeFileSync(folder+'/fixture-requests.json',JSON.stringify({
      source:'Actual local deterministic streaming fixture requests. No live model was called.',
      ranges:{chat:[0,2],disconnected:[2,4],multi:[4,conferenceStart],
        conference:[conferenceStart,autonomousStart],autonomous:[autonomousStart,f.requests.length]},
      requests:f.requests.map(q=>q.body),disconnected
    },null,2)+'\n');
  } finally {for(const context of reviewContexts) await context.close();await f.close();}
});
