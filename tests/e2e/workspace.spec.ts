import {openActions,openWorkflowActions} from './helpers.ts';
import { test, expect } from '@playwright/test';
import type { Page, APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import type { Workflow, WorkflowRecord } from '@circuits/contracts';
import { fixture } from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
const graph=()=>JSON.parse(readFileSync('examples/workflows/01-hello-intelligence.json','utf8')) as Workflow;
async function post(request:APIRequestContext,path:string,body:unknown) {
  const response=await request.post('/api'+path,{headers:{origin},data:body});
  expect(response.ok(),await response.text()).toBeTruthy();return response.json();
}
async function create(request:APIRequestContext,name:string,full=false) {
  const definition=graph();definition.name=name;
  if(!full) {definition.nodes=definition.nodes.slice(0,1);definition.edges=[];definition.bindings=[];}
  return await post(request,'/workflows',{graph:definition}) as WorkflowRecord;
}
async function open(page:Page,name:string) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).getByRole('button',{name:new RegExp('^'+name+'(?: · Open)?$')}).click();
  await expect(page.getByRole('tab',{name,exact:true})).toHaveAttribute('aria-selected','true');
}
async function select(page:Page,name:string) {
  await page.getByRole('tab',{name,exact:true}).click();
  await expect(page.getByRole('tab',{name,exact:true})).toHaveAttribute('aria-selected','true');
}
const editor=(page:Page)=>page.locator('.document-editor.visible');
async function saved(page:Page) {
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
}

test('independent edits, delayed autosave, viewport and reload recovery',async({page,request})=>{
  const a=await create(request,'WS document A'), b=await create(request,'WS document B'), c=await create(request,'WS document C');
  await page.goto('/');await open(page,a.definition.name);await open(page,b.definition.name);await open(page,c.definition.name);
  let release!:()=>void, intercepted!:()=>void;
  const gate=new Promise<void>(r=>{release=r;}), started=new Promise<void>(r=>{intercepted=r;});
  let first=true;
  await page.route('**/api/workflows/'+a.id,async route=>{
    if(route.request().method()!=='PUT' || !first) {await route.continue();return;}
    first=false;const response=await route.fetch();intercepted();await gate;await route.fulfill({response});
  });
  await select(page,a.definition.name);
  await editor(page).getByRole('textbox',{name:'Task Text'}).fill('A pending');
  await select(page,b.definition.name);
  await editor(page).getByRole('textbox',{name:'Task Text'}).fill('B independent');
  await page.getByRole('button',{name:'Zoom In'}).click();
  const zoom=await editor(page).locator('.zoom-readout').textContent();
  await select(page,c.definition.name);
  await editor(page).getByRole('textbox',{name:'Task Text'}).fill('C independent');
  await started;release();await saved(page);
  await select(page,a.definition.name);await saved(page);
  await expect(editor(page).getByRole('textbox',{name:'Task Text'})).toHaveValue('A pending');
  await select(page,b.definition.name);await saved(page);
  await expect(editor(page).locator('.zoom-readout')).toHaveText(zoom!);
  await page.reload();
  await expect(page.getByRole('tab',{name:b.definition.name,selected:true})).toBeVisible();
  await expect(editor(page).locator('.zoom-readout')).toHaveText(zoom!);
  await expect(editor(page).getByRole('textbox',{name:'Task Text'})).toHaveValue('B independent');
  await select(page,c.definition.name);
  await expect(editor(page).getByRole('textbox',{name:'Task Text'})).toHaveValue('C independent');
  for(const [r,text] of [[a,'A pending'],[b,'B independent'],[c,'C independent']] as const) {
    const current=await (await request.get('/api/workflows/'+r.id)).json() as WorkflowRecord;
    expect(current.definition.nodes[0]!.config.text).toBe(text);
  }
});

