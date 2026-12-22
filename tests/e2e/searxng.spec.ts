import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import type {Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openWorkflowGuide} from './helpers/library.ts';
import {useTemplate} from './helpers/library.ts';

test('configure SearXNG, verify JSON and search from chat',async({browser,playwright})=>{
  test.setTimeout(60000);
  let disabled=true;
  const upstream=createServer((req,res)=>{
    if(disabled) {res.writeHead(403).end();return;}
    if(!new URL(req.url!,'http://127.0.0.1').searchParams.has('q')) {
      res.writeHead(400,{'content-type':'application/json'}).end(JSON.stringify({error:'No query'}));return;
    }
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({results:[{title:'Local test source',url:'https://127.0.0.1/source',content:'Fixture snippet'}]}));
  });
  await new Promise<void>(r=>upstream.listen(0,'127.0.0.1',r));
  const endpoint='http://127.0.0.1:'+(upstream.address() as AddressInfo).port;
  const server=await productionServer();
  const model=await fixture('json',['Evidence https://127.0.0.1/source'],0);
  const request=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  const context=await browser.newContext({baseURL:server.origin});
  const page=await context.newPage();page.setDefaultTimeout(10000);
  try {
    const p=await (await request.post('/api/providers',{data:{alias:'fixture',endpoint:model.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.goto('/');
    let releaseSettings!:()=>void;
    const settingsReady=new Promise<void>(resolve=>{releaseSettings=resolve;});
    await page.route('**/api/research/provider',async route=>{
      if(route.request().method()==='GET') await settingsReady;
      await route.continue();
    });
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await expect(settings.getByText('Loading search settings…')).toBeVisible();
    await expect(settings.getByLabel('Search provider',{exact:true})).toHaveCount(0);
    releaseSettings();
    await settings.getByLabel('Search provider',{exact:true}).selectOption('searxng');
    await settings.getByLabel('Base URL',{exact:true}).fill(endpoint);
    await settings.getByLabel('Trust this SearXNG endpoint for search').check();
    await settings.getByRole('button',{name:'Save SearXNG settings'}).click();
    await settings.getByRole('region',{name:'Search providers'}).getByRole('button',{name:'Test connection'}).click();
    await expect(settings.getByText(/SearXNG rejected JSON access/).first()).toBeVisible();
    disabled=false;
    await settings.getByRole('region',{name:'Search providers'}).getByRole('button',{name:'Test connection'}).click();
    await expect(settings.getByText('JSON API · available')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Chat with Search');
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(p.id);
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await chat.getByRole('textbox',{name:'Message'}).fill('Find evidence');
    await chat.getByLabel('Web research').check();
    await chat.getByText('Search settings',{exact:true}).click();
    await chat.getByLabel('Chat search provider').selectOption('searxng');
    await expect(chat.getByText('Destination · '+endpoint)).toBeVisible();
    disabled=true;
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    const consent=page.getByRole('dialog',{name:'Authorize research access'});
    await expect(consent.getByText(new RegExp(endpoint.replaceAll('.','\\.')))).toBeVisible();
    await consent.getByRole('button',{name:'Authorize and run'}).click();
    await expect(chat.getByText(/SearXNG rejected JSON access/)).toBeVisible();
    await expect(chat.getByRole('textbox',{name:'Message'})).toHaveValue('Find evidence');
    disabled=false;
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await consent.getByRole('button',{name:'Authorize and run'}).click();
    await chat.getByRole('button',{name:'Research',exact:true}).click();
    const viewer=page.getByRole('dialog',{name:'Research Viewer'});
    await expect(viewer.getByRole('link',{name:'Local test source'})).toBeVisible();
    await expect(viewer.getByText(/SearXNG ·/)).toBeVisible();
    await server.stop();await server.start();
    const restored=await (await request.get('/api/research/provider')).json();
    expect(restored.provider).toBe('searxng');expect(restored.searxng.jsonStatus).toBe('available');
  } finally {
    await context.close();await request.dispose();await server.close();await model.close();
    upstream.closeAllConnections();await new Promise<void>(r=>upstream.close(()=>r()));
  }
});
