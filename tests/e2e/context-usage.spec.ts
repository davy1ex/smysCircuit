import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {fixture,fixtureUsage} from '../fixtures/provider.ts';
import type {HumanProfile,Provider,Run,WorkflowRecord} from '@circuits/contracts';

test('production Context Usage Laboratory exposes recorded composition in Results and Node Focus',async({page,request})=>{
  test.setTimeout(30000);page.setDefaultTimeout(5000);
  const f=await fixture('json',undefined,35,false,fixtureUsage);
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
    await page.getByRole('region',{name:'Workflow library'}).locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expectActiveWorkflow(page,w.definition.name);
    await page.locator('.document-editor.visible .react-flow__node[data-id="baseline"] .node-header').dblclick();
    const draft=page.getByRole('dialog',{name:/Node Focus/});
    await expect(draft.getByText(/draft context/i)).toBeVisible();
    await draft.getByRole('button',{name:'Close expanded view'}).click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[]).filter(r=>r.status==='succeeded').length).toBe(1);
    const dock=page.getByRole('complementary',{name:'Operator dock'});
    if(!await dock.isVisible()) await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.getByLabel('Component filter').selectOption('inference');
    await dock.getByRole('button',{name: /^With Knowledge/}).click();
    await dock.getByText('Context breakdown',{exact:true}).click();
    await expect(dock.getByText(/exceed the configured context window/)).toBeVisible();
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
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await request.put('/api/providers/'+p.id,{headers,data:{alias:p.alias,endpoint:f.endpoint,model:'fixture',stream:true,
      runtimeLimits:{requestDeadlineSeconds:60,streamInactivitySeconds:60}}});
    f.setMode('no-usage');
    await page.locator('.document-editor.visible').getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[]).filter(r=>r.status==='succeeded').length).toBe(2);
    if(!await dock.isVisible()) await page.getByRole('button',{name:'Toggle operator dock'}).click();
    await dock.getByRole('tab',{name:'Results'}).click();
    await dock.getByLabel('Component filter').selectOption('inference');
    await dock.getByRole('button',{name: /^With Knowledge/}).click();
    await expect(dock.getByText(/input tokens · local estimate/)).toBeVisible();
    const breakdown=dock.getByText('Context breakdown',{exact:true});
    if(await breakdown.locator('..').getAttribute('open')===null) await breakdown.click();
    await expect(dock.getByText('Configured model window · Unknown')).toBeVisible();
    await expect(dock.getByText('Provider input usage · Unknown')).toBeVisible();
  } finally {
    try { if(profileId) {
      const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
      const profile=profiles.find(p=>p.id===profileId);
      if(profile) await request.delete('/api/knowledge/profiles/'+profile.id,{headers,data:{revision:profile.revision}});
    } } finally {await f.close();}
  }
});
