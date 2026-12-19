import { test, expect } from '@playwright/test';
import { fixture } from '../fixtures/provider.ts';
import type { Workflow, WorkflowRecord } from '@circuits/contracts';
import type { Run } from '@circuits/contracts';
import { createServer } from 'node:http';
import type { ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

test('runtime limits are editable per profile without making a provider call',async({page,request})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Providers',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Provider settings'});
  await dialog.getByRole('button',{name:'New profile'}).click();
  await dialog.getByLabel('Alias',{exact:true}).fill('runtime-browser');
  await dialog.getByLabel('Endpoint base URL').fill('http://127.0.0.1:1234/v1');
  await dialog.getByLabel('Model ID').fill('local-model');
  await expect(dialog.getByRole('heading',{name:'Models & Providers'})).toBeVisible();
  await dialog.getByText('Advanced · API and runtime settings').click();
  await expect(dialog.getByRole('region',{name:'Runtime limits'})).toBeVisible();
  await expect(dialog.getByLabel('Request deadline (seconds)')).toHaveValue('60');
  await expect(dialog.getByLabel('Stream inactivity (seconds)')).toHaveValue('60');
  await dialog.getByLabel('Request deadline (seconds)').fill('300');
  await dialog.getByLabel('Stream inactivity (seconds)').fill('120');
  await dialog.getByRole('button',{name:'Save profile'}).click();
  await expect(dialog.getByRole('status')).toHaveText('Provider saved.');
  await dialog.getByRole('button',{name:'runtime-browser local-model'}).click();
  if(!await dialog.getByLabel('Request deadline (seconds)').isVisible()) await dialog.getByText('Advanced · API and runtime settings').click();
  if(process.env.CAPTURE_C00353) await dialog.screenshot({path:'docs/images/c003-5-3-provider-profile.png'});
  await expect(dialog.getByLabel('Request deadline (seconds)')).toBeVisible();
  await expect(dialog.getByLabel('Request deadline (seconds)')).toHaveValue('300');
  await expect(dialog.getByLabel('Stream inactivity (seconds)')).toHaveValue('120');
  await expect(dialog.getByLabel('Maximum output tokens')).toHaveValue('');
  if(process.env.CAPTURE_C00353) await dialog.screenshot({path:'docs/images/c003-5-3-provider-limits.png'});
  const profiles=await (await request.get('/api/providers')).json() as {alias:string;runtimeLimits:unknown}[];
  expect(profiles.find(p=>p.alias==='runtime-browser')?.runtimeLimits).toEqual({requestDeadlineSeconds:300,streamInactivitySeconds:120});
});

test('reload and remount leave the server-owned stream running',async({page,request,baseURL})=>{
  let response:ServerResponse|undefined;
  let calls=0;
  const server=createServer((req,res)=>{
    req.resume();
    req.on('end',()=>{
      calls++;response=res;res.writeHead(200,{'content-type':'text/event-stream'});
      res.write('data: '+JSON.stringify({choices:[{delta:{content:'First'}}]})+'\n\n');
    });
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const origin=baseURL!;
  try {
    const endpoint='http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1';
    const p=await (await request.post('/api/providers',{headers:{origin},data:{alias:'reload-fixture',endpoint,model:'fixture',stream:true,
      runtimeLimits:{requestDeadlineSeconds:300,streamInactivitySeconds:120}}})).json() as {id:string};
    const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers:{origin},data:{graph}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>calls).toBe(1);
    const runs=async()=>await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    const id=(await runs())[0]!.id;
    await page.reload();
    await expect.poll(async()=> (await (await request.get('/api/runs/'+id)).json() as Run).status).toBe('running');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    response!.end('data: '+JSON.stringify({choices:[{delta:{content:' last'},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
    await expect.poll(async()=> (await (await request.get('/api/runs/'+id)).json() as Run).status).toBe('succeeded');
    const run=await (await request.get('/api/runs/'+id)).json() as Run;
    expect(run.attempts.find(a=>a.nodeId==='llm')?.requestRuntime?.requestDeadlineMs).toBe(300000);
    expect(calls).toBe(1);
  } finally {server.closeAllConnections();await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));}
});

test('inactivity is visible in the dock, inspector and events',async({page,request,baseURL})=>{
  const f=await fixture('slow');
  const origin=baseURL!;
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
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    const editor=page.locator('.document-editor.visible');
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const alert=editor.getByRole('complementary',{name:'Operator dock'}).getByRole('alert');
    await expect(alert).toContainText('stream inactivity timeout');
    await expect(alert).toContainText('Failed · uncommitted');
    await expect(alert).toContainText('Downstream nodes were skipped.');
    await alert.getByRole('button',{name:'Provider evidence'}).click();
    const evidence=page.getByRole('dialog',{name:/Node Focus/});
    await evidence.getByText('Provider request and execution evidence').click();
    await expect(evidence).toContainText('STREAM_INACTIVITY');
    await expect(evidence).toContainText('streamInactivitySeconds');
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    await page.getByRole('button',{name:'Toggle execution console'}).click();
    await expect(editor.getByRole('log',{name:'Execution events'})).toContainText('stream inactivity timeout');
    await page.getByRole('button',{name:'Raw execution events'}).click();
    await expect(editor.getByRole('log',{name:'Raw execution events'})).toContainText('STREAM_INACTIVITY');
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
