import { test, expect } from '@playwright/test';
import { fixture } from '../fixtures/provider.ts';
import type { Workflow, WorkflowRecord } from '@circuits/contracts';

test('runtime limits are editable per profile without making a provider call',async({page,request})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Providers',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Provider settings'});
  await dialog.getByRole('button',{name:'New profile'}).click();
  await dialog.getByLabel('Alias',{exact:true}).fill('runtime-browser');
  await dialog.getByLabel('Endpoint base URL').fill('http://127.0.0.1:1234/v1');
  await dialog.getByLabel('Model ID').fill('local-model');
  await dialog.getByText('Advanced · Runtime limits').click();
  await expect(dialog.getByLabel('Request deadline (seconds)')).toHaveValue('60');
  await expect(dialog.getByLabel('Stream inactivity (seconds)')).toHaveValue('60');
  await dialog.getByLabel('Request deadline (seconds)').fill('300');
  await dialog.getByLabel('Stream inactivity (seconds)').fill('120');
  await dialog.getByRole('button',{name:'Save profile'}).click();
  await expect(dialog.getByRole('status')).toHaveText('Provider saved.');
  await dialog.getByRole('button',{name:'runtime-browser local-model'}).click();
  if(await dialog.locator('details.runtime-limits').evaluate(el=>(el as HTMLDetailsElement).open))
    await dialog.getByText('Advanced · Runtime limits').click();
  if(process.env.CAPTURE_C00353) await dialog.screenshot({path:'docs/images/c003-5-3-provider-profile.png'});
  await dialog.getByText('Advanced · Runtime limits').click();
  await expect(dialog.getByLabel('Request deadline (seconds)')).toBeVisible();
  await expect(dialog.getByLabel('Request deadline (seconds)')).toHaveValue('300');
  await expect(dialog.getByLabel('Stream inactivity (seconds)')).toHaveValue('120');
  await expect(dialog.getByLabel('Maximum output tokens')).toHaveValue('');
  if(process.env.CAPTURE_C00353) await dialog.screenshot({path:'docs/images/c003-5-3-provider-limits.png'});
  const profiles=await (await request.get('/api/providers')).json() as {alias:string;runtimeLimits:unknown}[];
  expect(profiles.find(p=>p.alias==='runtime-browser')?.runtimeLimits).toEqual({requestDeadlineSeconds:300,streamInactivitySeconds:120});
});

test('inactivity is visible in the dock, inspector and events',async({page,request})=>{
  const f=await fixture('slow');
  const origin='http://127.0.0.1:4399';
  try {
    const profile=await request.post('/api/providers',{headers:{origin},data:{alias:'idle-browser',endpoint:f.endpoint,model:'fixture',stream:true,
      runtimeLimits:{requestDeadlineSeconds:300,streamInactivitySeconds:1}}});
    expect(profile.ok()).toBeTruthy();
    const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
    const created=await request.post('/api/workflows',{headers:{origin},data:{graph}});
    const w=await created.json() as WorkflowRecord;
    const binding=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId:(await profile.json()).id}});
    expect(binding.ok()).toBeTruthy();
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    const editor=page.locator('.document-editor.visible');
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const alert=editor.getByRole('complementary',{name:'Operator dock'}).getByRole('alert');
    await expect(alert).toContainText('stream inactivity timeout');
    await expect(alert).toContainText('Failed · uncommitted');
    await expect(alert).toContainText('Downstream nodes were skipped.');
    await alert.getByRole('button',{name:'Provider evidence'}).click();
    await expect(editor.locator('.inspector-content')).toContainText('STREAM_INACTIVITY');
    await editor.getByRole('button',{name:'Execution',exact:true}).click();
    await expect(editor.locator('.inspector-content')).toContainText('streamInactivitySeconds');
    await page.getByRole('button',{name:'Toggle execution console'}).click();
    await expect(editor.getByRole('log',{name:'Execution events'})).toContainText('stream inactivity timeout');
    await page.getByRole('button',{name:'Raw execution events'}).click();
    await expect(editor.getByRole('log',{name:'Raw execution events'})).toContainText('STREAM_INACTIVITY');
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
