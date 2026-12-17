import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('monitoring preserves the running workflow and prevents graph edits',async({page,request})=>{
  const f=await fixture('stream',undefined,2500);
  const headers={origin:'http://127.0.0.1:4399'};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'monitor-test',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/intellectual-department')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Monitor test'}}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Monitor other'}}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-open').filter({hasText:'Monitor test'}).click();
    await expect(page.getByRole('tab',{name:'Monitor test',selected:true})).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await expect(editor.locator('.group-header')).toHaveCount(5);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.circuit-card.running').first()).toBeVisible();
    await page.getByRole('button',{name:'Monitor Mode',exact:true}).click();
    await expect(editor.locator('.tool-rail')).toHaveCount(0);
    await expect(editor.locator('.react-flow__node-draggable')).toHaveCount(0);
    await expect(editor.locator('.monitor-status')).toContainText('running');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-open').filter({hasText:'Monitor other'}).click();
    await expect(page.getByRole('tab',{name:'Monitor other',selected:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Monitor Mode',exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await page.getByRole('tab',{name:'Monitor test',exact:true}).click();
    await expect(editor.locator('.monitor-status')).toContainText('running');
    await page.getByRole('button',{name:'Exit Monitor Mode'}).click();
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await expect(editor.getByRole('complementary',{name:'Operator dock'})).toBeVisible();
    expect((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as unknown[]).toHaveLength(1);
    await page.getByRole('button',{name:'Monitor Mode',exact:true}).click();
    await page.reload();
    await expect(page.getByRole('button',{name:'Exit Monitor Mode'})).toBeVisible();
    await page.getByRole('button',{name:'Stop',exact:true}).first().click();
    await expect(editor.locator('.monitor-status')).toContainText('cancelled');
  } finally {await f.close();}
});

test('monitoring exposes human waiting and failure through the existing dock',async({page,request})=>{
  const f=await fixture('json');
  const headers={origin:'http://127.0.0.1:4399'};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'monitor-human',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const graph=await (await request.get('/api/examples/brain-gym')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Monitor human'}}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-open').filter({hasText:'Monitor human'}).click();
    await expect(page.getByRole('tab',{name:'Monitor human',selected:true})).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Monitor Mode'}).click();
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.monitor-status')).toContainText('Waiting');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await expect(dock).toBeVisible();
    await editor.getByRole('button',{name:'Stop',exact:true}).first().click();
    await expect(editor.locator('.monitor-status')).toContainText('cancelled');
    f.setMode('error');
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.monitor-status')).toContainText('failed');
    await expect(dock.getByText('Execution failed')).toBeVisible();
  } finally {await f.close();}
});
