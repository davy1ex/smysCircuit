import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import type {HumanProfile,Provider,Run,WorkflowRecord} from '@circuits/contracts';

test('production Context Usage Laboratory exposes recorded composition in Results and Node Focus',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('json');
  const headers={origin:'http://127.0.0.1:4399'};
  let profileId:string|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'Context fixture',endpoint:f.endpoint,model:'fixture',stream:false,
      runtimeLimits:{contextWindowTokens:32}}})).json() as Provider;
    const w=await (await request.post('/api/workflow-templates/context-usage-laboratory/instantiate',{headers,data:{}})).json() as WorkflowRecord;
    profileId=String(w.definition.nodes.find(n=>n.id==='knowledge')!.config.profileId);
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-row[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
    await expect(page.getByRole('tab',{name:w.definition.name,selected:true,exact:true})).toBeVisible();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[]).filter(r=>r.status==='succeeded').length).toBe(1);
    await page.getByRole('button',{name:'Toggle operator dock'}).click();
    const dock=page.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.getByLabel('Component filter').selectOption('inference');
    await dock.getByText('With Knowledge',{exact:true}).click();
    await dock.getByText('Context breakdown',{exact:true}).click();
    await expect(dock.getByText(/Estimated input and configured reserve exceed/)).toBeVisible();
    await dock.getByText('Context breakdown',{exact:true}).scrollIntoViewIfNeeded();
    if(process.env.CAPTURE_C007_2) {
      mkdirSync('.data/c007-2',{recursive:true});
      await page.screenshot({path:'.data/c007-2/results.png'});
    }
    await dock.getByRole('button',{name:'Open Node Focus'}).click();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await focus.getByText('Context breakdown',{exact:true}).click();
    await expect(focus.getByText(/Provider input usage/)).toBeVisible();
    if(process.env.CAPTURE_C007_2) await page.screenshot({path:'.data/c007-2/node-focus.png'});
    expect(f.requests).toHaveLength(3);
  } finally {
    if(profileId) {
      const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
      const profile=profiles.find(p=>p.id===profileId);
      if(profile) await request.delete('/api/knowledge/profiles/'+profile.id,{headers,data:{revision:profile.revision}});
    }
    await f.close();
  }
});
