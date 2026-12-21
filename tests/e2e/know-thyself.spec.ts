import {expectActiveWorkflow,expectActiveWorkflowId} from './helpers/workflow-navigation.ts';
import {createNamedCircuit} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import type {HumanProfile,Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
const headers={origin:'http://127.0.0.1:4399'};
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0042) {
    mkdirSync('docs/images/know-thyself',{recursive:true});
    await page.screenshot({path:'docs/images/know-thyself/'+name+'.png'});
  }
}
test('Know Thyself opens from Knowledge, reviews edits and saves reusable sections',async({page,request})=>{
  test.setTimeout(90000);page.setDefaultTimeout(10000);
  const responses=[
    {question:'Which goals are important to you?',feedback:'I recorded your work.',language:'English',done:false,changes:[
      {section:'Occupation',content:'Develops embedded hardware.',kind:'fact',evidence:'I develop embedded hardware.'},
      {section:'Principles',content:'Values local tools.',kind:'principle',evidence:'I prefer local tools.'}]},
    {question:'Would you like to add anything else?',feedback:'Your draft is ready to review.',language:'English',done:false,changes:[
      {section:'Goals',content:'Publish technical tutorials.',kind:'goal',evidence:'I want to publish tutorials.'}]}
  ];
  const f=await fixture('json',responses.map(r=>JSON.stringify(r)));
  let workflowId:string|undefined,profileId:string|undefined;
  try {
    const provider=await (await request.post('/api/providers',{headers,data:{alias:'know-thyself-browser',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.setViewportSize({width:1280,height:800});await page.goto('/');
    await page.getByRole('button',{name:'Knowledge',exact:true}).click();
    const library=page.getByRole('complementary',{name:'Knowledge library'});
    await library.getByRole('button',{name:'Profile',exact:true}).click();
    const create=page.getByRole('dialog',{name:'Create profile'});
    await create.getByLabel('Name').fill('Fictional interview profile');
    await create.getByRole('button',{name:'Create',exact:true}).click();
    const profile=page.getByRole('dialog',{name:'Profile · Fictional interview profile'});
    await profile.getByRole('button',{name:'Close expanded view'}).click();
    await library.getByRole('button',{name:'Start interview',exact:true}).click();
    const start=page.getByRole('dialog',{name:/Know Thyself/});
    await expect(start).toBeVisible();await shot(page,'01-start');
    await start.getByLabel('Inference provider').selectOption(provider.id);
    const created=page.waitForResponse(r=>r.url().endsWith('/api/workflows') && r.request().method()==='POST');
    await start.getByRole('button',{name:'Open interview circuit'}).click();
    const w=await (await created).json() as WorkflowRecord;workflowId=w.id;
    profileId=String(w.definition.nodes.find(n=>n.type==='core.profile-snapshot')!.config.profileId);
    expect((await (await request.get('/api/workflows/'+w.id+'/provider-bindings')).json() as Record<string,string>)['demo-model']).toBe(provider.id);
    await page.reload();
    const editor=page.locator('.document-editor.visible');
    await expect(page.locator('.workspace-heading > strong')).toHaveText(/Know Thyself/);
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);await shot(page,'02-overview');
    await page.setViewportSize({width:1920,height:1080});await editor.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);await shot(page,'02-desktop-overview');await page.setViewportSize({width:1280,height:800});
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    const human=dock.getByRole('region',{name:'Human interaction'});
    await expect(human).toContainText('How would you describe yourself');await shot(page,'03-initial');
    await human.getByRole('textbox',{name:'Your response'}).fill('I develop embedded hardware. I prefer local tools.');
    await human.getByRole('button',{name:'Continue',exact:true}).click();
    await expect(human).toContainText('Which goals are important');await shot(page,'04-follow-up');
    await human.getByText('Relevant information').click();
    await expect(human).toContainText('Collected draft');await shot(page,'05-draft');
    await human.getByRole('textbox',{name:'Your response'}).fill('I want to publish tutorials.');
    await human.getByRole('button',{name:'Continue',exact:true}).click();
    await expect(human).toContainText('Would you like to add anything else');
    await human.getByRole('button',{name:'Review & Finish'}).click();
    const review=dock.getByRole('region',{name:'Profile change review'});
    await expect(review).toBeVisible();await shot(page,'06-review');
    const occupation=review.locator('.profile-review-section').filter({hasText:'Occupation'});
    await occupation.getByRole('button',{name:'Reveal private section'}).click();
    await occupation.getByRole('textbox',{name:'Proposed Occupation'}).fill('Develops embedded hardware and firmware.');
    await review.locator('.profile-review-section').filter({hasText:'Principles'}).getByRole('checkbox').uncheck();
    await review.locator('.profile-review-section').filter({hasText:'Goals'}).getByRole('button',{name:'Reveal private section'}).click();
    await shot(page,'07-edit');
    await review.getByRole('button',{name:'Approve selected changes'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    await expect(editor.getByRole('button',{name:'Open Profile'})).toBeVisible();await shot(page,'08-saved');
    await editor.getByRole('button',{name:'Open Profile'}).click();
    await expect(profile.getByRole('heading',{name:'Profile overview'})).toBeVisible();await shot(page,'09-profile');
    await profile.getByRole('button',{name:'Update through interview'}).click();
    await expect(page.getByRole('dialog',{name:/Know Thyself/}).getByLabel('Interview mode')).toHaveValue('update');
    await shot(page,'10-update-setup');
    const updateSetup=page.getByRole('dialog',{name:/Know Thyself/});
    await updateSetup.getByLabel('Inference provider').selectOption(provider.id);
    await updateSetup.getByLabel('Include private sections in this interview').check();
    const updateCreated=page.waitForResponse(r=>r.url().endsWith('/api/workflows') && r.request().method()==='POST');
    await updateSetup.getByRole('button',{name:'Open interview circuit'}).click();
    const updateWorkflow=await (await updateCreated).json() as WorkflowRecord;workflowId=updateWorkflow.id;
    await expectActiveWorkflowId(page,updateWorkflow.id);
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    const libraryView=page.getByRole('region',{name:'Workflow library'});
    await libraryView.getByLabel('Search workspace').fill('Know Thyself');
    await expect(libraryView.locator('.platform-card')).toHaveCount(2);
    await libraryView.locator('[data-workflow-id='+JSON.stringify(updateWorkflow.id)+']').getByRole('button',{name:updateWorkflow.definition.name,exact:true}).click();
    const updateEditor=page.locator('.document-editor.visible');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const updateDock=page.getByRole('complementary',{name:'Operator dock'});
    await expect(updateDock.getByRole('region',{name:'Human interaction'})).toContainText('What has changed');
    await shot(page,'10-update');
    await page.getByRole('button',{name:'Stop',exact:true}).first().click();
    await expect(updateEditor.locator('.run-state')).toContainText('cancelled');
    await createNamedCircuit(page,'Fictional reuse circuit');
    await expectActiveWorkflow(page,'Fictional reuse circuit');
    await page.getByRole('button',{name:'Knowledge',exact:true}).click();
    const reuseLibrary=page.getByRole('complementary',{name:'Knowledge library'});
    const card=reuseLibrary.locator('.knowledge-card').filter({hasText:'Fictional interview profile'});
    await card.getByRole('button',{name:'▸ Sections'}).click();
    const section=card.locator('.knowledge-section-row').filter({hasText:'Occupation'});
    const reuseEditor=page.locator('.document-editor.visible');
    await section.dragTo(reuseEditor.locator('.canvas'),{targetPosition:{x:650,y:400}});
    await expect(reuseEditor.locator('.react-flow__node').filter({hasText:'Human Profile'})).toHaveCount(1);
    await shot(page,'11-reuse');
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    expect(runs[0]?.status).toBe('succeeded');expect(f.requests).toHaveLength(2);
  } finally {
    if(workflowId) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    if(profileId) {
      const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
      const p=profiles.find(p=>p.id===profileId);
      if(p) await request.delete('/api/knowledge/profiles/'+p.id,{headers,data:{revision:p.revision}});
    }
    await f.close();
  }
});
