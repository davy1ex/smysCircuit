import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import type {Provider,Run,Workflow,WorkflowRecord} from '@circuits/contracts';

test('Results shows recorded call and workflow metrics',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('stream',undefined,60,true);
  const headers={origin:'http://127.0.0.1:4399'};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'Metrics fixture',endpoint:f.endpoint,model:'fixture',stream:true,dialect:'openai',
      price:{inputPerMillion:2,outputPerMillion:8,currency:'USD',source:'Fixture tariff'}}})).json() as Provider;
    const graph=await (await request.get('/api/examples/temperature-bench')).json() as Workflow;
    graph.name='Inference metrics fixture';
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expectActiveWorkflow(page,w.definition.name);
    await page.locator('.document-editor.visible').getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[]).filter(r=>r.status==='succeeded').length).toBe(1);
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    const dock=page.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.getByLabel('Component filter').selectOption('inference');
    await expect(dock.getByRole('region',{name:'Inference metrics'})).toBeVisible();
    await dock.getByText('Call metrics',{exact:true}).click();
    await expect(dock.getByText('fixture-revision',{exact:true})).toBeVisible();
    await dock.getByText(/Workflow inference · 3 calls/).click();
    await expect(dock.getByText(/Estimated cost/)).toBeVisible();
    await dock.getByRole('button',{name:'Open Node Focus'}).click();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await expect(focus.getByRole('region',{name:'Inference metrics'})).toBeVisible();
    await focus.getByText('Call metrics',{exact:true}).click();
    await expect(focus.getByText('fixture-revision',{exact:true})).toBeVisible();
    if(process.env.CAPTURE_C007) await page.screenshot({path:'.data/c007/node-focus.png'});
    expect(f.requests).toHaveLength(3);
    if(process.env.CAPTURE_C007) {
      mkdirSync('.data/c007',{recursive:true});
      await page.screenshot({path:'.data/c007/results.png'});
    }
  } finally {await f.close();}
});
