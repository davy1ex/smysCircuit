import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord,Run} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('active-time exhaustion opens the workflow budget editor',async({page,request,baseURL})=>{
  const f=await fixture('slow');
  const headers={origin:baseURL!};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'budget-browser',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as {id:string};
    const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
    graph.budget={maxModelCalls:20,activeSeconds:1};
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const alert=page.getByRole('alert').filter({hasText:'Workflow active-time budget reached'});
    await expect(alert).toBeVisible();
    await page.getByRole('combobox',{name:'Canvas presentation'}).selectOption('monitor');
    await alert.getByRole('button',{name:'Open Graph and edit budget'}).click();
    const dialog=page.getByRole('dialog',{name:'Execution budgets'});
    await expect(page.getByRole('combobox',{name:'Canvas presentation'})).toHaveValue('graph');
    await expect(dialog.getByLabel('Active seconds')).toHaveValue('1');
    await dialog.getByLabel('Active seconds').fill('1800');
    await dialog.getByRole('button',{name:'Save budget'}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id)).json()) as WorkflowRecord).definition.budget?.activeSeconds).toBe(1800);
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    expect(runs[0]?.termination).toBe('budget_exhausted');
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});
