import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const r=await request.post('/api'+path,{headers:{origin},data});
  expect(r.ok(),await r.text()).toBeTruthy();return r.json();
}
async function create(request:APIRequestContext,key:string,providerId:string) {
  const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const r=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId}});
  expect(r.ok()).toBeTruthy();return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
  await expect(editor(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toHaveAttribute('aria-selected','true');
}
const editor=(page:Page)=>page.locator('.document-editor.visible');
const dock=(page:Page)=>editor(page).getByRole('complementary',{name:'Operator dock'});
async function select(page:Page,label:string,add=false) {
  await editor(page).locator('.node-header strong').getByText(label,{exact:true}).click({modifiers:add?['Shift']:[]});
}

test('inspection follows selection while operation and results remain under user control',async({page})=>{
  await page.goto('/');
  await editor(page).getByRole('button',{name:'Toggle node inspector'}).click();
  const panel=dock(page);
  await expect(panel).toContainText('components');
  await select(page,'LLM Inference');
  const sampling=panel.locator('summary').filter({hasText:'Sampling parameters'});
  await expect(sampling).toBeVisible();
  await expect(panel.getByRole('spinbutton',{name:'Temperature'})).toHaveCount(0);
  await sampling.click();
  await expect(panel.getByRole('spinbutton',{name:'Temperature'})).toBeVisible();
  await sampling.click();
  await select(page,'Task');
  await expect(panel.locator('.operator-heading')).toContainText('Task');
  await select(page,'LLM Inference',true);
  await expect(panel).toContainText('2 objects selected');
  await expect(panel.getByRole('button',{name:'Create group'})).toBeVisible();
  await panel.getByRole('tab',{name:'Results'}).click();
  await select(page,'Task');
  await expect(panel.getByRole('tab',{name:'Results'})).toHaveAttribute('aria-selected','true');
  await panel.getByRole('button',{name:'Close operator dock'}).click();
  await expect(panel).toHaveCount(0);
  await editor(page).getByRole('button',{name:'Toggle node inspector'}).click();
  await expect(panel.locator('.operator-heading')).toContainText('Task');
});

test('failure inspection leads with the actual error and distinguishes skipped nodes',async({page,request})=>{
  const server=createServer((req,res)=>{req.resume();res.writeHead(400);res.end('private provider response');});
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  try {
    const provider=await post(request,'/providers',{alias:'context-error',endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1',model:'fixture',stream:false}) as Provider;
    const w=await create(request,'hello-intelligence',provider.id);
    await open(page,w);
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as {status:string}[])[0]?.status).toBe('failed');
    await editor(page).getByRole('button',{name:'Toggle node inspector'}).click();
    await select(page,'LLM Inference');
    const alert=dock(page).getByRole('alert');
    await expect(alert).toContainText('Provider returned HTTP 400');
    await expect(alert).not.toContainText('private provider response');
    await alert.getByRole('button',{name:'Inspect error details'}).click();
    await expect(dock(page).locator('.context-inspector')).toContainText('PROVIDER_RESPONSE');
    await select(page,'Markdown Viewer');
    await expect(dock(page)).toContainText('Skipped after execution stopped');
    await expect(dock(page).getByRole('alert')).toHaveCount(0);
  } finally {server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});

test('human draft survives inspection and returns to the operator at narrow widths',async({page,request})=>{
  const f=await fixture('stream',['Exercise question']);
  let id:string|undefined;
  try {
    const p=await post(request,'/providers',{alias:'context-draft',endpoint:f.endpoint,model:'fixture',stream:true}) as Provider;
    const w=await create(request,'brain-gym',p.id);id=w.id;
    await page.setViewportSize({width:1280,height:800});
    await open(page,w);
    await editor(page).getByRole('button',{name:'Toggle operator dock'}).click();
    const panel=dock(page);
    await panel.getByRole('button',{name:'Run workflow'}).click();
    const human=panel.getByRole('region',{name:'Human interaction'});
    const answer=human.getByRole('textbox',{name:'Your answer'});
    await answer.fill('An unfinished answer');
    await panel.getByRole('tab',{name:'Inspect'}).click();
    await expect(answer).toHaveValue('An unfinished answer');
    await panel.getByRole('tab',{name:'Operate'}).click();
    await expect(answer).toHaveValue('An unfinished answer');
    await expect(human.getByRole('button',{name:'Submit answer'})).toBeEnabled();
  } finally {
    if(id) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===id) await request.post('/api/runs/'+active.run.id+'/cancel',{headers:{origin},data:{}});
    }
    await f.close();
  }
});
