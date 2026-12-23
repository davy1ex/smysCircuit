import {test,expect} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {productionServer} from './helpers/production-server.ts';
import {openWorkflowGuide} from './helpers/library.ts';
import {toolProvider} from '../fixtures/tool-provider.ts';

test('Researcher opens inert and runs from the canvas with explicit access',async({browser,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(true);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  const model=await toolProvider([{name:'web_search',args:{query:'thinking practice',domain:''}},
    {name:'inspect_sources',args:{index:1}},'Practice evidence [source](https://www.reddit.com/r/learning/comments/example)']);
  const page=await browser.newPage({baseURL:server.origin,viewport:{width:1440,height:900}});
  try {
    await api.put('/api/research/provider',{data:{key:'fixture-key',trustEndpoint:true}});
    const provider=await (await api.post('/api/providers',{data:{alias:'Research fixture',dialect:'lm-studio',endpoint:model.endpoint,model:'fixture',stream:false}})).json() as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await page.getByRole('button',{name:'Inspect Researcher',exact:true}).click();
    await page.getByRole('button',{name:'Use template'}).click();
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(provider.id);
    await expect(editor.getByRole('button',{name:'Conversation',exact:true})).toHaveCount(0);
    const workflows=await (await api.get('/api/workflows')).json() as {id:string;name:string}[];
    const list=await (await api.get('/api/workflows')).json() as WorkflowRecord[];
    const w=list.find(x=>x.definition.name.startsWith('Researcher')) ?? workflows.find(x=>x.name==='Researcher');
    if(!w) throw new Error('Missing workflow');
    const id=w.id;
    expect(await (await api.get('/api/workflows/'+id+'/runs')).json()).toHaveLength(0);
    expect(model.requests).toHaveLength(0);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    const consent=page.getByRole('dialog',{name:'Authorize research access'});
    await consent.getByRole('button',{name:'Cancel run'}).click();
    expect(model.requests).toHaveLength(0);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await consent.getByRole('button',{name:'Authorize and run'}).click();
    await expect.poll(async()=>((await (await api.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status).toBe('succeeded');
    const run=((await (await api.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]!;
    expect(run.webCalls).toEqual({search:1,read:1});
    expect(model.requests).toHaveLength(3);
    await expect(editor.getByRole('status').filter({hasText:'succeeded'}).first()).toBeVisible();
  } finally {await page.close();await api.dispose();await server.close();await model.close();}
});
