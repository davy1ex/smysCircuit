import {test,expect} from '@playwright/test';
import {productionServer} from './helpers/production-server.ts';
import {openWorkflowGuide} from './helpers/library.ts';
import {fixture} from '../fixtures/provider.ts';
import type {Provider} from '@circuits/contracts';

test('model research template exposes graph tools and compact controls',async({browser,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(true);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  const page=await browser.newPage({baseURL:server.origin,viewport:{width:1280,height:800}});
  try {
    await api.put('/api/research/provider',{data:{key:'fixture-key',trustEndpoint:true}});
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:'Inspect Model-Driven Research'}).click();
    await page.getByRole('button',{name:'Use template'}).click();
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await expect(editor.getByText('Web Search',{exact:true}).first()).toBeVisible();
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await chat.getByText('Research · Manual only',{exact:true}).click();
    await chat.getByLabel('Research mode').selectOption('manual');
    await chat.getByLabel('Search query').fill('SMYS');
    await chat.getByLabel('Domain',{exact:true}).fill('reddit.com');
    await expect(chat.getByText(/tool calling|Tool calling/)).toBeVisible();
    await expect(chat.getByLabel('Search query')).toHaveValue('SMYS');
  } finally {await page.close();await api.dispose();await server.close();}
});

test('legacy chat can create an independent model-driven copy',async({browser,playwright})=>{
  const server=await productionServer(true);
  const page=await browser.newPage({baseURL:server.origin,viewport:{width:1280,height:800}});
  const model=await fixture('json',['Copied graph responds.'],0);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    const provider=await (await api.post('/api/providers',{data:{alias:'copy fixture',endpoint:model.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:'Inspect Chat with Search'}).click();
    await page.getByRole('button',{name:'Use template'}).click();
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(provider.id);
    await editor.getByLabel('Workflow actions').click();
    await editor.getByRole('button',{name:'Create model-driven research copy'}).click();
    await expect(editor.getByText('Model Research Follow-up',{exact:true}).first()).toBeVisible();
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await expect(chat).toBeVisible();
    await chat.getByRole('textbox',{name:'Message'}).fill('Hello');
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('Copied graph responds.')).toBeVisible();
    expect(model.requests).toHaveLength(1);
  } finally {await page.close();await api.dispose();await server.close();await model.close();}
});
