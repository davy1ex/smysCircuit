import {test,expect,type APIRequestContext,type Page} from '@playwright/test';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const headers={origin:'http://127.0.0.1:4399'};
const editor=(page:Page)=>page.locator('.document-editor.visible');
const dock=(page:Page)=>editor(page).getByRole('complementary',{name:'Operator dock'});
async function create(request:APIRequestContext,key:string,providerId:string) {
  const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
  const response=await request.post('/api/workflows',{headers,data:{graph}});
  expect(response.ok()).toBeTruthy();
  const w=await response.json() as WorkflowRecord;
  expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId}})).ok()).toBeTruthy();
  return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+']').locator('.platform-card-title, .card-open').click();
  await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
}
async function select(page:Page,label:string) {
  await editor(page).locator('.node-header strong').getByText(label,{exact:true}).click();
}
test('failure inspection leads with the actual error and opens recorded evidence',async({page,request})=>{
  const server=createServer((req,res)=>{req.resume();res.writeHead(400);res.end('private provider response');});
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'context-error',endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1',model:'fixture',stream:false}})).json() as Provider;
    const w=await create(request,'hello-intelligence',p.id);
    await open(page,w);
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as {status:string}[])[0]?.status).toBe('failed');
    await select(page,'LLM Inference');
    const alert=dock(page).getByRole('alert');
    await expect(alert).toContainText('Provider returned HTTP 400');
    await expect(alert).not.toContainText('private provider response');
    await expect(alert.getByRole('button',{name:'Review configuration'})).toBeVisible();
    await alert.getByRole('button',{name:'Inspect error details'}).click();
    const focus=page.getByRole('dialog',{name:'LLM Inference · Node Focus'});
    await expect(focus.locator('.focus-evidence')).toHaveAttribute('open','');
    await focus.getByText('Provider request and execution evidence').click();
    await expect(focus.locator('.focus-evidence')).toContainText('PROVIDER_RESPONSE');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await select(page,'Markdown Viewer');
    await expect(dock(page)).toContainText('Skipped after execution stopped');
    await expect(dock(page).getByRole('alert')).toHaveCount(0);
  } finally {server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}
});
test('human draft survives canvas selection and panel navigation',async({page,request})=>{
  const f=await fixture('stream',['Exercise question']);
  let id:string|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'context-draft',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const w=await create(request,'brain-gym',p.id);id=w.id;
    await page.setViewportSize({width:1280,height:800});
    await open(page,w);
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    const answer=dock(page).getByRole('region',{name:'Human interaction'}).getByRole('textbox',{name:'Your answer'});
    await answer.fill('An unfinished answer');
    await editor(page).locator('.node-header strong').first().click();
    await expect(dock(page).getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    await expect(answer).toHaveValue('An unfinished answer');
    await dock(page).getByRole('tab',{name:'Operate'}).click();
    await expect(answer).toHaveValue('An unfinished answer');
    await expect(dock(page).getByRole('button',{name:'Submit answer'})).toBeEnabled();
  } finally {
    if(id) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===id) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    await f.close();
  }
});
