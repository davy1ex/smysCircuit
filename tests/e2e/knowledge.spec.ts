import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {openWorkflowActions} from './helpers.ts';
import type {Provider,Run,WorkflowRecord,HumanProfile} from '@circuits/contracts';

const headers={origin:'http://127.0.0.1:4399'};
const editor=(page:Page)=>page.locator('.document-editor.visible');
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0041) {
    mkdirSync('docs/images/knowledge',{recursive:true});
    await page.screenshot({path:'docs/images/knowledge/'+name+'.png'});
  }
}
async function openDemo(page:Page,label:string) {
  await page.getByRole('button',{name:'New',exact:true}).click();
  await page.getByRole('button',{name:label+' example',exact:true}).click();
  await expect(page.getByRole('tab',{name:label,selected:true,exact:true})).toBeVisible();
  await editor(page).getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(500);
}
test('knowledge workspace persists sections and refreshes explicit file copies',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Knowledge',exact:true}).click();
  let dialog=page.getByRole('dialog',{name:'Personal Knowledge'});
  await dialog.getByLabel('New profile name').fill('Fictional browser profile');
  await dialog.getByRole('button',{name:'Create profile'}).click();
  await expect(dialog.getByText('Saved · r1')).toBeVisible();
  await dialog.getByRole('button',{name:'Add section'}).click();
  await dialog.getByLabel('Section name').fill('Field research');
  await dialog.getByRole('textbox',{name:'Section content'}).fill('Fictional long notes.\n'.repeat(100));
  await dialog.getByRole('button',{name:'Move up'}).click();
  await dialog.getByRole('button',{name:'Save changes'}).click();
  await expect(dialog.getByText('Saved · r2')).toBeVisible();
  await shot(page,'workspace-laptop');
  await page.setViewportSize({width:1920,height:1080});
  await shot(page,'workspace-desktop');
  await dialog.getByRole('button',{name:'Expand Section content'}).click();
  await expect(page.getByRole('dialog',{name:'Section content'})).toBeVisible();
  await page.getByRole('button',{name:'Close expanded view'}).last().click();
  await dialog.locator('input[type=file]').last().setInputFiles({name:'fictional-notes.md',mimeType:'text/markdown',buffer:Buffer.from('# Fictional notes')});
  await expect(dialog.getByText('# Fictional notes')).toBeVisible();
  await dialog.locator('input[type=file]').last().setInputFiles({name:'fictional-notes.md',mimeType:'text/markdown',buffer:Buffer.from('# Refreshed notes')});
  await expect(dialog.getByText('# Refreshed notes')).toBeVisible();
  await dialog.getByRole('button',{name:'Close expanded view'}).click();
  await page.reload();
  await page.getByRole('button',{name:'Knowledge',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Personal Knowledge'});
  await dialog.getByRole('button',{name:/Fictional browser profile/}).click();
  await dialog.getByRole('button',{name:'Field research'}).click();
  await expect(dialog.getByRole('textbox',{name:'Section content'})).toHaveValue(/Fictional long notes/);
  page.once('dialog',d=>void d.accept());
  await dialog.getByRole('button',{name:'Delete section'}).click();
  await dialog.getByRole('button',{name:'Save changes'}).click();
  await expect(dialog.getByText('Saved · r3')).toBeVisible();
});
test('portable knowledge demonstrations expose independent sources and recorded requests',async({page,request})=>{
  const f=await fixture('json');
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'knowledge-browser',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.goto('/');
    await openDemo(page,'Personal Context Laboratory');
    const tab=page.getByRole('tab',{name:'Personal Context Laboratory',selected:true});
    await expect(tab).toBeVisible();
    const workflows=await (await request.get('/api/workflows')).json() as WorkflowRecord[];
    const w=workflows.find(w=>w.definition.name==='Personal Context Laboratory')!;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.reload();
    await expect(tab).toBeVisible();
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await shot(page,'laboratory-laptop');
    const card=editor(page).locator('.react-flow__node[data-id="occupation"]');
    await card.locator('.node-header strong').dblclick();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await expect(focus).toBeVisible();
    await expect(focus.getByLabel('Section')).toHaveValue('occupation');
    await focus.getByText(/Preview selected content/).click();
    await shot(page,'profile-source');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    // Plan a remote destination without ever sending a request to it.
    const remote=await (await request.post('/api/providers',{headers,data:{alias:'knowledge-remote-plan',
      endpoint:'https://example.com/v1',model:'fixture',stream:false,trustEndpoint:true}})).json() as Provider;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:remote.id}});
    await page.route('**/api/workflows/'+w.id+'/runs',route=>route.request().method()==='POST'?route.abort():route.continue());
    await page.reload();await expect(tab).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const consent=page.getByRole('dialog',{name:'Authorize private context transfer'});
    await expect(consent).toContainText('Fictional Morgan Vale');
    await shot(page,'private-transfer-review');
    await consent.getByRole('button',{name:'Cancel run'}).click();
    expect(f.requests).toHaveLength(0);
    await page.unroute('**/api/workflows/'+w.id+'/runs');
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.reload();await expect(tab).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(2);
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id+'/runs')).json()) as Run[])[0]?.status).toBe('succeeded');
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    const run=runs[0]!;
    expect(f.requests.filter(r=>JSON.stringify(r.body).includes('additionalContext'))).toHaveLength(1);
    expect(run.attempts.find(a=>a.nodeId==='inspect')?.outputs?.text).toBeTruthy();
    if(process.env.CAPTURE_C0041) writeFileSync('docs/images/knowledge/fixture-requests.json',JSON.stringify({
      note:'Deterministic loopback fixture requests. No live model was called.',
      requests:f.requests.map(r=>r.body)
    },null,2));
    for(const id of ['baseline','personal']) {
      await editor(page).getByRole('button',{name:'Fit View'}).click();
      await page.waitForTimeout(500);
      await editor(page).locator('.react-flow__node[data-id="'+id+'"] .node-header strong').dblclick();
      const modelFocus=page.getByRole('dialog',{name:/Node Focus/});
      await modelFocus.getByText('Actual provider request').click();
      await modelFocus.locator('.focus-pane').first().evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await shot(page,'request-'+id);
      await modelFocus.getByRole('button',{name:'Close expanded view'}).click();
    }
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await editor(page).locator('.react-flow__node[data-id="inspect"] .node-header strong').dblclick();
    const inspection=page.getByRole('dialog',{name:/Node Focus/});
    await expect(inspection).toContainText('Fictional Morgan Vale');
    await inspection.getByText('Private output · reveal').click();
    await shot(page,'resolved-context');
    await inspection.getByRole('button',{name:'Close expanded view'}).click();
    await openWorkflowActions(page);
    await editor(page).getByRole('button',{name:'Export',exact:true}).click();
    const exporting=page.getByRole('dialog',{name:'Export workflow'});
    await exporting.getByText('Preview JSON').click();
    await shot(page,'workflow-export');
    await exporting.getByRole('button',{name:'Cancel'}).click();
    const dock=page.getByRole('button',{name:'Toggle operator dock'});
    if(await dock.getAttribute('aria-pressed')==='true') await dock.click();
    await page.setViewportSize({width:1920,height:1080});
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    await shot(page,'laboratory-desktop');
    await openDemo(page,'Digital Conscience');await shot(page,'digital-conscience');
    await openDemo(page,'Writing Style Context');await shot(page,'writing-style');
    await editor(page).locator('.react-flow__node[data-id="file"] .node-header strong').dblclick();
    await expect(page.getByRole('dialog',{name:/Node Focus/}).getByLabel('File')).toBeVisible();
    await page.getByRole('dialog',{name:/Node Focus/}).getByText(/Preview selected content/).click();
    await shot(page,'file-source');
    await page.getByRole('dialog',{name:/Node Focus/}).getByRole('button',{name:'Close expanded view'}).click();
    await page.getByRole('tab',{name:'Personal Context Laboratory',exact:true}).click();
    const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
    const profileId=w.definition.nodes.find(n=>n.id==='occupation')!.config.profileId;
    const profile=profiles.find(p=>p.id===profileId)!;
    await request.delete('/api/knowledge/profiles/'+profile.id,{headers,data:{revision:profile.revision}});
    await editor(page).locator('.react-flow__node[data-id="occupation"] .node-header strong').dblclick();
    await expect(page.getByRole('dialog',{name:/Node Focus/})).toContainText('Resource unavailable');
    await shot(page,'missing-resource');
  } finally {await f.close();}
});
