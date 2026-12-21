import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {readFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

async function openWorkflow(page:Page,workflow:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(workflow.definition.name);
  await library.locator('[data-workflow-id='+JSON.stringify(workflow.id)+'] .platform-card-title').click();
  await expect(page.locator('.document-editor.visible .workspace-heading > strong')).toHaveText(workflow.definition.name);
}
async function runs(api:APIRequestContext,id:string) {
  return await (await api.get('/api/workflows/'+id+'/runs')).json() as Run[];
}

test('canvas Run and Human Interlock work without a Conversation view',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const model=await fixture('json',['Proposed task','Approved result']);
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Canvas fixture',endpoint:model.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=await (await api.get('/api/examples/human-interlock')).json();
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await page.goto(origin);await openWorkflow(page,w);
    const editor=page.locator('.document-editor.visible');
    await expect(editor.getByRole('button',{name:'Conversation',exact:true})).toHaveCount(0);
    expect(await runs(api,w.id)).toHaveLength(0);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>(await runs(api,w.id))[0]?.status).toBe('waiting_for_human');
    const human=editor.getByRole('region',{name:'Human interaction'});
    await expect(human).toBeVisible();
    await human.getByRole('button',{name:'Approve original'}).click();
    await expect.poll(async()=>(await runs(api,w.id))[0]?.status).toBe('succeeded');
    expect(model.requests).toHaveLength(2);
  } finally {await api.dispose();await server.close();await model.close();}
});

test('opening Conversation is inert and cancelled consent or planning errors preserve the draft',async({page,playwright})=>{
  test.setTimeout(90000);
  const server=await productionServer(true),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const model=await fixture('stream',['Fixture reply'],30);
  const executionRequests:string[]=[];
  page.on('request',r=>{
    if(r.method()==='POST' && /\/api\/(?:workflows\/[^/]+\/(?:plan|runs)|workflows\/[^/]+\/runs\/[^/]+\/interactions\/)/.test(r.url()))
      executionRequests.push(r.url());
  });
  try {
    await api.put('/api/research/provider',{data:{key:'fixture-key',trustEndpoint:true}});
    const p=await (await api.post('/api/providers',{data:{alias:'View fixture',endpoint:model.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=JSON.parse(readFileSync('examples/workflows/32-chat-with-search.json','utf8'));
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await page.goto(origin);await openChatPipeline(page,w.id);
    const created=page.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/api/chats');
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'New chat'}).click();
    const chatRecord=await (await created).json() as WorkflowRecord;
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const input=chat.getByRole('textbox',{name:'Message'});
    await input.fill('Keep this draft');
    await chat.getByRole('button',{name:'Back to graph'}).click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
    await expect(input).toHaveValue('Keep this draft');
    expect(executionRequests).toHaveLength(0);expect(model.requests).toHaveLength(0);
    await chat.getByLabel('Web research').check();
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    const consent=page.getByRole('dialog',{name:'Authorize research access'});
    await expect(consent).toBeVisible();
    await consent.getByRole('button',{name:'Cancel run'}).click();
    await expect(consent).toBeHidden();
    await expect(input).toHaveValue('Keep this draft');
    expect(await runs(api,chatRecord.id)).toHaveLength(0);expect(model.requests).toHaveLength(0);
    await chat.getByLabel('Web research').uncheck();
    await page.route('**/api/workflows/*/plan',route=>route.fulfill({status:503,json:{message:'Fixture planning failure'}}));
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('Fixture planning failure')).toBeVisible();
    await expect(input).toHaveValue('Keep this draft');
    expect(await runs(api,chatRecord.id)).toHaveLength(0);
    await page.unroute('**/api/workflows/*/plan');
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('Fixture reply',{exact:true})).toBeVisible({timeout:15000});
    expect(model.requests).toHaveLength(1);
  } finally {await api.dispose();await server.close();await model.close();}
});
