import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('department runs with visible frames and the shared Operator Dock',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('stream',undefined,1500);
  const origin='http://127.0.0.1:4399', headers={origin};
  try {
    const profile=await request.post('/api/providers',{headers,data:{alias:'department-browser',endpoint:f.endpoint,model:'fixture',stream:true}});
    expect(profile.ok()).toBeTruthy();const p=await profile.json() as Provider;
    const graph=await (await request.get('/api/examples/intellectual-department')).json() as Workflow;
    const created=await request.post('/api/workflows',{headers,data:{graph}});
    expect(created.ok()).toBeTruthy();const w=await created.json() as WorkflowRecord;
    expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}})).ok()).toBeTruthy();
    await page.setViewportSize({width:1920,height:1080});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    await expect(page.getByRole('tab',{name:'Intellectual Department',selected:true})).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await expect(editor.locator('.group-header')).toHaveCount(5);
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    if(process.env.CAPTURE_C0036) await page.screenshot({path:'docs/images/c0036-department-fit.png'});
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await page.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    await expect(editor.getByRole('heading',{name:'Task and circumstances'})).toBeVisible();
    if(process.env.CAPTURE_C0036) await page.screenshot({path:'docs/images/c0036-department-dock.png'});
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.group-frame.running').first()).toBeVisible();
    if(process.env.CAPTURE_C0036) {
      const box=await editor.locator('.group-frame.running').first().boundingBox();
      if(box) {await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.wheel(0,-450);}
      await page.waitForTimeout(300);
      await page.screenshot({path:'docs/images/c0036-department-running.png'});
    }
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:30000});
    expect(f.requests).toHaveLength(6);
    await expect(editor.locator('.operator-panel .markdown').filter({hasText:'Exact text.'}).last()).toBeVisible();
    expect(await (await request.get('/api/workflows/'+w.id+'/runs')).json()).toHaveLength(1);
  } finally {await f.close();}
});

test('group summaries distinguish human waiting, cancellation and failure',async({page,request})=>{
  const f=await fixture('json');
  const headers={origin:'http://127.0.0.1:4399'};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'group-states',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const graph=await (await request.get('/api/examples/brain-gym')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Group states'}}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-open').filter({hasText:'Group states'}).click();
    await expect(page.getByRole('tab',{name:'Group states',selected:true})).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.group-frame.waiting_for_human')).toHaveCount(1);
    await editor.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Stop',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('cancelled');
    f.setMode('error');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.group-frame.failed')).toHaveCount(1);
    await expect(editor.locator('.run-state')).toContainText('failed');
  } finally {await f.close();}
});
