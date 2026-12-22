import type {Provider} from '@circuits/contracts';
import {productionServer} from './helpers/production-server.ts';
import {activeWorkflowId,expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {createNamedCircuit} from './helpers/library.ts';
import { test, expect } from '@playwright/test';
import {openRecordedEvidence} from './helpers.ts';
import { fixture } from '../fixtures/provider.ts';

test('production canvas configures, runs and inspects a real fixture stream',async({page},testInfo)=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await expectActiveWorkflow(page,'Hello Intelligence');
    await expect(page.locator('.document-editor.visible .react-flow__node')).toHaveCount(3);
    await expect(page.locator('.document-editor.visible .react-flow__edge')).toHaveCount(2);
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await dialog.getByRole('button',{name:/New profile/}).click();
    await dialog.getByLabel('Alias',{exact:true}).fill('demo-model');
    await dialog.getByLabel('Endpoint base URL').fill(f.endpoint);
    await dialog.getByLabel('Model ID').fill('fixture-model');
    await dialog.getByRole('button',{name:'Save profile'}).click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    await page.locator('.document-editor.visible').getByLabel('LLM Inference provider').selectOption({label:'demo-model · fixture-model'});
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(1);
    await expect(page.getByRole('dialog',{name:'Review execution'})).toHaveCount(0);
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    await expect(page.locator('.document-editor.visible .viewer-scroll')).toContainText('Exact text.');
    expect(f.requests).toHaveLength(1);
    const modelNode=page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:'LLM Inference'})});
    await modelNode.locator('.output-disclosure summary').click();
    await expect(modelNode.locator('.monitor-text')).toContainText('Exact text.');
    await modelNode.locator('.status-disclosure summary').click();
    await expect(modelNode.locator('.status-details')).toContainText('Total tokens');
    await modelNode.locator('.status-disclosure summary').click();
    await modelNode.locator('.output-disclosure summary').click();
    await page.getByRole('button',{name:'Inspect LLM Inference'}).click();
    const evidence=await openRecordedEvidence(page);
    await expect(evidence).toContainText('fixture-model');
    await expect(evidence.locator('.focus-evidence')).toContainText('Moon');
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    await page.reload();
    await expect(page.locator('.document-editor.visible .viewer-scroll')).toContainText('Exact text.');
    await expect(page.locator('.document-editor.visible').getByLabel('LLM Inference provider').locator('option:checked')).toHaveText('demo-model · fixture-model');
    expect(f.requests).toHaveLength(1);
    await page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:'LLM Inference'})}).locator('.node-header').click();
    await page.screenshot({path:testInfo.outputPath('live-wire.png')});
  } finally {await f.close();}
});
test('editing and dragging do not execute, and blank circuits can be assembled',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('textbox',{name:'Task Text',exact:true})).toHaveValue(/Moon|Edited task/);
  await page.getByRole('textbox',{name:'Task Text',exact:true}).fill('Edited task');
  await expect(page.getByRole('textbox',{name:'Task Text',exact:true})).toHaveValue('Edited task');
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  const header=page.locator('.document-editor.visible .react-flow__node').filter({hasText:'Task'}).locator('.node-header');
  const box=await header.boundingBox();
  if(!box) throw new Error('Node not visible');
  await page.mouse.move(box.x+30,box.y+15);await page.mouse.down();
  await page.mouse.move(box.x+70,box.y+55,{steps:10});await page.mouse.up();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await header.click();
  const resize=page.locator('.document-editor.visible .react-flow__resize-control.handle.bottom.right');
  await resize.hover();
  const corner=await resize.boundingBox();
  if(!corner) throw new Error('Resize handle missing');
  await page.mouse.move(corner.x+corner.width/2,corner.y+corner.height/2);await page.mouse.down();
  await page.mouse.move(corner.x+corner.width/2+45,corner.y+corner.height/2+35,{steps:10});await page.mouse.up();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await expect.poll(async()=>{
    const saved=await (await page.request.get('/api/workflows')).json();
    return saved[0].definition.nodes.find((n:{id:string})=>n.id==='input').size?.width ?? 0;
  }).toBeGreaterThan(260);
  await createNamedCircuit(page,'Blank assembly');
  await expectActiveWorkflow(page,'Blank assembly');
  await page.getByRole('button',{name:'Components',exact:true}).click();
  await page.locator('.document-editor.visible .library-item').filter({hasText:'Text Input'}).click();
  await page.locator('.document-editor.visible .library-item').filter({hasText:'LLM Inference'}).click();
  await page.locator('.document-editor.visible .library-item').filter({hasText:'Markdown Viewer'}).click();
  await page.getByRole('button',{name:'Collapse library'}).click();
  await expect(page.locator('.document-editor.visible .react-flow__node')).toHaveCount(3);
  await page.getByRole('button',{name:'Fit View'}).click();
  async function wire(from:string,to:string) {
    const source=page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:from})}).locator('.react-flow__handle.source');
    const target=page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:to})}).locator('.react-flow__handle.target').first();
    await source.hover(); await target.hover(); await source.hover();
    const a=await source.boundingBox(),b=await target.boundingBox();
    if(!a || !b) throw new Error('Missing handles');
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});await page.mouse.up();
  }
  await wire('Text Input','LLM Inference');
  await expect(page.locator('.document-editor.visible .react-flow__edge')).toHaveCount(1);
  await page.getByRole('button',{name:'Connect output LLM Inference response'}).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Connect input Markdown Viewer text'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.document-editor.visible .react-flow__edge')).toHaveCount(2);
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await page.keyboard.press('/');
  await expect(page.locator('.document-editor.visible').getByLabel('Search components')).toBeFocused();
  await page.locator('.document-editor.visible').getByLabel('Search components').fill('Markdown Viewer');
  await expect(page.locator('.document-editor.visible .library-item')).toHaveCount(1);
});
test('stop aborts a visible partial stream without committing the viewer',async({page},testInfo)=>{
  const f=await fixture('slow');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await dialog.getByRole('button',{name:/New profile/}).click();
    await dialog.getByLabel('Alias',{exact:true}).fill('slow-model');
    await dialog.getByLabel('Endpoint base URL').fill(f.endpoint);
    await dialog.getByLabel('Model ID').fill('slow-fixture');
    await dialog.getByRole('button',{name:'Save profile'}).click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    await page.locator('.document-editor.visible').getByLabel('LLM Inference provider').selectOption({label:'slow-model · slow-fixture'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(page.locator('.document-editor.visible .partial-label').first()).toBeVisible();
    await expect(page.locator('.document-editor.visible .circuit-card.running')).toHaveCount(1);
    await page.getByRole('button',{name:'Toggle execution console'}).click();
    await page.screenshot({path:testInfo.outputPath('active-wire.png')});
    await page.emulateMedia({reducedMotion:'reduce'});
    await expect.poll(()=>page.locator('.document-editor.visible .circuit-card.running').evaluate(el=>getComputedStyle(el,'::after').animationName)).toBe('none');
    await page.locator('.execution-controls').getByRole('button',{name:'Stop',exact:true}).click();
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('cancelled');
    await expect(page.locator('.document-editor.visible .circuit-card.running')).toHaveCount(0);
    await expect(page.getByText('No output yet')).toBeVisible();
    await expect.poll(()=>f.closed).toBe(1);
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});

test('Run uses the latest edit during a delayed autosave and on repeated keyboard runs',async({page})=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await dialog.getByRole('button',{name:/New profile/}).click();
    await dialog.getByLabel('Alias',{exact:true}).fill('repeat-model');
    await dialog.getByLabel('Endpoint base URL').fill(f.endpoint);
    await dialog.getByLabel('Model ID').fill('repeat-fixture');
    await dialog.getByRole('button',{name:'Save profile'}).click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    await page.locator('.document-editor.visible').getByLabel('LLM Inference provider').selectOption({label:'repeat-model · repeat-fixture'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();

    let release!:()=>void, started!:()=>void;
    const gate=new Promise<void>(r=>{release=r;});
    const intercepted=new Promise<void>(r=>{started=r;});
    let first=true;
    await page.route('**/api/workflows/*',async route=>{
      if(route.request().method()!=='PUT' || !first) {await route.continue();return;}
      first=false;
      const response=await route.fetch();
      started();await gate;await route.fulfill({response});
    });
    const input=page.getByRole('textbox',{name:'Task Text',exact:true});
    await input.fill('Earlier edit');
    await intercepted;
    await input.fill('Latest edit while saving');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await input.press('Control+Enter');
    await expect(page.getByRole('dialog',{name:'Review execution'})).toHaveCount(0);
    release();
    await expect.poll(()=>f.requests.length).toBe(1);
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    expect((f.requests[0]!.body.messages as {content:string}[]).at(-1)!.content).toBe('Latest edit while saving');
    await page.unroute('**/api/workflows/*');
    for(let i=0;i<2;i++) {
      await input.fill('Keyboard edit '+i);
      await input.press('Enter');
      await input.press('Control+Enter');
      await expect.poll(()=>f.requests.length).toBe(i+2);
      await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
      expect((f.requests[i+1]!.body.messages as {content:string}[]).at(-1)!.content).toBe('Keyboard edit '+i+'\n');
    }
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.reload();
    await expect(input).toHaveValue('Keyboard edit 1\n');
  } finally {await f.close();}
});

test('save failure and revision conflict preserve edits and offer recovery',async({page})=>{
  await page.goto('/');
  const input=page.getByRole('textbox',{name:'Task Text',exact:true});
  await expect(input).toBeVisible();
  await page.route('**/api/workflows/*',async route=>{
    if(route.request().method()==='PUT') await route.fulfill({status:503,json:{code:'UNAVAILABLE',message:'Storage unavailable'}});
    else await route.continue();
  });
  await input.fill('Keep this edit');
  await expect(page.getByRole('alert')).toContainText('Storage unavailable');
  await expect(input).toHaveValue('Keep this edit');
  await page.unroute('**/api/workflows/*');
  await page.getByRole('button',{name:'Retry save'}).click();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  const workflows=await (await page.request.get('/api/workflows')).json();
  const selected=await activeWorkflowId(page);
  const remote=workflows.find((w:{id:string})=>w.id===selected);
  remote.definition.nodes[0].config.text='Other editor';
  const response=await page.request.put('/api/workflows/'+selected,{
    headers:{origin:'http://127.0.0.1:4399'},data:{revision:remote.revision,graph:remote.definition}
  });
  expect(response.ok()).toBeTruthy();
  await input.fill('Local conflict edit');
  await expect(page.getByRole('alert')).toContainText('Revision conflict');
  await expect(input).toHaveValue('Local conflict edit');
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Keep local edits'}).click();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await page.reload();
  await expect(input).toHaveValue('Local conflict edit');

  const current=(await (await page.request.get('/api/workflows')).json()).find((w:{id:string})=>w.id===selected);
  current.definition.nodes[0].config.text='Server version';
  expect((await page.request.put('/api/workflows/'+selected,{
    headers:{origin:'http://127.0.0.1:4399'},data:{revision:current.revision,graph:current.definition}
  })).ok()).toBeTruthy();
  await input.fill('Discard on request');
  await expect(page.getByRole('alert')).toContainText('Revision conflict');
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'Reload server version'}).click();
  await expect(input).toHaveValue('Server version');
});

