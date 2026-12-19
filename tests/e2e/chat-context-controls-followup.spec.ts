import {openChatPipeline} from './helpers/chat-navigation.ts';
import {test,expect} from '@playwright/test';
import type {Provider} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import type {Page} from '@playwright/test';
import {fixture,fixtureUsage} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';

async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_CHAT_FOLLOWUP) return;
  mkdirSync('.data/cwfix',{recursive:true});await page.screenshot({path:'.data/cwfix/'+name+'.png'});
}

test('model settings persist and chat edits use the selected prefix',async({page,playwright})=>{
  test.setTimeout(120000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['Original answer','Second answer','Edited answer','Regenerated answer'],100,false,fixtureUsage);
  try {
    const first=await (await api.post('/api/providers',{data:{alias:'First model',endpoint:f.endpoint,model:'first',stream:true,
      runtimeLimits:{contextWindowTokens:8192,maxOutputTokens:512},streamUsage:true}})).json() as Provider;
    const second=await (await api.post('/api/providers',{data:{alias:'Second model',endpoint:f.endpoint,model:'second',stream:true,
      runtimeLimits:{contextWindowTokens:4096}}})).json() as Provider;
    await page.goto(origin);
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/First model first/}).click();
    await settings.getByRole('button',{name:'Set as default'}).click();
    await expect(settings.getByRole('button',{name:'Clear default'})).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    await settings.getByText('Advanced · API and runtime settings').click();
    await expect(settings.getByLabel('Context window tokens')).toHaveValue('8192');
    await expect(settings.getByLabel('Request streaming token usage')).toBeChecked();
    await settings.getByLabel('Context window tokens').scrollIntoViewIfNeeded();
    await capture(page,'01-model-settings');
    await settings.getByRole('button',{name:/Second model second/}).click();
    await settings.getByRole('button',{name:'Set as default'}).click();
    await expect(settings.getByRole('button',{name:'Clear default'})).toBeVisible();
    await settings.getByRole('button',{name:'Clear default'}).click();
    await expect(settings.getByRole('button',{name:'Set as default'})).toBeVisible();
    await settings.getByRole('button',{name:/First model first/}).click();
    await settings.getByRole('button',{name:'Set as default'}).click();
    await expect(settings.getByRole('button',{name:'Clear default'})).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await openChatPipeline(page);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'New chat'}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const panel=chat.getByRole('dialog',{name:'Context',exact:true});
    const input=chat.getByRole('textbox',{name:'Message'});
    await expect(input).toBeVisible();
    const context=chat.getByRole('button',{name:'Context',exact:true});
    if(await context.getAttribute('aria-expanded')!=='true') await context.click();
    await expect(panel.getByText(/\/ 8,192/)).toBeVisible();
    await expect(panel.getByLabel('Chat model')).toHaveValue('');
    await input.fill('Original question');await capture(page,'02-context');await input.press('Enter');
    await expect(chat.getByText('Original answer',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.locator('.response-metadata').last()).toBeVisible();
    expect(f.requests[0]!.body.stream_options).toEqual({include_usage:true});
    await input.fill('Second question');await input.press('Enter');
    await expect(chat.getByText('Second answer',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.locator('.response-metadata').last()).toBeVisible();
    await chat.getByLabel('Actions for Human').first().click();
    await chat.getByRole('button',{name:'Edit message'}).click();
    await expect(input).toHaveValue('Original question');
    await capture(page,'03-edit');
    await input.fill('Edited question');await chat.getByRole('button',{name:'Send edit'}).click();
    await expect(chat.getByText('Edited answer',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.locator('.response-metadata').last()).toBeVisible();
    const edited=JSON.stringify(f.requests[2]!.body);
    expect(edited).toContain('Edited question');expect(edited).not.toContain('Original question');
    expect(edited).not.toContain('Original answer');expect(edited).not.toContain('Second question');
    await chat.getByLabel('Actions for Assistant').first().click();
    await chat.getByRole('button',{name:'Regenerate response'}).click();
    await chat.getByRole('button',{name:'Regenerate',exact:true}).click();
    await expect(chat.getByText('Regenerated answer',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.locator('.response-metadata').last()).toBeVisible();
    expect(JSON.stringify(f.requests[3]!.body)).not.toContain('Edited answer');
    await panel.getByLabel('Chat model').selectOption(second.id);
    await expect(panel.getByText(/second · Chat binding/)).toBeVisible();
    await panel.getByLabel('Chat model').selectOption('');
    await expect(panel.getByText(/first · Application default/)).toBeVisible();
    const profiles=await (await api.get('/api/providers')).json() as Provider[];
    expect(profiles.find(p=>p.id===first.id)?.runtimeLimits.contextWindowTokens).toBe(8192);
    await server.stop();await server.start();await page.reload();
    await expect(chat.getByText('Regenerated answer',{exact:true})).toBeVisible({timeout:15000});
    await chat.getByRole('button',{name:'Context',exact:true}).click();
    await expect(panel.getByLabel('Chat model')).toHaveValue('');
  } finally {await api.dispose();await server.close();await f.close();}
});
