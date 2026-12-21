import {expectActiveWorkflowId} from './helpers/workflow-navigation.ts';
import {test,expect,type Page,type APIRequestContext} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider,Run} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {setPresentation} from './helpers.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function create(request:APIRequestContext,example:string,providerId?:string) {
  const graph=await (await request.get('/api/examples/'+example)).json() as Workflow;
  const response=await request.post('/api/workflows',{headers,data:{graph}});
  expect(response.ok(),await response.text()).toBeTruthy();
  const w=await response.json() as WorkflowRecord;
  if(providerId) expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId}})).ok()).toBeTruthy();
  return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expectActiveWorkflowId(page,w.id);
  const editor=page.locator('.document-editor.visible');
  await expect(editor.locator('.circuit-card').first()).toBeVisible();return editor;
}
async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_C003102) return;
  mkdirSync('docs/images/c003102',{recursive:true});
  await page.screenshot({path:'docs/images/c003102/'+name+'.png'});
}
async function provider(request:APIRequestContext,endpoint:string,alias:string,stream=false) {
  const response=await request.post('/api/providers',{headers,data:{alias,endpoint,model:'fixture',stream}});
  return await response.json() as Provider;
}
async function cancel(request:APIRequestContext,id:string) {
  const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
  if(active.run?.workflowId===id) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
}
async function insideCanvas(page:Page,id:string) {
  return page.locator('.document-editor.visible').locator('.react-flow__node[data-id='+JSON.stringify(id)+']').evaluate(el=>{
    const n=el.getBoundingClientRect(), c=el.closest('.canvas')!.getBoundingClientRect();
    return n.left>=c.left-1 && n.right<=c.right+1 && n.top>=c.top-1 && n.bottom<=c.bottom+1;
  });
}

test('complex graph navigation follows explicit execution and keeps waiting accessible',async({page,request,browser})=>{
  test.setTimeout(120000);page.setDefaultTimeout(15000);
  const exercise={task:'Solve 3x + 5 = 20. Explain your reasoning.',expected:5,topic:'Linear equations',language:'English',difficulty:'standard'};
  const f=await fixture('stream',[JSON.stringify(exercise)],1800);
  let workflowId='';
  try {
    const p=await provider(request,f.endpoint,'navigation-stream',true);
    const w=await create(request,'brain-gym-v3',p.id);workflowId=w.id;
    await page.setViewportSize({width:1440,height:900});await page.goto('/');
    const editor=await open(page,w);
    await editor.getByRole('button',{name:'Fit View'}).click();await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await capture(page,'overview');
    await editor.getByRole('button',{name:'Focus group Human interaction'}).click();
    await expect(editor.getByLabel('Canvas navigation')).toContainText('Human interaction');
    await expect.poll(()=>insideCanvas(page,'human')).toBeTruthy();
    await page.waitForTimeout(350);
    await capture(page,'group-focus');
    await editor.getByRole('button',{name:'Exit group focus'}).click();
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    await editor.getByLabel('Overview map').check();
    const map=editor.getByLabel('Circuit overview');await expect(map).toBeVisible();
    const viewport=editor.locator('.react-flow__viewport'),before=await viewport.getAttribute('style');
    await map.click({position:{x:4,y:4}});
    await expect.poll(()=>viewport.getAttribute('style')).not.toBe(before);
    await editor.getByRole('button',{name:'Fit View'}).click();
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    await editor.getByLabel('Overview map').uncheck();
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.circuit-card.running').first()).toBeVisible({timeout:15000});
    await editor.getByLabel('Follow execution on canvas').check();
    await expect.poll(()=>insideCanvas(page,'generate')).toBeTruthy();
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('running');
    await page.waitForTimeout(300);
    await capture(page,'active-inference');
    await page.mouse.move(800,600);await page.mouse.wheel(0,120);
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    await expect(editor.getByLabel('Follow execution on canvas')).not.toBeChecked();
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible({timeout:20000});
    await expect(editor.locator('.run-state')).toContainText('waiting');
    await capture(page,'waiting-human');
    await dock.getByRole('button',{name:'Go to waiting node'}).click();
    await expect.poll(()=>insideCanvas(page,'human')).toBeTruthy();
    await expect(editor.getByLabel('Canvas zoom')).toContainText(/\b(8[0-9]|9[0-9]|1[01][0-9])%/);
    await page.waitForTimeout(350);
    await capture(page,'dock-focused');
    await dock.getByRole('button',{name:'End session'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:15000});
    expect(f.requests).toHaveLength(1);
    await dock.getByRole('button',{name:'Close operator dock'}).click();
    for(const zoom of [0.25,0.4,0.75,1,1.5,2]) {
      const graph=structuredClone(w.definition);
      graph.name='Zoom review '+zoom;graph.viewport={x:100,y:80,zoom};
      const z=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
      // Each zoom starts with a fresh workspace, as closing the previous graph did.
      const context=await browser.newContext({baseURL:new URL(page.url()).origin,viewport:{width:1440,height:900}});
      try {
        const review=await context.newPage();await review.goto('/');
        const view=await open(review,z);
        await expect(view.locator('.circuit-card').first()).toBeVisible();
        await capture(review,'zoom-'+Math.round(zoom*100));
      } finally {await context.close();}
    }
  } finally {if(workflowId) await cancel(request,workflowId).catch(()=>{});await f.close();}
});

