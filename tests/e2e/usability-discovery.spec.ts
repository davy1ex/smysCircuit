import {productionServer} from './helpers/production-server.ts';
import {useTemplate} from './helpers/library.ts';
import {openWorkflowGuide as openOperator} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import type {HumanProfile,Provider,WorkflowRecord,Run} from '@circuits/contracts';
import {mkdirSync,readFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const response=await request.post('/api'+path,{headers:{origin},data});
  expect(response.ok(),await response.text()).toBeTruthy();return response.json();
}
async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_C00512) return;
  const dir='docs/images/c00512';mkdirSync(dir,{recursive:true});
  await page.screenshot({path:dir+'/'+name+'.png'});
}
test('first use discovers a template, configures it and reads its result',async({page,request})=>{
  const server=await productionServer();
  const f=await fixture('stream',['# Fixture response\n\nA recorded answer.'],100);
  try {
    await page.goto(server.origin);
    const editor=page.locator('.document-editor.visible');
    const guide=editor.getByRole('region',{name:'Workflow guide'});
    await openOperator(page);
    await expect(guide).toBeVisible();
    const previous=await editor.locator('[role=tab][data-workflow-id][aria-selected=true]').getAttribute('data-workflow-id');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    const dialog=page.getByRole('region',{name:'Template gallery'});
    await expect(dialog.locator('.template-card').filter({hasText:'MultiChat'}).first()).toContainText('independent participants');
    await capture(page,'01-template-discovery');
    await useTemplate(page,'Hello Intelligence');
    await expect.poll(()=>editor.locator('[role=tab][data-workflow-id][aria-selected=true]').getAttribute('data-workflow-id')).not.toBe(previous);
    await openOperator(page);
    await expect(guide).toContainText('Configuration required');
    await guide.getByRole('button',{name:'Configure providers'}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Alias',{exact:true}).fill('usability-fixture');
    await settings.getByLabel('Endpoint base URL').fill(f.endpoint);
    await settings.getByLabel('Model ID').fill('fixture');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByText('Provider saved.')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await guide.getByLabel('Bind provider demo-model').selectOption({label:'usability-fixture · fixture'});
    await expect(guide).toContainText('Ready to run');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('textbox',{name:'Your question'}).fill('Explain a lunar eclipse.');
    await expect(guide).toContainText('Ready to run');
    for(const [width,height] of [[1280,800],[1440,900],[1920,1080]]) {
      await page.setViewportSize({width:width!,height:height!});
      await capture(page,'02-guided-'+width);
    }
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(dock.getByText('A recorded answer.',{exact:true})).toBeVisible();
    await guide.getByText('How to use this workflow').click();
    await guide.getByRole('button',{name:'Inspect',exact:true}).first().click();
    await expect(dock.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    const records=await (await request.get(server.origin+'/api/workflows')).json() as WorkflowRecord[];
    const runs=await (await request.get(server.origin+'/api/workflows/'+records.at(-1)!.id+'/runs')).json() as Run[];
    expect(runs[0]?.status).toBe('succeeded');
  } finally {await f.close();await server.close();}
});
test('Copium exposes local knowledge and reversible source connections',async({page,request})=>{
  const server=await productionServer();
  try {
  await page.goto(server.origin);
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await useTemplate(page,'Copium Detector — Artificial Conscience');
  const guide=page.locator('.document-editor.visible').getByRole('region',{name:'Workflow guide'});
  await openOperator(page);
  await expect(guide.getByRole('heading',{name:'Copium Detector',exact:true})).toBeVisible();
  await expect(guide).toContainText('Configuration required');
  await guide.getByRole('button',{name:/Disconnect to/}).first().click();
  await expect(guide.getByRole('button',{name:/Reconnect to/}).first()).toBeVisible();
  await guide.getByRole('button',{name:/Reconnect to/}).first().click();
  await guide.getByText('How to use this workflow').click();
  await expect(guide).toContainText('Final assessment');
  await guide.getByRole('button',{name:'Locate on canvas'}).last().click();
  const records=await (await request.get(server.origin+'/api/workflows')).json() as WorkflowRecord[];
  expect(records.at(-1)?.definition.description?.title).toBe('Copium Detector');
  } finally {await server.close();}
});
test('MultiChat stacks in the dock and preserves top-aligned columns in the conversation',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('stream',['Short response.','A longer response.\n\n'.repeat(12),'Medium response.'],100);
  let workflowId:string|undefined;
  try {
    const provider=await post(request,'/providers',{alias:'usability-multi',endpoint:f.endpoint,model:'fixture',stream:true}) as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'MultiChat — Independent Perspectives');
    const editor=page.locator('.document-editor.visible');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await openOperator(page);
    await expect(dock.getByRole('heading',{name:'MultiChat',exact:true})).toBeVisible();
    workflowId=await editor.locator('[role=tab][data-workflow-id][aria-selected=true]').getAttribute('data-workflow-id') ?? undefined;
    await dock.getByLabel('Bind provider demo-model').selectOption(provider.id);
    await expect(dock).toContainText('Ready to run');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const human=dock.getByRole('region',{name:'Human interaction'});
    await human.getByRole('textbox',{name:'Message'}).fill('How should we improve a process?');
    await human.getByRole('button',{name:'Send',exact:true}).click();
    const panels=dock.locator('.conversation-panel');
    await expect(panels).toHaveCount(3);
    await expect(dock.locator('.conversation-panel').last()).toContainText('Completed');
    const boxes=await panels.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
    expect(Math.abs(boxes[0]!.x-boxes[1]!.x)).toBeLessThan(2);
    expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y);
    if(process.env.CAPTURE_C00512) await panels.first().scrollIntoViewIfNeeded();
    await capture(page,'03-multichat-dock');
    await editor.getByRole('button',{name:'Conversation',exact:true}).first().click();
    const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const full=view.locator('.conversation-panel');
    await expect(full).toHaveCount(3);
    const positions=await full.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,height:r.height};}));
    expect(Math.abs(positions[0]!.y-positions[1]!.y)).toBeLessThan(2);
    expect(positions[0]!.height).toBeLessThan(positions[1]!.height);
    if(process.env.CAPTURE_C00512) await view.locator('.conversation-scroll').evaluate(el=>{el.scrollTop=0;});
    await capture(page,'04-multichat-conversation');
    await full.first().getByRole('button',{name:'Expand',exact:true}).click();
    await expect(page.getByRole('dialog',{name:/Response/})).toBeVisible();
  } finally {
    const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}|null};
    if(active.run && active.run.workflowId===workflowId)
      await request.post('/api/runs/'+active.run.id+'/cancel',{headers:{origin},data:{}});
    await f.close();
  }
});
test('Copium can be configured, run and compared without editing the graph',async({page,request})=>{
  test.setTimeout(60000);
  const responses=['Logic audit','Bias audit','Values audit','Final assessment','Logic again','Bias again','Values again','Final comparison'];
  const f=await fixture('stream',responses,100);
  try {
    const data=JSON.parse(readFileSync('examples/knowledge/copium-recording-ru.json','utf8'));
    const profile=await post(request,'/knowledge/import',data) as HumanProfile;
    const provider=await post(request,'/providers',{alias:'usability-copium',endpoint:f.endpoint,model:'fixture',stream:true}) as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Copium Detector — Artificial Conscience');
    const dock=page.locator('.document-editor.visible').getByRole('complementary',{name:'Operator dock'});
    const guide=dock.getByRole('region',{name:'Workflow guide'});
    await openOperator(page);
  await expect(guide.getByRole('heading',{name:'Copium Detector',exact:true})).toBeVisible();
    await guide.getByLabel('Bind provider demo-model').selectOption(provider.id);
    for(const [index,section] of profile.sections.entries()) {
      await guide.getByRole('combobox',{name:'Profile',exact:true}).nth(index).selectOption(profile.id);
      await guide.getByRole('combobox',{name:'Section',exact:true}).nth(index).selectOption(section.id);
    }
    await expect(guide).toContainText('Ready to run');
    const run=page.getByRole('button',{name:'Run',exact:true});
    await run.click();
    await expect(dock.locator('.markdown-viewer').getByText('Final assessment',{exact:true})).toBeVisible();
    await guide.getByText('How to use this workflow').click();
    await guide.locator('.guide-region').filter({has:page.getByText('Logic audit',{exact:true})}).getByRole('button',{name:'Inspect'}).click();
    await expect(dock.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    await dock.getByRole('tab',{name:'Operate'}).click();
    const principles=guide.locator('.guide-setup').filter({hasText:'Принципы · выбери секцию'});
    await principles.getByRole('button',{name:/Disconnect to/}).click();
    await expect(guide).toContainText('Ready to run');
    await run.click();
    await expect(dock.locator('.markdown-viewer').getByText('Final comparison',{exact:true})).toBeVisible();
    expect(f.requests).toHaveLength(8);
    await principles.getByRole('button',{name:/Reconnect to/}).click();
  } finally {await f.close();}
});
