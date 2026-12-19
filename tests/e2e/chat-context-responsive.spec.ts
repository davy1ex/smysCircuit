import {openChatPipeline} from './helpers/chat-navigation.ts';
import {test,expect} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import type {Provider} from '@circuits/contracts';
import {productionServer} from './helpers/production-server.ts';

test('context fits the chat at desktop and drawer widths with long model names',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  try {
    const profile=await (await api.post('/api/providers',{data:{alias:'A long local model profile '.repeat(3).trim(),
      endpoint:'http://127.0.0.1:1234/v1',model:'vendor/'+('very-long-model-name-'.repeat(9)),stream:true,
      runtimeLimits:{contextWindowTokens:8192,maxOutputTokens:512}}})).json() as Provider;
    expect(profile.id).toBeTruthy();
    await api.put('/api/providers/'+profile.id+'/default',{data:{revision:profile.revision}});
    await page.goto(origin);
    await openChatPipeline(page);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'New chat'}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await chat.getByRole('textbox',{name:'Message'}).fill('A draft with a long context preview');
    const toggle=chat.getByRole('button',{name:'Context',exact:true});
    const panel=chat.getByRole('dialog',{name:'Context',exact:true});
    await toggle.click();await expect(panel).toBeVisible();
    for(const viewport of [{width:1920,height:1080},{width:1600,height:900},{width:1280,height:800},
      {width:1024,height:620},{width:800,height:700},{width:390,height:700}]) {
      await page.setViewportSize(viewport);
      await expect(panel).toBeVisible();
      await panel.getByLabel('Chat model').focus();
      await panel.getByText('Next provider request').click();
      const bounds=await panel.evaluate(el=>{
        const host=el.parentElement!,rect=host.getBoundingClientRect();
        const outside=[...el.querySelectorAll<HTMLElement>('*')].filter(n=>n.getClientRects().length>0)
          .filter(n=>{const r=n.getBoundingClientRect();return r.width>0 && (r.left<rect.left-1 || r.right>rect.right+1);})
          .map(n=>n.tagName+'.'+n.className).slice(0,8);
        return {left:rect.left,right:rect.right,viewport:window.innerWidth,scrollWidth:host.scrollWidth,
          clientWidth:host.clientWidth,scrollLeft:host.scrollLeft,outside};
      });
      expect(bounds.left).toBeGreaterThanOrEqual(0);expect(bounds.right).toBeLessThanOrEqual(bounds.viewport+1);
      expect(bounds.scrollWidth).toBeLessThanOrEqual(bounds.clientWidth+1);
      expect(bounds.scrollLeft).toBe(0);expect(bounds.outside).toEqual([]);
      if(process.env.CAPTURE_CHAT_RESPONSIVE && [1280,390].includes(viewport.width)) {
        mkdirSync('.data/cw-responsive',{recursive:true});await page.screenshot({path:'.data/cw-responsive/'+viewport.width+'.png'});
      }
      await panel.getByText('Next provider request').click();
    }
    await panel.getByRole('button',{name:'Close Context'}).click();
    await expect(panel).toHaveCount(0);await toggle.click();await expect(panel).toBeVisible();
  } finally {await api.dispose();await server.close();}
});