test('failure navigation and persistence recovery preserve local edits',async({page,request})=>{
  test.setTimeout(60000);page.setDefaultTimeout(8000);
  const f=await fixture('error');let workflowId='';
  try {
    const p=await provider(request,f.endpoint,'navigation-failure');
    const w=await create(request,'brain-gym-v3',p.id);workflowId=w.id;
    await page.goto('/');const editor=await open(page,w);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('failed',{timeout:15000});
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    await editor.getByRole('button',{name:'Locate failure',exact:true}).click();
    await expect.poll(()=>insideCanvas(page,'generate')).toBeTruthy();
    await expect(editor.getByLabel('Canvas zoom')).toContainText(/\b(8[0-9]|9[0-9]|1[01][0-9])%/);
    await page.waitForTimeout(350);await capture(page,'failed-navigation');
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    const current=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
    const remote=structuredClone(current.definition);remote.name='Remote revision';
    expect((await request.put('/api/workflows/'+w.id,{headers,data:{revision:current.revision,graph:remote}})).ok()).toBeTruthy();
    // A deliberate local edit against the old revision must remain recoverable.
    await editor.locator('.react-flow__node[data-id="generate"] .card-expand').click();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await focus.getByLabel('Generate first exercise System instructions').fill('Local change');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await expect(editor.locator('.save-error')).toContainText('Revision conflict');
    page.once('dialog',d=>d.accept());await editor.getByRole('button',{name:'Keep local edits'}).click();
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
    expect(saved.definition.nodes.find(n=>n.id==='generate')?.config.systemPrompt).toBe('Local change');
    await page.reload();await expect(editor.locator('.circuit-card').first()).toBeVisible();
  } finally {if(workflowId) await cancel(request,workflowId).catch(()=>{});await f.close();}
});

test('monitor and historical result navigation use the same canvas',async({page,request})=>{
  test.setTimeout(90000);page.setDefaultTimeout(8000);
  const f=await fixture('stream',undefined,600);const ids:string[]=[];
  try {
    const p=await provider(request,f.endpoint,'navigation-monitor',true);
    const genesis=await create(request,'genesis-machine',p.id);ids.push(genesis.id);
    const department=await create(request,'intellectual-department',p.id);ids.push(department.id);
    await page.setViewportSize({width:1440,height:900});await page.goto('/');
    const editor=await open(page,genesis);await setPresentation(editor,'monitor');
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.monitor-status')).toContainText('Active ·',{timeout:15000});
    await expect(editor.locator('.monitor-status')).toContainText(/[1-9]\d* calls started/);
    await expect(editor.locator('.run-state')).toContainText('running');
    await expect.poll(async()=>{
      const labels=await editor.locator('.circuit-card.running .node-header strong').allTextContents();
      const status=await editor.locator('.monitor-status').textContent();
      return labels.some(label=>status?.includes('Active · '+label));
    },{timeout:10000}).toBeTruthy();
    await capture(page,'genesis-monitor');
    await expect(editor.locator('.monitor-status')).toContainText('succeeded',{timeout:30000});
    const dept=await open(page,department);await dept.getByRole('button',{name:'Run',exact:true}).click();
    await expect(dept.locator('.run-state')).toContainText('succeeded',{timeout:30000});
    const runs=await (await request.get('/api/workflows/'+department.id+'/runs')).json() as Run[];
    expect(runs[0]?.attempts.length).toBeGreaterThan(5);
    await dept.getByRole('button',{name:'Operator dock',exact:true}).click();
    const dock=dept.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.locator('.dock-result-list button').nth(3).click();
    await dock.getByRole('button',{name:'Locate on canvas'}).click();
    await expect(dept.getByLabel('Canvas zoom')).toContainText(/\b(8[0-9]|9[0-9]|1[01][0-9])%/);
    await page.waitForTimeout(350);
    await capture(page,'department-result');
  } finally {for(const id of ids) await cancel(request,id).catch(()=>{});await f.close();}
});
