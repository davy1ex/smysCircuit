import {test,expect} from '@playwright/test';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {readFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';

test('new chats share a graph and open independently',async({page,playwright})=>{
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const model=await fixture('stream',['One answer','Two answer'],50);
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'separation',endpoint:model.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    const count=async()=>((await (await api.get('/api/workflows')).json()) as WorkflowRecord[]).length;
    const before=await count();
    await page.goto(origin);
    const newChat=async()=>{
      const library=page.getByRole('dialog',{name:'Chats'});
      if(!await library.isVisible()) await page.getByRole('button',{name:'Chats',exact:true}).click();
      await library.getByLabel('Chat workflow').selectOption(w.id);
      await library.getByRole('button',{name:'New chat'}).click();
      return page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    };
    let chat=await newChat();
    await chat.getByRole('textbox',{name:'Message'}).fill('ONE_PRIVATE_TO_CHAT');
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('One answer',{exact:true})).toBeVisible();
    await chat.getByRole('button',{name:'Close chat'}).click();
    chat=await newChat();
    await chat.getByRole('textbox',{name:'Message'}).fill('TWO_ONLY');
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('Two answer',{exact:true})).toBeVisible();
    expect(await count()).toBe(before);
    expect(JSON.stringify(model.requests[1]!.body)).not.toContain('ONE_PRIVATE_TO_CHAT');
    await page.reload();
    await expect(chat.getByText('Two answer',{exact:true})).toBeVisible({timeout:15000});
  } finally {await api.dispose();await server.close();await model.close();}
});
