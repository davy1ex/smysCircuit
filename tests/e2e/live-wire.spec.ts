import { test, expect } from '@playwright/test';
import { fixture } from '../fixtures/provider.ts';

test('production canvas configures, runs and inspects a real fixture stream',async({page},testInfo)=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await expect(page.locator('.canvas-label strong').getByText('Live wire',{exact:true})).toBeVisible();
    await expect(page.locator('.react-flow__node')).toHaveCount(3);
    await expect(page.locator('.react-flow__edge')).toHaveCount(2);
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await dialog.getByLabel('Alias',{exact:true}).fill('demo-model');
    await dialog.getByLabel('Endpoint base URL').fill(f.endpoint);
    await dialog.getByLabel('Model ID').fill('fixture-model');
    await dialog.getByRole('button',{name:'Save profile'}).click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    await page.getByLabel('LLM Inference provider').selectOption({label:'demo-model · fixture-model'});
    await page.getByRole('button',{name:'Save •'}).click();
    await page.getByRole('button',{name:'▶ Run'}).click();
    const review=page.getByRole('dialog',{name:'Review execution'});
    await expect(review.getByText('fixture-model')).toBeVisible();
    await review.getByRole('checkbox').check();
    await review.getByRole('button',{name:'Start run'}).click();
    await expect(page.locator('.run-state')).toContainText('succeeded');
    await expect(page.locator('.viewer-scroll')).toContainText('Exact text.');
    expect(f.requests).toHaveLength(1);
    await page.getByRole('button',{name:'Inspect LLM Inference'}).click();
    await page.getByRole('button',{name:'Raw',exact:true}).click();
    await expect(page.locator('.inspector-content')).toContainText('fixture-model');
    await page.getByRole('button',{name:'Inputs',exact:true}).click();
    await expect(page.locator('.inspector-content')).toContainText('explicit input');
    await page.reload();
    await expect(page.locator('.viewer-scroll')).toContainText('Exact text.');
    await expect(page.getByLabel('LLM Inference provider').locator('option:checked')).toHaveText('demo-model · fixture-model');
    expect(f.requests).toHaveLength(1);
    await page.screenshot({path:testInfo.outputPath('live-wire.png')});
  } finally {await f.close();}
});
test('editing and dragging do not execute, and blank circuits can be assembled',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('textbox',{name:'Task Text',exact:true})).toHaveValue(/explicit input|Edited task/);
  await page.getByRole('textbox',{name:'Task Text',exact:true}).fill('Edited task');
  await expect(page.getByRole('textbox',{name:'Task Text',exact:true})).toHaveValue('Edited task');
  await expect(page.getByRole('button',{name:'Save •'})).toBeEnabled();
  await page.getByRole('button',{name:'Save •'}).click();
  const header=page.locator('.react-flow__node').filter({hasText:'Task'}).locator('.node-header');
  const box=await header.boundingBox();
  if(!box) throw new Error('Node not visible');
  await page.mouse.move(box.x+30,box.y+15);await page.mouse.down();
  await page.mouse.move(box.x+70,box.y+55,{steps:10});await page.mouse.up();
  await page.getByRole('button',{name:'Save •'}).click();
  await page.getByRole('button',{name:'＋ New'}).click();
  await page.getByRole('dialog',{name:'New circuit'}).getByLabel('Name').fill('Blank assembly');
  await page.getByRole('button',{name:'Create',exact:true}).click();
  await page.locator('.library-item').filter({hasText:'Text Input'}).click();
  await page.locator('.library-item').filter({hasText:'LLM Inference'}).click();
  await page.locator('.library-item').filter({hasText:'Markdown Viewer'}).click();
  await expect(page.locator('.react-flow__node')).toHaveCount(3);
  await page.getByRole('button',{name:'Fit View'}).click();
  async function wire(from:string,to:string) {
    const source=page.locator('.react-flow__node').filter({has:page.locator('.node-header strong',{hasText:from})}).locator('.react-flow__handle.source');
    const target=page.locator('.react-flow__node').filter({has:page.locator('.node-header strong',{hasText:to})}).locator('.react-flow__handle.target');
    await source.hover(); await target.hover(); await source.hover();
    const a=await source.boundingBox(),b=await target.boundingBox();
    if(!a || !b) throw new Error('Missing handles');
    await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:15});await page.mouse.up();
  }
  await wire('Text Input','LLM Inference');
  await expect(page.locator('.react-flow__edge')).toHaveCount(1);
  await page.getByRole('button',{name:'Connect output LLM Inference response'}).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button',{name:'Connect input Markdown Viewer text'}).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.react-flow__edge')).toHaveCount(2);
  await page.getByRole('button',{name:'Save •'}).click();
  await page.keyboard.press('/');
  await expect(page.getByLabel('Search components')).toBeFocused();
  await page.getByLabel('Search components').fill('markdown');
  await expect(page.locator('.library-item')).toHaveCount(1);
});
test('stop aborts a visible partial stream without committing the viewer',async({page})=>{
  const f=await fixture('slow');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Provider settings'});
    await dialog.getByLabel('Alias',{exact:true}).fill('slow-model');
    await dialog.getByLabel('Endpoint base URL').fill(f.endpoint);
    await dialog.getByLabel('Model ID').fill('slow-fixture');
    await dialog.getByRole('button',{name:'Save profile'}).click();
    await expect(dialog.getByText('Provider saved.')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    await page.getByLabel('LLM Inference provider').selectOption({label:'slow-model · slow-fixture'});
    await page.getByRole('button',{name:'Save •'}).click();
    await page.getByRole('button',{name:'▶ Run'}).click();
    await page.getByRole('dialog',{name:'Review execution'}).getByRole('checkbox').check();
    await page.getByRole('button',{name:'Start run'}).click();
    await expect(page.locator('.partial-label').first()).toBeVisible();
    await page.getByRole('button',{name:'■ Stop'}).click();
    await expect(page.locator('.run-state')).toContainText('cancelled');
    await expect(page.getByText('Waiting for committed text')).toBeVisible();
    await expect.poll(()=>f.closed).toBe(1);
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
