import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {HumanProfile,Provider,Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const r=await request.post('/api'+path,{headers:{origin},data});
  expect(r.ok(),await r.text()).toBeTruthy();return r.json();
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(w.definition.name);
  await library.locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
  return page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
}
async function runStatus(request:APIRequestContext,w:string,status:string,iteration?:number) {
  await expect.poll(async()=>{
    const runs=await (await request.get('/api/workflows/'+w+'/runs')).json() as Run[];
    const r=runs[0];
    return r?.status===status && (!iteration || r.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration));
  },{timeout:30000}).toBe(true);
}
test('private conversation disclosure and stopped or failed responses',async({page,request})=>{
  test.setTimeout(90000);
  const f=await fixture('stream',['A practical first step.','Check the assumptions.','Try a small prototype.'],300);
  let profileId:string|undefined;
  try {
    const p=await post(request,'/providers',{alias:'private-conversation-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as Provider;
    const profile=await post(request,'/knowledge/profiles',{name:'Fictional conversation profile'}) as HumanProfile;
    profileId=profile.id;
    const section=profile.sections[0]!;
    const saved=await request.put('/api/knowledge/profiles/'+profile.id,{headers:{origin},data:{
      revision:profile.revision,profile:{name:profile.name,sections:profile.sections.map(s=>s.id===section.id?
        {...s,content:'PRIVATE_CONVERSATION_TEST'}:s)}}});
    expect(saved.ok()).toBeTruthy();
    const graph=await (await request.get('/api/examples/multichat')).json() as Workflow;
    graph.nodes.push({id:'personal',type:'core.human-profile',version:'1.0.0',label:'Private source',position:{x:0,y:0},
      config:{profileId:profile.id,sectionId:section.id,allowPrivate:true}});
    graph.edges.push({id:'personal-edge',source:'personal',sourcePort:'context',target:'model-engineer',targetPort:'context',enabled:true,order:0});
    const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
    const binding=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId:p.id}});
    expect(binding.ok()).toBeTruthy();
    const view=await open(page,w);
    const human=()=>view.getByRole('region',{name:'Human interaction'});
    await view.getByRole('button',{name:'Run workflow'}).click();
    await expect(human()).toBeVisible();
    await human().getByRole('textbox',{name:'Message'}).fill('How should the team start?');
    await human().getByRole('button',{name:'Send'}).click();
    await runStatus(request,w.id,'waiting_for_human',2);
    await expect(view.getByText('Private conversation · reveal')).toBeVisible();
    await expect(view.locator('.conversation-rounds')).toBeHidden();
    await view.getByText('Private conversation · reveal').click();
    await expect(view.locator('.conversation-rounds')).toBeVisible();
    expect(JSON.stringify(f.requests[0]!.body)).toContain('PRIVATE_CONVERSATION_TEST');
    expect(JSON.stringify(f.requests[1]!.body)).not.toContain('PRIVATE_CONVERSATION_TEST');
    f.setMode('slow');
    await human().getByRole('textbox',{name:'Message'}).fill('What should we measure next?');
    await human().getByRole('button',{name:'Send'}).click();
    await expect(view.getByText('Private stream · reveal').first()).toBeVisible();
    await view.getByText('Private stream · reveal').first().click();
    await expect(view.getByText('Streaming · uncommitted').first()).toBeVisible();
    await human().getByRole('textbox',{name:'Message'}).fill('Draft while generating');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
    await expect(human().getByRole('textbox',{name:'Message'})).toHaveValue('Draft while generating');
    await view.getByText('Private conversation · reveal').click();
    await view.getByRole('button',{name:'Stop run'}).click();
    await runStatus(request,w.id,'cancelled');
    await expect(view.getByRole('status')).toContainText('Stopped');
    await expect(view.getByRole('region',{name:'Round 2'})).toContainText('Stopped');
    f.setMode('error');
    await view.getByRole('button',{name:'Run workflow'}).click();
    await expect(human()).toBeVisible();
    await human().getByRole('textbox',{name:'Message'}).fill('Try the next experiment.');
    await human().getByRole('button',{name:'Send'}).click();
    await runStatus(request,w.id,'failed');
    await expect(view.getByRole('status')).toContainText('Failed');
    await expect(view.getByRole('region',{name:'Round 1'})).toContainText('Failed');
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
    const previous=runs.find(r=>r.status==='cancelled')!;
    await view.getByLabel('Conversation session').selectOption(previous.id);
    await expect(view.getByRole('status')).toContainText('Stopped');
    await view.getByRole('button',{name:'Back to graph'}).click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
    await expect(view.getByLabel('Conversation session')).toHaveValue(previous.id);
  } finally {
    try {
      if(profileId) {
        const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
        const profile=profiles.find(p=>p.id===profileId);
        if(profile) {
          const removed=await request.delete('/api/knowledge/profiles/'+profile.id,{headers:{origin},data:{revision:profile.revision}});
          expect(removed.ok(),await removed.text()).toBeTruthy();
        }
      }
    } finally {await f.close();}
  }
});
