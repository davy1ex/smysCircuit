import {openActions,openRecordedEvidence} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const res=await request.post('/api'+path,{headers:{origin},data});
  expect(res.ok(),await res.text()).toBeTruthy();return res.json();
}
async function example(request:APIRequestContext,key:string,providerId:string,legacy=false) {
  const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
  if(legacy) for(const n of graph.nodes) delete n.operator;
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const r=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId}});
  expect(r.ok()).toBeTruthy();return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expect(visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toHaveAttribute('aria-selected','true');
}
const visible=(page:Page)=>page.locator('.document-editor.visible');
const dock=(page:Page)=>visible(page).getByRole('complementary',{name:'Operator dock'});
const toggle=(page:Page)=>visible(page).getByRole('button',{name:'Toggle operator dock'});
async function status(request:APIRequestContext,id:string,status:string) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.status;
  }).toBe(status);
  return run!;
}
async function select(page:Page,id:string) {
  await visible(page).locator('.react-flow__node[data-id='+JSON.stringify(id)+']').click({position:{x:12,y:12}});
}
async function screenshot(page:Page,name:string) {
  if(process.env.CAPTURE_C00351) await page.screenshot({path:'docs/images/c00351-'+name+'.png'});
}
test('Brain Gym legacy workflow runs beside the canvas through human response and evaluation',async({page,request})=>{
  await page.setViewportSize({width:1600,height:1000});
  const exercise='# Exercise\n\nSolve 3x + 5 = 20. Explain your reasoning.';
  const feedback='# Feedback\n\nCorrect. Subtract 5, then divide by 3.\n\n| Result | Value |\n| --- | --- |\n| x | $5$ |';
  const f=await fixture('stream',[exercise,feedback],2000);
  try {
    const p=await post(request,'/providers',{alias:'brain-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const brain=await example(request,'brain-gym',p.id,true);
    const other=await example(request,'hello-intelligence',p.id);
    await page.goto('/');await open(page,brain);await open(page,other);
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    const canvas=visible(page).locator('.react-flow');
    const viewport=visible(page).locator('.react-flow__viewport');
    await expect(canvas).toBeVisible();
    const transform=await viewport.getAttribute('style');
    await toggle(page).click();
    const op=dock(page);
    await expect(canvas).toBeVisible();
    expect(await viewport.getAttribute('style')).toBe(transform);
    await visible(page).getByRole('button',{name:'Fit View'}).click();
    await expect(op.getByRole('textbox',{name:'Learning Topic'})).toBeVisible();
    await expect(op.getByText('System instructions')).toHaveCount(0);
    await op.getByRole('textbox',{name:'Learning Topic'}).fill('Linear equations');
    expect(f.requests).toHaveLength(0);
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await op.getByRole('tab',{name:'Results'}).click();
    await op.getByLabel('Follow Run').check();
    await expect(op.getByText('Streaming · uncommitted').first()).toBeVisible();
    await expect(op.getByRole('heading',{name:'Exercise Generator'}).first()).toBeVisible();
    await screenshot(page,'generation');
    const waiting=await status(request,brain.id,'waiting_for_human');
    await expect(op.getByRole('heading',{name:'Action required'})).toBeVisible();
    await expect(op.getByRole('region',{name:'Human interaction'}).getByText('Solve 3x + 5 = 20. Explain your reasoning.',{exact:true})).toBeVisible();
    await op.getByRole('textbox',{name:'Your answer'}).fill('Subtract 5 and divide by 3. x = 5.');
    await screenshot(page,'human');
    await select(page,'topic');
    await expect(op.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    await expect(op.getByRole('heading',{name:'Action required'})).toBeVisible();
    await expect(op.getByRole('button',{name:'Go to waiting node'})).toBeVisible();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(other.id)+']').click();
    await expect(toggle(page)).toHaveAttribute('aria-pressed','false');
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await op.getByRole('tab',{name:'Results'}).click();
    await canvas.locator('.react-flow__pane').click({position:{x:10,y:10}});
    await op.getByRole('button',{name:'Submit answer'}).click();
    await expect.poll(()=>f.requests.length).toBe(2);
    await expect(op.getByText('Streaming · uncommitted').first()).toBeVisible();
    await screenshot(page,'evaluation');
    const done=await status(request,brain.id,'succeeded');
    await expect(op.getByText('Committed artifact').first()).toBeVisible();
    await expect(op.getByText('Correct. Subtract 5, then divide by 3.')).toBeVisible();
    await screenshot(page,'completion');
    expect(done.attempts.find(a=>a.nodeId==='evaluate')?.inputs.input?.[0]?.value).toBe('Subtract 5 and divide by 3. x = 5.');
    const interaction=waiting.attempts.find(a=>a.interaction)?.interaction;
    if(!interaction) throw new Error('Missing interaction');
    const duplicate=await request.post('/api/workflows/'+brain.id+'/runs/'+waiting.id+'/interactions/'+interaction.id,{headers:{origin},data:{action:'submit',value:'again'}});
    expect(duplicate.ok()).toBeFalsy();
    await select(page,'evaluate');
    await openActions(visible(page));
    await visible(page).getByRole('button',{name:'Inspect',exact:true}).click();
    const evidence=await openRecordedEvidence(page);
    await expect(evidence).toContainText('Subtract 5 and divide by 3. x = 5.');
    await expect(evidence).toContainText('"messages"');
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    await expect(canvas).toBeVisible();
    expect(f.requests).toHaveLength(2);
    const saved=await (await request.get('/api/workflows/'+brain.id)).json() as WorkflowRecord;
    expect(saved.definition.nodes.every(n=>n.operator===undefined)).toBeTruthy();
  } finally {await f.close();}
});
test('dock dimensions, visibility, selection and explicit exposure persist independently',async({page,request})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const second=await post(request,'/workflows',{graph:{...graph,name:'Second circuit'}}) as WorkflowRecord;
  await page.goto('/');await open(page,w);await open(page,second);
  await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']').click();
  await toggle(page).click();
  const separator=visible(page).getByRole('separator',{name:'Resize operator dock'});
  const before=await separator.getAttribute('aria-valuenow');
  await separator.focus();await page.keyboard.press('ArrowLeft');
  await expect(separator).not.toHaveAttribute('aria-valuenow',before!);
  const box=await separator.boundingBox();
  if(!box) throw new Error('Missing resize handle');
  await page.mouse.move(box.x+box.width/2,box.y+40);
  await page.mouse.down();await page.mouse.move(box.x-50,box.y+40,{steps:5});await page.mouse.up();
  const width=await separator.getAttribute('aria-valuenow');
  await select(page,'llm');
  await dock(page).locator('summary').filter({hasText:'System instructions'}).first().click();
  await expect(dock(page).getByRole('textbox',{name:'System instructions'})).toBeVisible();
  await dock(page).getByRole('tab',{name:'Operate'}).click();
  await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(second.id)+']').click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed','false');
  await toggle(page).click();
  await dock(page).getByRole('button',{name:'Close operator dock'}).click();
  await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']').click();
  await expect(separator).toHaveAttribute('aria-valuenow',width!);
  await page.reload();
  await expect(dock(page)).toBeVisible();
  await expect(separator).toHaveAttribute('aria-valuenow',width!);
  await dock(page).getByRole('button',{name:'Maximize'}).click();
  const canvasBox=await visible(page).locator('.react-flow').boundingBox();
  const panelBox=await visible(page).locator('.operator-panel').boundingBox();
  expect(canvasBox!.width).toBeGreaterThan(100);
  expect(canvasBox!.x+canvasBox!.width).toBeLessThanOrEqual(panelBox!.x+1);
  await visible(page).getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(500);
  const nodeBox=await visible(page).locator('.react-flow__node-circuit').first().boundingBox();
  expect(nodeBox!.x).toBeGreaterThanOrEqual(canvasBox!.x);
  expect(nodeBox!.x+nodeBox!.width).toBeLessThanOrEqual(canvasBox!.x+canvasBox!.width+1);
  await dock(page).getByRole('button',{name:'Restore'}).click();
  await dock(page).getByRole('button',{name:'Close operator dock'}).click();
  await expect(visible(page).locator('.react-flow')).toBeVisible();
  await visible(page).getByRole('button',{name:'Inspect Task',exact:true}).click();
  await visible(page).locator('.context-inspector').getByText('Operator controls',{exact:true}).click();
  await visible(page).getByRole('textbox',{name:'text display label'}).fill('Operator question');
  await expect(visible(page).getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await dock(page).getByRole('tab',{name:'Operate'}).click();
  await expect(dock(page).getByRole('textbox',{name:'Operator question'})).toBeVisible();
});
test('human approval and edited approval remain available in the dock',async({page,request})=>{
  const proposal='# Proposed task\n\nDiscuss the application idea.';
  const f=await fixture('json',[proposal,'Discussion complete.',proposal,'Original accepted.',proposal]);
  try {
    const p=await post(request,'/providers',{alias:'review-fixture',endpoint:f.endpoint,model:'fixture',stream:false}) as {id:string};
    const w=await example(request,'human-interlock',p.id);
    await page.goto('/');await open(page,w);await toggle(page).click();
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await status(request,w.id,'waiting_for_human');
    const op=dock(page);
    await expect(op.getByRole('region',{name:'Human interaction'}).getByText('Discuss the application idea.',{exact:true})).toBeVisible();
    await op.getByRole('textbox',{name:'Edited task'}).fill('Discuss design options.');
    await select(page,'executor');
    await expect(op.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    await op.getByRole('button',{name:'Go to waiting node'}).click();
    await expect(op.getByRole('textbox',{name:'Edited task'})).toHaveValue('Discuss design options.');
    await op.getByRole('button',{name:'Approve edited'}).click();
    const edited=await status(request,w.id,'succeeded');
    expect(edited.attempts.find(a=>a.nodeId==='executor')?.inputs.input?.[0]?.value).toBe('Discuss design options.');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await status(request,w.id,'waiting_for_human');
    await op.getByRole('button',{name:'Approve original'}).click();
    await status(request,w.id,'succeeded');
    expect(f.requests).toHaveLength(4);
  } finally {await f.close();}
});
test('failure shows the failed node and uncommitted output without retry',async({page,request})=>{
  const f=await fixture('truncated');
  try {
    const p=await post(request,'/providers',{alias:'failure-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const w=await example(request,'hello-intelligence',p.id);
    await page.goto('/');await open(page,w);await toggle(page).click();
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    const failed=await status(request,w.id,'failed');
    const alert=dock(page).getByRole('alert');
    await expect(alert.getByText('Incomplete provider stream')).toBeVisible();
    await expect(alert.getByText('Failed · uncommitted')).toBeVisible();
    await expect(alert.getByText('Downstream nodes were skipped.')).toBeVisible();
    expect(failed.attempts.find(a=>a.nodeId==='llm')?.outputs).toBeUndefined();
    await alert.getByRole('button',{name:'Provider evidence'}).click();
    const evidence=page.getByRole('dialog',{name:/Node Focus/});
    await evidence.getByText('Provider request and execution evidence').click();
    await expect(evidence).toContainText('STREAM');
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
test('legacy defaults exclude private context and explicit empty exposure stays empty',async({page,request})=>{
  const graph=await (await request.get('/api/examples/context-laboratory')).json() as Workflow;
  for(const n of graph.nodes) {
    delete n.operator;
    if(n.type==='core.context' && Array.isArray(n.config.documents))
      n.config.documents=[{sourceId:'private',label:'Private notes',text:'PRIVATE_SENTINEL',sensitivity:'private'}];
  }
  const legacy=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const emptyGraph=structuredClone(graph);
  emptyGraph.name='No exposed controls';
  for(const n of emptyGraph.nodes) n.operator=[];
  const empty=await post(request,'/workflows',{graph:emptyGraph}) as WorkflowRecord;
  await page.goto('/');await open(page,legacy);await toggle(page).click();
  await expect(dock(page)).not.toContainText('PRIVATE_SENTINEL');
  expect(await dock(page).locator('textarea').evaluateAll(nodes=>nodes.map(n=>(n as HTMLTextAreaElement).value))).not.toContain('PRIVATE_SENTINEL');
  await open(page,empty);await toggle(page).click();
  await expect(dock(page).getByRole('textbox')).toHaveCount(0);
  expect(await (await request.get('/api/workflows/'+legacy.id+'/runs')).json()).toEqual([]);
});
test('prepared demonstrations remain accessible without inference',async({page,request})=>{
  const keys=['hello-intelligence','chatgpt-disassembled','controlled-amnesia','internet-argument-machine',
    'broken-telephone','human-interlock','brain-gym','context-laboratory'];
  const workflows:WorkflowRecord[]=[];
  for(const key of keys) {
    const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
    workflows.push(await post(request,'/workflows',{graph}) as WorkflowRecord);
  }
  await page.goto('/');
  for(const w of workflows) {
    await open(page,w);await toggle(page).click();
    await expect(dock(page)).toBeVisible();
    await expect(visible(page).locator('.react-flow')).toBeVisible();
    expect(await (await request.get('/api/workflows/'+w.id+'/runs')).json()).toEqual([]);
  }
});
test('streaming stays run-scoped through edits and history',async({page,request})=>{
  const f=await fixture('stream',['# First\n\nStreaming result.','# Second\n\nUpdated result.'],1800);
  try {
    const p=await post(request,'/providers',{alias:'history-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const w=await example(request,'hello-intelligence',p.id,true);
    await page.goto('/');await open(page,w);await toggle(page).click();
    const op=dock(page);
    await op.getByRole('textbox',{name:'Task'}).fill('First question');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await op.getByRole('tab',{name:'Results'}).click();
    await op.getByLabel('Follow Run').check();
    await expect(op.getByText('Streaming · uncommitted').first()).toBeVisible();
    await op.getByRole('button',{name:/Expand LLM Inference/}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await op.getByRole('tab',{name:'Operate'}).click();
    await op.getByRole('textbox',{name:'Task'}).fill('Second question');
    const first=await status(request,w.id,'succeeded');
    expect(first.attempts.find(a=>a.nodeId==='llm')?.inputs.input?.[0]?.value).toBe('First question');
    await op.getByRole('tab',{name:'Results'}).click();
    await expect(op.getByText('Stale · committed').first()).toBeVisible();
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await op.getByRole('tab',{name:'Results'}).click();
    await expect.poll(()=>f.requests.length).toBe(2);
    await status(request,w.id,'succeeded');
    await op.getByRole('combobox',{name:'Dock run history',exact:true}).selectOption(first.id);
    await expect(op.getByText(/Historical · (stale · )?committed/).first()).toBeVisible();
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});
