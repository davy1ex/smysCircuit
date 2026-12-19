import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import {readFileSync} from 'node:fs';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

test('pinned versions, concurrent edits and restoration in two conversations',async({page,context,playwright})=>{
  test.setTimeout(90000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['Alpha answer','Beta answer'],10);
  const second=await context.newPage();
  const surface=(p:Page)=>p.locator('.document-editor.visible .conversation-surface');
  async function open(p:Page,workflowId:string,name:string) {
    await p.goto(origin);await openChatPipeline(p,workflowId);
    await p.getByRole('dialog',{name:'Chats'}).getByRole('button',{name,exact:true}).click();
  }
  async function attach(p:Page,version:number) {
    await surface(p).getByRole('button',{name:'Artifacts',exact:true}).click();
    const d=p.getByRole('dialog',{name:'Markdown artifacts'});
    await d.getByRole('button',{name:'Attach version '+version,exact:true}).click();
    await expect(d).toBeHidden();
  }
  async function edit(p:Page) {
    await surface(p).getByRole('button',{name:'Artifacts',exact:true}).click();
    await p.getByRole('button',{name:/Video outline · v/}).click();
    await p.getByRole('button',{name:'Edit document'}).click();
    return p.getByRole('dialog',{name:'Review artifact changes'});
  }
  async function send(p:Page,text:string,answer:string) {
    await surface(p).getByRole('textbox',{name:'Message'}).fill(text);
    await surface(p).getByRole('button',{name:'Send',exact:true}).click();
    await expect(surface(p).getByText(answer,{exact:true})).toBeVisible();
  }
  async function versions(request:APIRequestContext,id:string) {
    return await (await request.get('/api/markdown-artifacts/'+id+'/versions')).json() as {revision:number;content:string;name:string}[];
  }
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    graph.name='Version acceptance';
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await api.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{data:{providerId:p.id}});
    await api.post('/api/chats',{data:{workflowId:w.id,name:'Alpha'}});
    await api.post('/api/chats',{data:{workflowId:w.id,name:'Beta'}});
    const doc=await (await api.post('/api/markdown-artifacts',{data:{name:'Video outline',content:'# Outline\n\nOriginal opening',sensitivity:'normal'}})).json();
    await open(page,w.id,'Alpha');await open(second,w.id,'Beta');
    await attach(page,1);await attach(second,1);
    const review=await edit(second);
    await review.getByRole('textbox',{name:'Artifact title'}).fill('Video outline');
    await review.getByRole('textbox',{name:'Artifact Markdown'}).fill('# Outline\n\nRevised opening');
    await review.getByRole('button',{name:'Apply changes'}).click();
    await expect(review).toBeHidden();
    await send(page,'Use my pinned version','Alpha answer');
    expect(JSON.stringify(f.requests[0]!.body)).toContain('Original opening');
    expect(JSON.stringify(f.requests[0]!.body)).not.toContain('Revised opening');
    await attach(second,2);
    await send(second,'Use the new version','Beta answer');
    expect(JSON.stringify(f.requests[1]!.body)).toContain('Revised opening');
    // Two editors begin from the same current revision.
    const a=await edit(page),b=await edit(second);
    await a.getByRole('textbox',{name:'Artifact Markdown'}).fill('# Outline\n\nAlpha edit');
    await b.getByRole('textbox',{name:'Artifact Markdown'}).fill('# Outline\n\nBeta edit');
    await b.getByRole('button',{name:'Apply changes'}).click();
    await a.getByRole('button',{name:'Apply changes'}).click();
    await expect(a.getByRole('heading',{name:'Conflict with v3'})).toBeVisible();
    await expect(a.getByRole('textbox',{name:'Artifact Markdown'})).toHaveValue(/Alpha edit/);
    await a.getByRole('button',{name:'Discard'}).click();
    expect((await versions(api,doc.id)).map(v=>v.content)).toEqual([
      '# Outline\n\nBeta edit','# Outline\n\nRevised opening','# Outline\n\nOriginal opening']);
    await server.stop();await server.start();await page.reload();
    await open(page,w.id,'Alpha');
    await surface(page).getByRole('button',{name:'Artifacts',exact:true}).click();
    await page.getByRole('button',{name:/Video outline · v3/}).click();
    const view=page.getByRole('dialog',{name:'Markdown artifact'});
    await view.getByLabel('Document version').selectOption('1');
    await expect(view.getByText('Original opening',{exact:true})).toBeVisible();
    await view.getByRole('button',{name:'Restore as new version'}).click();
    await expect(view.getByText(/current v4/)).toBeVisible();
    expect((await versions(api,doc.id)).map(v=>v.revision)).toEqual([4,3,2,1]);
    await view.getByRole('button',{name:'Close expanded view'}).click();
    f.setMode('slow');
    await surface(page).getByRole('textbox',{name:'Message'}).fill('Propose another revision');
    await surface(page).getByRole('button',{name:'Send',exact:true}).click();
    await expect(surface(page).getByLabel('Response streaming')).toBeVisible();
    await surface(page).getByRole('button',{name:'Stop',exact:true}).click();
    await expect(surface(page).getByText('Generation stopped. You can send a follow-up.')).toBeVisible();
    f.setMode('error');
    await surface(page).getByRole('textbox',{name:'Message'}).fill('Try another revision');
    await surface(page).getByRole('button',{name:'Send',exact:true}).click();
    await expect(surface(page).getByRole('button',{name:'Retry last message'})).toBeVisible();
    expect((await versions(api,doc.id)).map(v=>v.revision)).toEqual([4,3,2,1]);
  } finally {await second.close();await api.dispose();await server.close();await f.close();}
});
