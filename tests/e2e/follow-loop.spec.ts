import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider,Run} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
const headers={origin:'http://127.0.0.1:4399'};
test('canvas follow tracks a second loop interaction and stops on termination',async({page,request})=>{
  test.setTimeout(60000);page.setDefaultTimeout(8000);
  await page.emulateMedia({reducedMotion:'reduce'});
  const intent={hasAnswer:false,answer:'',assistance:'hint',language:'',difficulty:'',topic:'',changeLanguage:false,changeDifficulty:false,changeTopic:false,advance:false,correctPrior:false,end:false,offTopic:false};
  const f=await fixture('stream',[
    JSON.stringify({task:'Solve 3x + 5 = 20.',expected:5,topic:'Equations',language:'English',difficulty:'standard'}),
    JSON.stringify(intent),JSON.stringify({task:'Solve 3x + 5 = 20.',feedback:'Subtract 5 first.',acceptLanguage:false,assessment:'other'})
  ],500);
  let workflowId='';
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'follow-loop',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/brain-gym-v3')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;workflowId=w.id;
    expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}})).ok()).toBeTruthy();
    await page.goto('/');await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expect(page.locator('.document-editor.visible [role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await expect(dock.getByRole('heading',{name:'Action required'})).toBeVisible({timeout:15000});
    let release!:()=>void;
    const held=new Promise<void>(resolve=>{release=resolve;});
    await page.route('**/api/workflows/*/viewport',async route=>{await held;await route.continue();});
    const completed=page.waitForResponse(r=>r.url().endsWith('/viewport'));
    try {
      const saving=page.waitForRequest(r=>r.url().endsWith('/viewport'));
      await editor.getByRole('button',{name:'Zoom out'}).click();await saving;
      await expect(editor.getByText('Earlier workflow revision')).toHaveCount(0);
    } finally {release();}
    await completed;
    await page.unroute('**/api/workflows/*/viewport');
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await editor.getByRole('button',{name:'Navigate',exact:true}).click();
    const follow=editor.getByLabel('Follow execution on canvas');await follow.check();
    const human=dock.getByRole('region',{name:'Human interaction'});
    await human.getByRole('textbox',{name:'Your input'}).fill('Give me a hint');await human.getByRole('button',{name:'Continue'}).click();
    await expect(human).toContainText('Subtract 5 first.',{timeout:15000});
    await expect(follow).toBeChecked();
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    expect(runs[0]?.attempts.some(a=>a.nodeId==='human' && a.iteration===2 && a.status==='waiting_for_human')).toBeTruthy();
    await human.getByRole('button',{name:'End session'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:15000});
    await expect(follow).not.toBeChecked();expect(f.requests).toHaveLength(3);
  } finally {
    if(workflowId) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    await f.close();
  }
});

test('temporary viewport save failure can be retried without changing the execution revision',async({page,request})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Viewport retry review'}}})).json() as WorkflowRecord;
  await page.goto('/');await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expect(page.locator('.document-editor.visible [role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toBeVisible();
  const editor=page.locator('.document-editor.visible');
  await page.route('**/api/workflows/*/viewport',route=>route.abort('failed'));
  await editor.getByRole('button',{name:'Zoom out'}).click();
  await expect(editor.getByRole('alert')).toContainText('local server could not be reached');
  await page.unroute('**/api/workflows/*/viewport');
  await editor.getByRole('button',{name:'Retry save'}).click();
  await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
  expect(saved.revision).toBe(w.revision);expect(saved.definition.viewport.zoom).not.toBe(w.definition.viewport.zoom);
  await page.reload();await expect(editor.getByLabel('Canvas zoom')).toContainText(Math.round(saved.definition.viewport.zoom*100)+'%');
});