test('external destination trust is explicit and resets when the address changes',async({page,playwright})=>{
  const server=await productionServer();
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    // An existing trusted profile may use the same destination as the new one.
    const existing=await (await api.post('/api/providers',{data:{alias:'existing',
      endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true}})).json() as Provider;
    expect((await api.put('/api/providers/'+existing.id+'/default',{data:{revision:existing.revision}})).ok()).toBeTruthy();
    await page.goto(server.origin);
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await expect(dialog.getByLabel('Endpoint base URL')).toHaveValue('https://example.com/v1');
    await dialog.getByRole('button',{name:/New profile/}).click();
    await dialog.getByLabel('Alias',{exact:true}).fill('external-test');
    const endpoint=dialog.getByLabel('Endpoint base URL');
    await endpoint.fill('https://example.com/v1');
    await dialog.getByLabel('Model ID').fill('test-model');
    const save=dialog.getByRole('button',{name:'Save profile'});
    await expect(save).toBeDisabled();
    await dialog.getByRole('checkbox',{name:/Trust https:\/\/example.com/}).check();
    await endpoint.fill('https://example.org/v1');
    await expect(save).toBeDisabled();
    await dialog.getByRole('checkbox',{name:/Trust https:\/\/example.org/}).check();
    await save.click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
  } finally {await api.dispose();await server.close();}
});
