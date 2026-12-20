import {test,expect} from '@playwright/test';
import type {Provider,Run} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openWorkflowGuide} from './helpers/library.ts';
import {mkdirSync} from 'node:fs';

test('chat research opens recorded source evidence',async({browser,playwright})=>{
  test.setTimeout(120000);
  const server=await productionServer(true);
  const model=await fixture('json',['Practice requires feedback. https://www.reddit.com/r/learning/comments/example'],0);
  const request=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  if(process.env.CAPTURE_C008) mkdirSync('.data/c008-1',{recursive:true});
  const context=await browser.newContext({baseURL:server.origin,...(process.env.CAPTURE_C008?{recordVideo:{dir:'.data/c008-1'}}:{})});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  try {
    await request.put('/api/research/provider',{data:{key:'fixture-key',trustEndpoint:true}});
    const p=await (await request.post('/api/providers',{data:{alias:'research-fixture',endpoint:model.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:'Inspect Chat with Search'}).click();
    await page.getByRole('button',{name:'Use template'}).click();
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(p.id);
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await chat.getByRole('textbox',{name:'Message'}).fill('Search Reddit for thinking discussions over the last two years');
    await chat.getByLabel('Web research').check();
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    const consent=page.getByRole('dialog',{name:'Authorize research access'});
    await expect(consent).toBeVisible();
    await consent.getByRole('button',{name:'Authorize and run'}).click();
    await expect(chat.getByRole('button',{name:'Research',exact:true})).toBeVisible({timeout:15000});
    await chat.getByRole('button',{name:'Research',exact:true}).click();
    const viewer=page.getByRole('dialog',{name:'Research Viewer'});
    await expect(viewer).toBeVisible();
    await expect(viewer.getByRole('link',{name:'Thinking discussion'})).toHaveAttribute('href','https://www.reddit.com/r/learning/comments/example');
    await expect(viewer.getByText('HTTP 403')).toBeVisible();
    await viewer.getByText('Read page text').click();
    await expect(viewer.getByText('Practice discussions describe feedback and deliberate reflection.')).toBeVisible();
    await expect(viewer.getByText(/Included in model request/).first()).toBeVisible();
    const runs=await (await request.get('/api/workflows')).json() as {id:string}[];
    const history=await (await request.get('/api/workflows/'+runs.at(-1)!.id+'/runs')).json() as Run[];
    expect(history[0]?.status).toBe('succeeded');
  } finally {await context.close();await request.dispose();await server.close();await model.close();}
});
