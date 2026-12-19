import {test,expect} from '@playwright/test';
import type {Provider,Run,RunPlan,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('editing Brain Gym model bindings autosaves while another circuit waits',async({page,request})=>{
  page.setDefaultTimeout(8000);
  const headers={origin:'http://127.0.0.1:4399'};
  const f=await fixture('json',['A proposed task.']);
  let active:Run|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'binding-wait-ui',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    async function example(id:string) {
      const graph=await (await request.get('/api/examples/'+id)).json();
      const r=await request.post('/api/workflows',{headers,data:{graph}});
      expect(r.ok()).toBeTruthy();return await r.json() as WorkflowRecord;
    }
    const waiting=await example('human-interlock');
    expect((await request.put('/api/workflows/'+waiting.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}})).ok()).toBeTruthy();
    const plan=await (await request.post('/api/workflows/'+waiting.id+'/plan',{headers,data:{}})).json() as RunPlan;
    active=await (await request.post('/api/workflows/'+waiting.id+'/runs',{headers,data:{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'non-sensitive'}})).json() as Run;
    await expect.poll(async()=> (await (await request.get('/api/runs/'+active!.id)).json() as Run).status).toBe('waiting_for_human');
    const brain=await example('brain-gym-v3');
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(brain.id)+'] .platform-card-title').click();
    const editor=page.locator('.document-editor.visible');
    await expect(editor).toBeVisible();
    const select=editor.locator('.react-flow__node[data-id="classify"]').getByLabel('Interpret free text provider');
    await select.selectOption(p.id);
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await expect(editor.getByRole('alert')).toHaveCount(0);
    const bindings=await (await request.get('/api/workflows/'+brain.id+'/provider-bindings')).json();
    expect(Object.values(bindings)).toContain(p.id);
    expect((await (await request.get('/api/execution/active')).json()).run.id).toBe(active.id);
    expect(f.requests).toHaveLength(1);
  } finally {
    try {
      if(active) {
        await request.post('/api/runs/'+active.id+'/cancel',{headers,data:{}});
        await expect.poll(async()=> (await (await request.get('/api/runs/'+active!.id)).json() as Run).status)
          .not.toMatch(/^(queued|running|waiting_for_human)$/);
      }
    } finally {await f.close();}
  }
});
