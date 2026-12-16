import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const res=await request.post('/api'+path,{headers:{origin},data});
  expect(res.ok(),await res.text()).toBeTruthy();return res.json();
}
async function example(request:APIRequestContext,key:string,providerId:string,controls:Record<string,string>) {
  const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
  for(const node of graph.nodes) {
    const controlId=controls[node.id];
    if(controlId) node.operator=[{controlId,label:node.id==='evaluate'?'Feedback':node.label,order:node.id==='topic'||node.id==='input'?0:10}];
  }
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const r=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId}});
  expect(r.ok()).toBeTruthy();return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
  await expect(visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toHaveAttribute('aria-selected','true');
}
const visible=(page:Page)=>page.locator('.document-editor.visible');
async function status(request:APIRequestContext,id:string,status:string) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.status;
  }).toBe(status);
  return run!;
}
test('operator Brain Gym shares drafts and execution across modes and isolates workflows',async({page,request})=>{
  if(process.env.CAPTURE_C0035) await page.setViewportSize({width:1440,height:1100});
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const feedback='# Evaluation\n\nYour reasoning is correct. Subtract 5 from both sides, then divide by 3.\n\n| Step | Result |\n| --- | --- |\n| Divide | $x=5$ |';
  const f=await fixture('stream',[exercise,feedback],900);
  try {
    const p=await post(request,'/providers',{alias:'operator-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const brain=await example(request,'brain-gym',p.id,{topic:'text',evaluate:'response'});
    const hello=await example(request,'hello-intelligence',p.id,{input:'text',llm:'response'});
    await page.goto('/');await open(page,brain);await open(page,hello);
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await expect(op.getByRole('textbox',{name:'Learning Topic'})).toBeVisible();
    expect(f.requests).toHaveLength(0);
    await op.getByRole('button',{name:'Expand Learning Topic'}).click();
    const textDialog=page.getByRole('dialog',{name:'Learning Topic'});
    await textDialog.getByRole('textbox').fill('Linear equations');
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-text-editor.png'});
    await textDialog.getByRole('button',{name:'Save text'}).click();
    await op.getByRole('textbox',{name:'Learning Topic'}).fill('Linear equations');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(1);
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    const waiting=await status(request,brain.id,'waiting_for_human');
    await expect(visible(page).getByRole('textbox',{name:'Original proposal'})).toHaveValue(exercise);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('');
    await expect(op.getByText(feedback,{exact:true})).toHaveCount(0);
    await op.getByRole('textbox',{name:'Your answer'}).fill('Subtract 5 and divide by 3. x = 5.');
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-brain-before.png'});
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    await expect(visible(page).getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(hello.id)+']').click();
    await expect(visible(page).getByRole('button',{name:'Editor',exact:true})).toHaveAttribute('aria-pressed','true');
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(visible(page).getByRole('textbox',{name:'Task'})).toBeVisible();
    await expect(visible(page).getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await op.getByRole('button',{name:'Submit answer'}).click();
    await expect(op.getByText('Streaming · uncommitted')).toBeVisible();
    const done=await status(request,brain.id,'succeeded');
    await expect(op.getByText('Committed artifact')).toBeVisible();
    await expect(op.getByRole('heading',{name:'Feedback',level:2})).toBeVisible();
    expect(f.requests).toHaveLength(2);
    expect(done.attempts.find(a=>a.nodeId==='evaluate')?.inputs.input?.[0]?.value).toBe('Subtract 5 and divide by 3. x = 5.');
    const interaction=waiting.attempts.find(a=>a.interaction)?.interaction;
    if(!interaction) throw new Error('Missing waiting interaction');
    const duplicate=await request.post('/api/workflows/'+brain.id+'/runs/'+waiting.id+'/interactions/'+interaction.id,{headers:{origin},data:{action:'submit',value:'again'}});
    expect(duplicate.ok()).toBeFalsy();
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-brain-after.png'});
    await op.getByRole('button',{name:'Expand Feedback'}).click();
    await expect(page.getByRole('dialog',{name:'Feedback'}).locator('table')).toBeVisible();
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-markdown.png'});
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    await expect(visible(page).locator('.react-flow__node')).toHaveCount(brain.definition.nodes.length);
    await page.reload();
    await expect(visible(page).getByRole('button',{name:'Editor',exact:true})).toHaveAttribute('aria-pressed','true');
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});

test('operator review supports edited approval, original approval and rejection',async({page,request})=>{
  if(process.env.CAPTURE_C0035) await page.setViewportSize({width:1440,height:1100});
  const proposal='# Proposed task\n\nDiscuss the application idea.';
  const f=await fixture('json',[proposal,'Discussion complete.',proposal,'Original accepted.',proposal]);
  try {
    const p=await post(request,'/providers',{alias:'operator-review',endpoint:f.endpoint,model:'fixture',stream:false}) as {id:string};
    const w=await example(request,'human-interlock',p.id,{});
    await page.goto('/');await open(page,w);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await status(request,w.id,'waiting_for_human');
    await expect(op.getByRole('textbox',{name:'Original proposal'})).toHaveValue(proposal);
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-human-review.png'});
    await op.getByRole('button',{name:'Expand Edited task'}).click();
    const dialog=page.getByRole('dialog',{name:'Edited task'});
    await dialog.getByRole('textbox').fill('Discuss only the design options.');
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-human-edit.png'});
    await dialog.getByRole('button',{name:'Save text'}).click();
    expect(f.requests).toHaveLength(1);
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    await expect(visible(page).getByRole('textbox',{name:'Edited task'})).toHaveValue('Discuss only the design options.');
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await op.getByRole('button',{name:'Approve edited'}).click();
    const edited=await status(request,w.id,'succeeded');
    expect(edited.attempts.find(a=>a.nodeId==='executor')?.inputs.input?.[0]?.value).toBe('Discuss only the design options.');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await status(request,w.id,'waiting_for_human');
    await op.getByRole('button',{name:'Approve original'}).click();
    const original=await status(request,w.id,'succeeded');
    expect(original.attempts.find(a=>a.nodeId==='executor')?.inputs.input?.[0]?.value).toBe(proposal);
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await status(request,w.id,'waiting_for_human');
    await op.getByRole('button',{name:'Reject'}).click();
    await status(request,w.id,'cancelled');
    expect(f.requests).toHaveLength(5);
  } finally {await f.close();}
});

test('authors configure exposure in the editor and retain it across reload',async({page,request})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  await page.goto('/');await open(page,w);
  await visible(page).getByRole('button',{name:'Inspect Task',exact:true}).click();
  await visible(page).getByRole('button',{name:'Settings',exact:true}).click();
  await visible(page).getByRole('textbox',{name:'text display label'}).fill('Operator question');
  await visible(page).getByRole('spinbutton',{name:'text order'}).fill('42');
  await expect(visible(page).getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
  await expect(visible(page).getByRole('textbox',{name:'Operator question'})).toBeVisible();
  await page.reload();
  await expect(visible(page).getByRole('textbox',{name:'Operator question'})).toBeVisible();
  const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
  expect(saved.definition.nodes.find(n=>n.id==='input')?.operator?.[0]).toEqual({controlId:'text',label:'Operator question',order:42});
});

test('all demonstrations open without inference and expose the intended controls',async({page,request})=>{
  test.setTimeout(60000);
  const keys=['hello-intelligence','chatgpt-disassembled','controlled-amnesia','internet-argument-machine',
    'broken-telephone','human-interlock','brain-gym','context-laboratory'];
  const workflows:WorkflowRecord[]=[];
  for(const key of keys) {
    const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
    workflows.push(await post(request,'/workflows',{graph}) as WorkflowRecord);
  }
  await page.goto('/');
  for(const [i,key] of keys.entries()) {
    const w=workflows[i]!;
    await open(page,w);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await expect(op.getByRole('heading',{name:w.definition.name,level:1})).toBeVisible();
    if(key==='context-laboratory') await expect(op.getByText('No controls are exposed.',{exact:false})).toBeVisible();
    else await expect(op.locator('textarea').first()).toBeVisible();
    if(key==='broken-telephone') await expect(op.getByText('Additional results')).toBeVisible();
    expect(await (await request.get('/api/workflows/'+w.id+'/runs')).json()).toEqual([]);
  }
});

test('operator streaming stays run-scoped through edits, mode changes and history',async({page,request})=>{
  const f=await fixture('stream',['# First\n\nStreaming result.','# Second\n\nUpdated result.'],1800);
  try {
    const p=await post(request,'/providers',{alias:'operator-stream',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const w=await example(request,'hello-intelligence',p.id,{});
    await page.goto('/');await open(page,w);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await op.getByRole('textbox',{name:'Your question'}).fill('First question');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect(op.getByText('Streaming · uncommitted')).toBeVisible();
    await op.getByRole('button',{name:'Expand Response'}).click();
    const dialog=page.getByRole('dialog',{name:'Response'});
    await expect(dialog.getByText('Streaming · uncommitted')).toBeVisible();
    await dialog.getByRole('button',{name:'Close expanded view'}).click();
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    const viewport=visible(page).locator('.react-flow__viewport');
    const transform=await viewport.getAttribute('style');
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    expect(await viewport.getAttribute('style')).toBe(transform);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await op.getByRole('textbox',{name:'Your question'}).fill('Second question');
    const first=await status(request,w.id,'succeeded');
    expect(first.attempts.find(a=>a.nodeId==='llm')?.inputs.input?.[0]?.value).toBe('First question');
    await expect(op.getByText('Stale · committed')).toBeVisible();
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(2);
    const second=await status(request,w.id,'succeeded');
    expect(second.id).not.toBe(first.id);
    await expect(op.getByText('Committed artifact')).toBeVisible();
    await visible(page).getByRole('combobox',{name:'Run history'}).selectOption(first.id);
    await expect(op.getByText(/Historical · (stale · )?committed/)).toBeVisible();
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});

test('operator labels cancelled previews and failed results without committing them',async({page,request})=>{
  const f=await fixture('slow');
  try {
    const p=await post(request,'/providers',{alias:'operator-failure',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const w=await example(request,'hello-intelligence',p.id,{});
    await page.goto('/');await open(page,w);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect(op.getByText('Streaming · uncommitted')).toBeVisible();
    await visible(page).getByRole('button',{name:'Stop',exact:true}).click();
    const cancelled=await status(request,w.id,'cancelled');
    expect(cancelled.attempts.find(a=>a.nodeId==='llm')?.outputs).toBeUndefined();
    await expect(op.getByText(/cancelled · (uncommitted|no committed result)/)).toBeVisible();
    f.setMode('error');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(2);
    await status(request,w.id,'failed');
    await expect(op.getByText(/failed · no committed result/)).toBeVisible();
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});
