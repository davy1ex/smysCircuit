import {test,expect} from '@playwright/test';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {youtubeChat,youtubeDraft,youtubeTitle} from '../fixtures/youtube-chat.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

test('daily conversation reading, context, streaming and graph navigation',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const model=await fixture('stream',[youtubeDraft],400);
  const capture=(name:string)=>process.env.CAPTURE_CONVERSATION_UX ?
    (mkdirSync('.data/conversation-ux',{recursive:true}),page.screenshot({path:'.data/conversation-ux/'+name+'.png'})) : Promise.resolve();
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'YouTube fixture',endpoint:model.endpoint,model:'fixture',stream:true,
      runtimeLimits:{contextWindowTokens:8192,maxOutputTokens:1024}}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const source=await (await api.post('/api/workflows',{data:{graph:youtubeChat()}})).json() as WorkflowRecord;
    await api.put('/api/workflows/'+source.id+'/provider-bindings/demo-model',{data:{providerId:p.id}});
    await page.setViewportSize({width:1440,height:900});
    await page.goto(origin);await openChatPipeline(page,source.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:youtubeTitle,exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const context=chat.getByRole('button',{name:'Context',exact:true});
    const panel=chat.getByRole('dialog',{name:'Context',exact:true});
    await expect(context).toBeVisible();await expect(panel).toHaveCount(0);
    await expect(chat.locator('.conversation-message')).toHaveCount(56);
    await expect(chat.getByText(/^Completed · To/)).toHaveCount(0);
    await expect(chat.getByText('To Assistant',{exact:true})).toHaveCount(0);
    await chat.locator('.conversation-message.from-model').filter({hasText:'Shot 1.'}).last().scrollIntoViewIfNeeded();
    await capture('01-long-markdown');
    await context.click();await expect(panel).toBeVisible();
    await panel.getByText('Select Knowledge').click();
    await panel.getByText('Next provider request').click();
    await expect(panel.locator('pre').first()).toBeVisible();
    await capture('02-context');
    await panel.getByRole('button',{name:'Close Context'}).click();
    const input=chat.getByRole('textbox',{name:'Message'});
    await input.fill('A long draft for the opening sequence.');
    const before=await input.boundingBox();
    await chat.getByRole('button',{name:'Expand message input'}).click();
    const expanded=await input.boundingBox();
    expect(expanded!.height).toBeGreaterThan(before!.height);
    await chat.getByRole('button',{name:'Collapse message input'}).click();
    await expect(input).toHaveValue('A long draft for the opening sequence.');
    await input.fill('Suggest a final shot and sound cue for the YouTube opening.');await input.press('Enter');
    await expect(chat.getByLabel('Response streaming')).toBeVisible();
    await capture('03-streaming');
    await expect(chat.getByText('End of sequence.',{exact:false}).last()).toBeVisible({timeout:15000});
    await expect(chat.locator('.response-metadata').last()).toBeVisible();
    await context.click();
    await panel.getByText('Actual provider request').click();
    await expect(panel.getByText('Actual provider request').locator('..').locator('pre')).toContainText('Suggest a final shot');
    await panel.getByRole('button',{name:'Close Context'}).click();
    await chat.getByRole('button',{name:'Back to graph'}).click();
    await expect(page.getByRole('button',{name:'Collapse sidebar'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Run',exact:true})).toBeVisible();
    await capture('04-graph');
    await page.getByRole('button',{name:'Chats',exact:true}).click();
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:youtubeTitle,exact:true}).click();
    await expect(chat).toBeVisible();
    await page.setViewportSize({width:390,height:700});
    await expect(input).toBeVisible();await expect(panel).toHaveCount(0);
    const narrowInput=await chat.locator('.composer-input').boundingBox();
    const narrowContext=await context.boundingBox();
    expect(narrowContext!.y).toBeGreaterThanOrEqual(narrowInput!.y+narrowInput!.height);
    const sizes=await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth}));
    expect(sizes.width).toBeLessThanOrEqual(sizes.viewport);
    await capture('05-narrow');
    await context.click();await expect(panel).toBeVisible();
    await panel.getByRole('button',{name:'Close Context'}).click();
    expect(model.requests).toHaveLength(1);
  } finally {await api.dispose();await server.close();await model.close();}
});

test('desktop Context sits alongside the composer when space permits',async({page,playwright})=>{
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  try {
    const source=await (await api.post('/api/workflows',{data:{graph:youtubeChat()}})).json() as WorkflowRecord;
    await page.setViewportSize({width:1440,height:900});
    await page.goto(origin);await openChatPipeline(page,source.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:youtubeTitle,exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const context=chat.getByRole('button',{name:'Context',exact:true});
    for(const viewport of [{width:1280,height:800},{width:1440,height:900}]) {
      await page.setViewportSize(viewport);
      const inputBox=await chat.locator('.composer-input').boundingBox();
      const contextBox=await context.boundingBox();
      expect(contextBox!.x).toBeGreaterThanOrEqual(inputBox!.x+inputBox!.width);
      expect(contextBox!.y).toBeLessThan(inputBox!.y+inputBox!.height);
    }
  } finally {await api.dispose();await server.close();}
});
