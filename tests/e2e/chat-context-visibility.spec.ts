import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import type {Provider,ExplicitMessage} from '@circuits/contracts';
import {measureContextUsage} from '@circuits/contracts';
import {mkdirSync,writeFileSync} from 'node:fs';
import {fixture,fixtureUsage} from '../fixtures/provider.ts';
import {useTemplate,openWorkflowGuide} from './helpers/library.ts';
import {productionServer} from './helpers/production-server.ts';

async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_CW111) return;
  mkdirSync('.data/cw111',{recursive:true});await page.screenshot({path:'.data/cw111/'+name+'.png'});
}

test('Chat Reconstructed exposes measured context and separate provider reasoning',async({page,playwright})=>{
  test.setTimeout(120000);
  const server=await productionServer(),origin=server.origin;
  const request=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['First answer','Second answer','Third answer'],1400,false,fixtureUsage,'Provider reasoning sample');
  try {
    const p=await (await request.post('/api/providers',{data:{alias:'context-fixture',endpoint:f.endpoint,model:'fixture',stream:true,
      runtimeLimits:{contextWindowTokens:500,maxOutputTokens:50}}})).json() as Provider;
    await page.goto(origin);await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Chat Reconstructed — Conventional AI Messenger');await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(p.id);
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const input=()=>chat.getByRole('textbox',{name:'Message'});
    const indicator=()=>chat.getByRole('button',{name:'Context',exact:true});
    await input().fill('A short question');
    const before=await indicator().innerText();
    expect(before).toContain('500 tokens');expect(before).toContain('available');
    await input().fill('A short question with several additional words about context');
    const draftSummary=await indicator().innerText();
    expect(draftSummary).not.toBe(before);
    const estimated=Number(draftSummary.match(/~([\d,]+) \/ 500/)?.[1]?.replaceAll(',',''));
    await capture(page,'01-draft');
    await input().press('Enter');
    await expect(chat.getByText('Reasoning',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.getByText('Generating · reasoning stream')).toBeVisible();
    await chat.getByText('Reasoning',{exact:true}).click();
    await expect(chat.getByText('Provider reasoning sample')).toBeVisible();
    await capture(page,'02-reasoning');
    await expect(chat.getByText('Streaming · uncommitted')).toBeVisible();
    await expect(chat.getByText('Generating · response stream')).toBeVisible();
    await capture(page,'03-response');
    await expect(chat.getByText('Response complete')).toBeVisible({timeout:15000});
    const body=f.requests[0]!.body;
    const messages=body.messages as ExplicitMessage[];
    const usage=measureContextUsage(body,{memory:messages.slice(1,-1),windowTokens:500})!;
    expect(estimated).toBe(usage.estimatedTokens);
    const reported=fixtureUsage(body,'First answer').prompt_tokens!;
    await indicator().click();
    const panel=page.getByRole('dialog',{name:'Context',exact:true});
    await expect(panel.getByText('Provider input usage · '+reported.toLocaleString()+' tokens').filter({visible:true})).toBeVisible();
    await panel.getByText('Previous request details').click();
    await expect(panel.getByText('Remaining from provider input · '+(500-reported-50).toLocaleString()+' tokens')).toBeVisible();
    await panel.getByRole('button',{name:'Close Context'}).click();
    await capture(page,'04-usage');
    f.setReasoning();f.setMode('no-usage');
    await input().fill('Stop this response');await input().press('Enter');
    await expect(chat.getByText('Streaming · uncommitted')).toBeVisible({timeout:15000});
    await expect(chat.getByText('Reasoning',{exact:true})).toHaveCount(0);
    await chat.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(chat.getByText('Generation stopped. You can send a follow-up.')).toBeVisible({timeout:15000});
    await request.put('/api/providers/'+p.id,{data:{alias:p.alias,endpoint:f.endpoint,model:'fixture',stream:true,
      runtimeLimits:{maxOutputTokens:50}}});
    await server.stop();await server.start();await page.reload();
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    await expect(chat.getByText('First answer',{exact:true})).toBeVisible();
    await expect(indicator()).toContainText('Unknown limit');
    await input().fill('Continue after restart');await input().press('Enter');
    await expect(chat.getByText('Third answer',{exact:true})).toBeVisible({timeout:15000});
    await expect(chat.getByText('Response complete')).toBeVisible({timeout:15000});
    await indicator().click();
    await expect(panel.getByText('Provider input usage · Unknown').filter({visible:true})).toBeVisible();
    await panel.getByRole('button',{name:'Close Context'}).click();
    expect(f.requests).toHaveLength(3);
    expect(JSON.stringify(f.requests[2]!.body)).not.toContain('Provider reasoning sample');
    await capture(page,'05-unknown-after-restart');
    if(process.env.CAPTURE_CW111) writeFileSync('.data/cw111/requests.json',JSON.stringify(f.requests.map(r=>r.body),null,2));
  } finally {await request.dispose();await server.close();await f.close();}
});
