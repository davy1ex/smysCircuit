import {test,expect,type APIRequestContext} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider,Run} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

async function removeFixtureWorkflow(request:APIRequestContext,workflowId?:string) {
  if(!workflowId) return;
  const headers={origin:'http://127.0.0.1:4399'};
  const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
  if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
  const response=await request.get('/api/workflows/'+workflowId);
  if(response.ok()) {
    const record=await response.json() as WorkflowRecord;
    await request.delete('/api/workflows/'+workflowId,{headers,data:{revision:record.revision}});
  }
}

test('browse committed and streaming results without changing the execution',async({page,request})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:1920,height:1080});
  const replies=['# Advocate\n\nA reasonable argument.','# Independent analysis\n\nSeveral explanations remain plausible. The next step is to ask about the pattern.',
    '# Critic\n\nMissing evidence.','# Reviewer\n\nReview complete.','# Audit\n\nCompare assumptions.','# Director\n\nFinal assessment.'];
  const f=await fixture('stream',replies,2200);
  const headers={origin:'http://127.0.0.1:4399'};
  let workflowId:string|undefined;
  try {
    await page.context().grantPermissions(['clipboard-read','clipboard-write']);
    const p=await (await request.post('/api/providers',{headers,data:{alias:'dock-fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/intellectual-department')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    workflowId=w.id;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    const divider=editor.getByRole('separator',{name:'Resize operator dock'});
    for(let i=0;i<4;i++) await divider.press('ArrowLeft');
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await dock.getByRole('button',{name:'Run workflow'}).click();
    await expect(dock.getByRole('status')).toContainText('running');
    if(process.env.CAPTURE_DOCK_REFINEMENT) await page.screenshot({path:'docs/images/c0036-dock-operate.png'});
    const results=dock.getByRole('tab',{name:'Results'});
    await results.click();
    await expect(dock.locator('.dock-result-list').getByRole('button',{name:/Task and circumstances/})).toBeVisible();
    await dock.getByLabel('Component filter').selectOption('inference');
    const row=(name:string)=>dock.locator('.dock-result-list').getByRole('button',{name:new RegExp('^'+name+'( |$)')});
    await expect(row('Advocate')).toContainText('Completed',{timeout:15000});
    await expect(row('Independent Analyst')).toContainText('Streaming',{timeout:15000});
    await row('Advocate').click();
    await expect(dock.getByRole('region',{name:'Selected result'})).toContainText('A reasonable argument.');
    await dock.getByRole('button',{name:'Copy Advocate response'}).click();
    expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain('A reasonable argument.');
    const runId=await dock.getByLabel('Dock run history').inputValue();
    if(process.env.CAPTURE_DOCK_REFINEMENT) await page.screenshot({path:'docs/images/c0036-dock-results.png'});
    await row('Independent Analyst').click();
    await expect(dock.getByRole('region',{name:'Selected result'}).getByRole('heading',{name:'Independent analysis',exact:true})).toBeVisible();
    await row('Advocate').click();
    await expect(dock.getByRole('region',{name:'Selected result'})).toContainText('A reasonable argument.');
    await expect(dock.getByLabel('Dock run history')).toHaveValue(runId);
    await editor.locator('.react-flow__node[data-id="analyst"] .node-header').click();
    await expect(results).toHaveAttribute('aria-selected','true');
    await dock.getByRole('tab',{name:'Inspect'}).click();
    await expect(dock.locator('.operator-heading')).toContainText('Independent Analyst');
    await expect(dock.getByText('Streaming · uncommitted').first()).toBeVisible();
    if(process.env.CAPTURE_DOCK_REFINEMENT) await page.screenshot({path:'docs/images/c0036-dock-node.png'});
    await results.click();
    await expect(dock.getByRole('region',{name:'Selected result'})).toContainText('A reasonable argument.');
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:30000});
    await row('Director').click();
    await expect(dock.getByRole('region',{name:'Selected result'})).toContainText('Final assessment.');
    await expect(dock.getByLabel('Dock run history')).toHaveValue(runId);
    expect(f.requests).toHaveLength(6);
    await dock.getByLabel('Follow Run').check();
    await expect(dock.getByRole('region',{name:'Selected result'})).toContainText('Final assessment.');
    const history=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    expect(history).toHaveLength(1);
    await dock.getByRole('button',{name:/Expand (Director|Final assessment)/}).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('button',{name:'Close expanded view'}).click();
  } finally {await removeFixtureWorkflow(request,workflowId);await f.close();}
});

test('historical results stay selected while a newer run waits for a human',async({page,request})=>{
  const f=await fixture('json',['# Exercise\n\nSolve x + 1 = 2.','# Feedback\n\nCorrect.',
    '# Exercise\n\nSolve x + 2 = 4.','# Feedback\n\nSecond answer.']);
  const headers={origin:'http://127.0.0.1:4399'};
  let workflowId:string|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'dock-human',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const graph=await (await request.get('/api/examples/brain-gym')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    workflowId=w.id;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    const editor=page.locator('.document-editor.visible');
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('button',{name:'Run workflow'}).click();
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible();
    await dock.getByRole('textbox',{name:'Your answer'}).fill('x = 1');
    await dock.getByRole('button',{name:'Submit answer'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    const first=(await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[])[0]!;
    await dock.getByRole('button',{name:'Run workflow'}).click();
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible();
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.getByLabel('Dock run history').selectOption(first.id);
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible();
    await expect(dock.getByText(/Historical/).first()).toBeVisible();
    await dock.getByRole('button',{name:'Close operator dock'}).click();
    await expect(editor.locator('.pending-fallback').getByRole('textbox',{name:'Your answer'})).toBeVisible();
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible();
    await dock.getByRole('textbox',{name:'Your answer'}).fill('x = 2');
    await dock.getByRole('button',{name:'Submit answer'}).click();
    await expect(dock.getByRole('heading',{name:'Action required'})).toHaveCount(0);
    await expect(dock.getByLabel('Dock run history')).toHaveValue(first.id);
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[])[0]?.status).toBe('succeeded');
    expect(f.requests).toHaveLength(4);
  } finally {
    await removeFixtureWorkflow(request,workflowId);
    await f.close();
  }
});
