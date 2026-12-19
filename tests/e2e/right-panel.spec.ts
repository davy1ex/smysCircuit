import {test,expect,type Page,type APIRequestContext} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {clickWire} from './helpers.ts';
import {fixture} from '../fixtures/provider.ts';

const headers={origin:'http://127.0.0.1:4399'};
const editor=(page:Page)=>page.locator('.document-editor.visible');
const panel=(page:Page)=>editor(page).getByRole('complementary',{name:'Operator dock'});
const node=(page:Page,id:string)=>editor(page).locator('.react-flow__node[data-id='+JSON.stringify(id)+']');
async function create(request:APIRequestContext,providerId?:string) {
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const response=await request.post('/api/workflows',{headers,data:{graph}});
  expect(response.ok()).toBeTruthy();
  const w=await response.json() as WorkflowRecord;
  if(providerId) await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId}});
  return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+']').locator('.platform-card-title, .card-open').click();
  await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
}
async function capture(page:Page,name:string) {
  if(process.env.CAPTURE_C00532) await page.screenshot({path:'docs/images/c00532/'+name+'.png'});
}
test('contextual panel follows selection and shares edits with the canvas',async({page,request})=>{
  const w=await create(request);
  await open(page,w);
  const dock=panel(page);
  await expect(dock).toHaveCount(0);
  await capture(page,'canvas');
  await node(page,'input').locator('.node-header').click();
  await expect(dock).toBeVisible();
  await expect(dock.locator('.operator-heading')).toContainText('Task');
  const inline=node(page,'input').getByRole('textbox',{name:'Task Text'});
  await inline.fill('Edited on canvas');
  await dock.locator('summary').filter({hasText:/^Text\b/}).click();
  const field=dock.getByRole('textbox',{name:'Task Text'});
  await expect(field).toHaveValue('Edited on canvas');
  await field.fill('Edited in panel');
  await expect(inline).toHaveValue('Edited in panel');
  await node(page,'llm').locator('.node-header').click();
  await expect(dock.locator('.operator-heading')).toContainText('LLM Inference');
  await expect(dock.getByRole('spinbutton',{name:'Temperature'})).toHaveCount(0);
  await expect(dock.locator('summary').filter({hasText:'Sampling parameters'})).toBeVisible();
  await capture(page,'model');
  await dock.getByRole('button',{name:'Open Node Focus'}).click();
  const focus=page.getByRole('dialog',{name:'LLM Inference · Node Focus'});
  await expect(focus).toBeVisible();
  await expect(focus.getByText('Current configuration')).toBeVisible();
  await focus.getByRole('button',{name:'Close expanded view'}).click();
  const divider=editor(page).getByRole('separator',{name:'Resize operator dock'});
  const before=await dock.boundingBox();
  await divider.press('ArrowLeft');
  await expect.poll(async()=>(await dock.boundingBox())!.width).toBeGreaterThan(before!.width);
  const d=await divider.boundingBox();
  await page.mouse.move(d!.x+d!.width/2,d!.y+80);
  await page.mouse.down();await page.mouse.move(d!.x-40,d!.y+80,{steps:5});await page.mouse.up();
  await capture(page,'resized');
  await node(page,'input').locator('.node-header').click({modifiers:['Shift']});
  await expect(dock).toContainText('2 objects selected');
  await expect(dock.getByRole('button',{name:'Create group'})).toBeVisible();
  await capture(page,'multiple');
  await dock.getByRole('button',{name:'Close operator dock'}).click();
  await expect(dock).toHaveCount(0);
  await node(page,'llm').locator('.node-header').click();
  await expect(dock).toBeVisible();
  await editor(page).locator('.react-flow__pane').click({position:{x:20,y:80}});
  await expect(dock).toHaveCount(0);
  const wire=editor(page).locator('.react-flow__edge').first();
  const edgeId=await wire.getAttribute('data-id');
  await clickWire(page,wire.locator('.react-flow__edge-interaction'),edgeId!);
  await expect(dock).toContainText('Connection');
  await expect(dock.getByRole('button',{name:'Disable wire'})).toBeVisible();
  await capture(page,'connection');
  await dock.getByRole('button',{name:'Disable wire'}).click();
  await expect(dock.getByRole('button',{name:'Enable wire'})).toBeVisible();
  await editor(page).locator('.react-flow__pane').click({position:{x:20,y:80}});
  await expect(dock).toHaveCount(0);
  await editor(page).getByRole('button',{name:'Operator dock',exact:true}).click();
  await expect(dock.getByRole('tab',{name:'Operate'})).toHaveAttribute('aria-selected','true');
  await capture(page,'operator');
  await node(page,'input').locator('.node-header').click();
  await expect(dock.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
  await expect(dock.locator('.operator-heading')).toContainText('Task');
  await node(page,'llm').locator('.node-header').click();
  await expect(dock.locator('.operator-heading')).toContainText('LLM Inference');
  await node(page,'input').getByRole('textbox',{name:'Task Text'}).click();
  await expect(dock.locator('.operator-heading')).toContainText('Task');
});

test('recorded evidence opens in Node Focus',async({page,request})=>{
  const f=await fixture('json',['A fixture response']);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'panel-fixture',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const w=await create(request,p.id);
    await open(page,w);
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor(page).locator('.run-state')).toContainText('succeeded');
    await node(page,'llm').locator('.node-header').click();
    await panel(page).getByRole('button',{name:'Recorded details'}).click();
    const focus=page.getByRole('dialog',{name:'LLM Inference · Node Focus'});
    await expect(focus.locator('.focus-evidence')).toHaveAttribute('open','');
    await expect(focus.getByText('Recorded inputs', {exact:true}).last()).toBeVisible();
    await focus.getByText('Provider request and execution evidence').click();
    await expect(focus.locator('.focus-evidence pre').last()).toContainText('succeeded');
    await focus.locator('.focus-pane').first().getByText('Actual provider request').click();
    await expect(focus.locator('.focus-pane').first().locator('pre').last()).toContainText('fixture');
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