test('background run stays with its document and connected nodes paste into another',async({page,request})=>{
  const f=await fixture('slow');
  try {
    const provider=await post(request,'/providers',{alias:'workspace-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const a=await create(request,'WS running A',true), b=await create(request,'WS clipboard B');
    const bound=await request.put('/api/workflows/'+a.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId:provider.id}});
    expect(bound.ok()).toBeTruthy();
    await page.goto('/');await open(page,a.definition.name);await open(page,b.definition.name);await select(page,a.definition.name);
    if(process.env.CAPTURE_C0023) await page.screenshot({path:'docs/images/c0023-workspace.png'});
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor(page).locator('.circuit-card.running')).toHaveCount(1);
    await select(page,b.definition.name);
    await expect(page.getByRole('button',{name:'Background run'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await expect(editor(page).locator('.circuit-card.running')).toHaveCount(0);
    if(process.env.CAPTURE_C0023) await page.screenshot({path:'docs/images/c0023-background.png'});
    await select(page,a.definition.name);
    if(process.env.CAPTURE_C0023) await page.screenshot({path:'docs/images/c0023-running.png'});
    await expect(editor(page).locator('.circuit-card.running')).toHaveCount(1);
    await expect(editor(page).locator('.partial-label').first()).toBeVisible();
    await page.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(editor(page).locator('.run-state')).toContainText('cancelled');
    const nodes=editor(page).locator('.react-flow__node');
    await nodes.nth(0).locator('.node-header').click();
    await nodes.nth(1).locator('.node-header').click({modifiers:['Shift']});
    await page.keyboard.press('Control+c');
    await openActions(editor(page));
    await expect(editor(page).getByRole('button',{name:'Copy 2 nodes'})).toBeVisible();
    await select(page,b.definition.name);
    await page.keyboard.press('Control+v');
    await expect(editor(page).locator('.react-flow__node')).toHaveCount(3);
    await expect(editor(page).locator('.react-flow__edge')).toHaveCount(1);
    await saved(page);
    const pasted=await (await request.get('/api/workflows/'+b.id)).json() as WorkflowRecord;
    expect(pasted.definition.nodes).toHaveLength(3);
    expect(pasted.definition.edges).toHaveLength(1);
    expect(pasted.definition.nodes.slice(1).every(n=>!a.definition.nodes.some(old=>old.id===n.id))).toBeTruthy();
    expect(pasted.definition.bindings[0]?.alias).toMatch(/^copy-/);
    expect((await (await request.get('/api/workflows/'+b.id+'/runs')).json())).toEqual([]);
    if(process.env.CAPTURE_C0023) {
      await page.getByRole('button',{name:'Fit View'}).click();
      await page.waitForTimeout(800);
      await saved(page);
      const dismiss=page.getByRole('button',{name:'Dismiss message'});
      if(await dismiss.isVisible()) await dismiss.click();
      await page.screenshot({path:'docs/images/c0023-clipboard.png'});
    }
  } finally {await f.close();}
});

test('library lifecycle and independent example instantiation',async({page,request})=>{
  const source=await create(request,'WS lifecycle source');
  await page.goto('/');await open(page,source.definition.name);
  await page.getByRole('button',{name:'Close '+source.definition.name}).click();
  await open(page,source.definition.name);
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const row=page.locator('.workflow-row[data-workflow-id="'+source.id+'"]');
  await row.getByRole('button',{name:/Actions for/}).click();
  await row.getByRole('button',{name:'Edit details'}).click();
  const details=page.getByRole('dialog',{name:'Edit project details'});
  await details.getByLabel('Name',{exact:true}).fill('WS renamed');
  await details.getByRole('button',{name:'Save details'}).click();
  await row.getByRole('button',{name:/Actions for/}).click();
  await row.getByRole('button',{name:'Duplicate'}).click();
  await expect(page.getByRole('tab',{name:'WS renamed (2)',selected:true})).toBeVisible();
  await editor(page).getByRole('textbox',{name:'Task Text'}).fill('Copy only');
  await saved(page);
  expect((await (await request.get('/api/workflows/'+source.id)).json()).definition.nodes[0].config.text).not.toBe('Copy only');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const copyRow=page.locator('.workflow-row').filter({has:page.getByRole('button',{name:'WS renamed (2)',exact:true})});
  await copyRow.getByRole('button',{name:/Actions for/}).click();
  page.once('dialog',d=>void d.accept());
  await copyRow.getByRole('button',{name:'Delete'}).click();
  await expect(page.getByRole('tab',{name:'WS renamed (2)'})).toHaveCount(0);
  await page.getByRole('button',{name:'Return to editor'}).click();
  for(const example of ['Controlled Amnesia','Internet Argument Machine','Broken Telephone']) {
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:example+' example',exact:true}).click();
    const firstTab=page.getByRole('tab',{name:new RegExp('^'+example+'(?: \\(\\d+\\))?$'),selected:true});
    await expect(firstTab).toBeVisible();
    const id=await firstTab.getAttribute('data-workflow-id');
    const first=await (await request.get('/api/workflows/'+id)).json() as WorkflowRecord;
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    const created=page.waitForResponse(r=>r.url().endsWith('/instantiate') && r.request().method()==='POST');
    await page.getByRole('button',{name:example+' example',exact:true}).click();
    const createdRecord=await (await created).json() as WorkflowRecord;
    const secondTab=page.locator('[role=tab][data-workflow-id="'+createdRecord.id+'"][aria-selected=true]');
    await expect(secondTab).toBeVisible();
    const secondId=await secondTab.getAttribute('data-workflow-id');
    expect(secondId).not.toBe(id);
    const second=await (await request.get('/api/workflows/'+secondId)).json() as WorkflowRecord;
    expect({...second.definition,name:first.definition.name}).toEqual(first.definition);
    await secondTab.locator('..').getByRole('button',{name:/Close/}).click();
  }
});

test('export and import open a new unbound document without history',async({page,request})=>{
  const source=await create(request,'WS portable',true);
  await page.goto('/');await open(page,source.definition.name);
  const download=page.waitForEvent('download');
  await openWorkflowActions(page);
  await page.getByRole('button',{name:'Export',exact:true}).click();
  await page.getByRole('button',{name:'Download JSON'}).click();
  const path=await (await download).path();
  if(!path) throw new Error('Missing export');
  const exported=JSON.parse(readFileSync(path,'utf8')) as Workflow;
  expect(exported).toEqual(source.definition);
  expect(JSON.stringify(exported)).not.toContain('providerBindings');
  await editor(page).locator('input[type=file]').setInputFiles({
    name:'portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))
  });
  await expect.poll(()=>page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true}).getAttribute('data-workflow-id')).not.toBe(source.id);
  const id=await page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true}).getAttribute('data-workflow-id');
  const imported=await (await request.get('/api/workflows/'+id)).json() as WorkflowRecord;
  expect(imported.definition).toEqual(source.definition);
  expect(await (await request.get('/api/workflows/'+id+'/provider-bindings')).json()).toEqual({});
  expect(await (await request.get('/api/workflows/'+id+'/runs')).json()).toEqual([]);
});
