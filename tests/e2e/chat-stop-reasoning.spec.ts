import {openChatPipeline} from './helpers/chat-navigation.ts';
import {test,expect} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';

test('Stop keeps received reasoning visible without adding it to the next request',async({page,playwright})=>{
  test.setTimeout(90000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const provider=await fixture('slow',['Partial answer','Second partial','Recovered answer'],300,false,undefined,'Visible provider reasoning');
  try {
    const profile=await (await api.post('/api/providers',{data:{alias:'reasoning-fixture',endpoint:provider.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+profile.id+'/default',{data:{revision:profile.revision}});
    await page.goto(origin);
    await openChatPipeline(page);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'New chat'}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const input=chat.getByRole('textbox',{name:'Message'});
    await input.fill('First request');await input.press('Enter');
    const reasoning=chat.locator('details.conversation-reasoning');
    await expect(reasoning).toBeVisible({timeout:15000});
    await reasoning.locator('summary').click();
    await expect(chat.getByText('Visible provider reasoning')).toBeVisible();
    await chat.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(chat.getByText('Generation stopped. You can send a follow-up.')).toBeVisible({timeout:15000});
    await expect(chat.getByText('Visible provider reasoning')).toBeVisible();
    expect(await reasoning.evaluate(el=>(el as HTMLDetailsElement).open)).toBe(true);
    const workflows=await (await api.get('/api/workflows')).json() as WorkflowRecord[];
    const runs=await (await api.get('/api/workflows/'+workflows[0]!.id+'/runs')).json() as Run[];
    expect(JSON.stringify(runs)).not.toContain('Visible provider reasoning');
    await input.fill('Correction');await input.press('Enter');
    await expect(chat.getByText('Streaming · uncommitted')).toBeVisible({timeout:15000});
    await chat.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(chat.getByText('Generation stopped. You can send a follow-up.')).toBeVisible({timeout:15000});
    await expect(reasoning).toBeVisible();
    provider.setMode('stream');provider.setReasoning();
    await input.fill('Continue');await input.press('Enter');
    await expect(chat.getByText('Recovered answer',{exact:true})).toBeVisible({timeout:15000});
    expect(provider.requests).toHaveLength(3);
    expect(JSON.stringify(provider.requests[2]!.body)).not.toContain('Visible provider reasoning');
    await server.stop();await server.start();await page.reload();
    await expect(input).toBeVisible({timeout:15000});
    await expect(chat.getByText('Recovered answer',{exact:true})).toBeVisible();
    await expect(chat.getByText('Visible provider reasoning')).toHaveCount(0);
  } finally {await api.dispose();await server.close();await provider.close();}
});
