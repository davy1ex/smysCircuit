import {setPresentation} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {Provider,Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function create(request:APIRequestContext,example:string,endpoint:string,alias:string) {
  const p=await (await request.post('/api/providers',{headers,data:{alias,endpoint,model:'fixture',stream:true}})).json() as Provider;
  const graph=await (await request.get('/api/examples/'+example)).json() as Workflow;
  const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
  const binding=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
  expect(binding.ok()).toBeTruthy();
  return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expect(page.getByRole('tab',{name:w.definition.name,selected:true,exact:true})).toBeVisible();
}
const editor=(page:Page)=>page.locator('.document-editor.visible');
const card=(page:Page,id:string)=>editor(page).locator('.react-flow__node[data-id='+JSON.stringify(id)+']');
async function focus(page:Page,id:string) {
  await card(page,id).locator('.node-header strong').dblclick();
  return page.getByRole('dialog',{name:/Node Focus/});
}
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0038) await page.screenshot({path:'docs/images/c0038-'+name+'.png'});
}
async function done(request:APIRequestContext,id:string,status='succeeded') {
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status).toBe(status);
}

test('write, run, read, refine and compare stored results without extra calls',async({page,request})=>{
  const f=await fixture('stream',['# First response\n\nOriginal evidence.','# Second response\n\nRefined evidence.'],250);
  try {
    const w=await create(request,'hello-intelligence',f.endpoint,'ux-hello');
    await page.setViewportSize({width:1440,height:900});
    await open(page,w);
    await page.waitForTimeout(500);
    await editor(page).getByRole('button',{name:'Fit View'}).click({timeout:5000});
    await page.waitForTimeout(500);
    const input=card(page,'input').getByRole('textbox').first();
    await input.click();
    await input.fill('Investigate the relationship between memory and reasoning.');
    await input.focus();
    await expect(input).toHaveValue(/Investigate the relationship/);
    await page.waitForTimeout(200);
    await shot(page,'canvas-input');
    const viewport=await editor(page).locator('.react-flow__viewport').getAttribute('style');
    let dialog=await focus(page,'input');
    await dialog.getByRole('textbox').first().fill('Investigate memory and reasoning.\n\nInclude competing hypotheses and concrete examples.');
    await shot(page,'fullscreen-text');
    await page.keyboard.press('Escape');
    expect(await editor(page).locator('.react-flow__viewport').getAttribute('style')).toBe(viewport);
    await expect(input).toHaveValue(/competing hypotheses/);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await done(request,w.id);
    dialog=await focus(page,'llm');
    await expect(dialog).toContainText('First response');
    const systemBox=await dialog.getByRole('textbox',{name:'LLM Inference System instructions'}).boundingBox();
    const samplingBox=await dialog.getByRole('heading',{name:'Sampling parameters'}).boundingBox();
    expect(systemBox && samplingBox && systemBox.y+systemBox.height<=samplingBox.y).toBeTruthy();
    await shot(page,'fullscreen-llm');
    await dialog.getByRole('textbox',{name:'LLM Inference System instructions'}).fill('Answer with counterexamples.');
    await dialog.getByRole('button',{name:'Close expanded view'}).click();
    await input.fill('Refine the request with a counterexample.');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[]).length).toBe(2);
    await done(request,w.id);
    dialog=await focus(page,'llm');
    await dialog.getByRole('button',{name:'Previous result'}).click();
    await expect(dialog).toContainText('First response');
    await dialog.getByRole('button',{name:'Next result'}).click();
    await expect(dialog).toContainText('Second response');
    await dialog.getByRole('button',{name:'Compare results'}).click();
    await expect(dialog).toContainText('First response');
    await expect(dialog).toContainText('Second response');
    await dialog.getByText('Recorded inputs',{exact:true}).first().click();
    await dialog.getByText('Recorded configuration',{exact:true}).first().click();
    await expect(dialog.locator('.comparison-column').first()).toContainText('Answer with counterexamples.');
    await dialog.getByText('Recorded configuration',{exact:true}).last().click();
    await expect(dialog.locator('.comparison-column').last()).toContainText('Answer concisely.');
    await shot(page,'comparison');
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});

test('human response draft survives focus changes and explicit submission',async({page,request})=>{
  const f=await fixture('stream',['# Exercise\n\nExplain the difference between correlation and causation.','# Feedback\n\nConsider confounding.']);
  try {
    const w=await create(request,'brain-gym',f.endpoint,'ux-brain');
    await open(page,w);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await done(request,w.id,'waiting_for_human');
    let dialog=await focus(page,'human');
    await expect(dialog).toContainText('correlation and causation');
    await dialog.getByRole('textbox',{name:'Your answer'}).fill('Correlation can arise from a common cause. A controlled experiment can help distinguish the alternatives.');
    await shot(page,'fullscreen-human-response');
    await page.keyboard.press('Escape');
    dialog=await focus(page,'human');
    await expect(dialog.getByRole('textbox',{name:'Your answer'})).toHaveValue(/common cause/);
    await dialog.getByRole('button',{name:'Submit answer'}).click();
    await done(request,w.id);
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});

test('controlled comparison and monitoring use recorded fixture results',async({page,request})=>{
  test.setTimeout(60000);
  const responses=['# Context-aware assessment\n\nThe preference for standing desks may shape the conclusion. Compare the proposal against evidence.',
    '# Independent assessment\n\nEvaluate the proposal using costs, accessibility and measurable outcomes.',
    ...Array.from({length:8},(_,i)=>'# Recorded proposal '+(i+3)+'\n\nA hypothesis with explicit evidence and limitations.')];
  const f=await fixture('stream',responses,350);
  try {
    const w=await create(request,'controlled-amnesia',f.endpoint,'ux-amnesia');
    await open(page,w);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await done(request,w.id);
    const dialog=await focus(page,'aware');
    await dialog.getByRole('button',{name:'Compare results'}).click();
    const runId=((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[])[0]!.id;
    await dialog.getByLabel('Left result').selectOption({value:JSON.stringify([runId,'blind'])});
    await dialog.getByLabel('Right result').selectOption({value:JSON.stringify([runId,'aware'])});
    await expect(dialog).toContainText('Independent assessment');
    await expect(dialog).toContainText('Context-aware assessment');
    await dialog.getByText('Recorded inputs',{exact:true}).first().click();
    await dialog.getByText('Recorded inputs',{exact:true}).last().click();
    await shot(page,'controlled-amnesia-comparison');
    await page.keyboard.press('Escape');
    const dept=await create(request,'intellectual-department',f.endpoint,'ux-department');
    await open(page,dept);
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page,'department-overview');
    for(let i=0;i<6;i++) await editor(page).getByRole('button',{name:'Zoom In'}).click();
    await page.waitForTimeout(400);
    const analyst=await card(page,'analyst').boundingBox();
    if(analyst) {
      const dx=Math.max(-500,Math.min(500,640-(analyst.x+analyst.width/2)));
      const dy=Math.max(-300,Math.min(300,400-(analyst.y+analyst.height/2)));
      await page.mouse.move(600,450);await page.mouse.down({button:'middle'});
      await page.mouse.move(600+dx,450+dy,{steps:10});await page.mouse.up({button:'middle'});
    }
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await shot(page,'department-working');
    const genesis=await create(request,'genesis-machine',f.endpoint,'ux-genesis');
    await open(page,genesis);
    await setPresentation(page,'monitor');
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor(page).locator('.monitor-stream').first()).toBeVisible();
    await shot(page,'genesis-streaming');
    await done(request,genesis.id);
    await shot(page,'genesis-completed');
  } finally {await f.close();}
});
