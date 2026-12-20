import {chatAction} from './helpers/chat-actions.ts';
import {test,expect,type Page,type Locator} from '@playwright/test';
import type {ChatMaterial,ConversationState,Provider,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync,writeFileSync} from 'node:fs';
import {gatedStream} from '../fixtures/gated-stream.ts';
import {youtubeChat,youtubeTitle} from '../fixtures/youtube-chat.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

// Capture only the local browser surface, when explicitly requested.
function captureFrames(page:Page) {
  if(!process.env.CAPTURE_CW_INTEGRATION) return async()=>{};
  const dir='.data/cw-integration/frames';
  mkdirSync(dir,{recursive:true});
  const frames:{file:string;time:number}[]=[];
  const start=Date.now();
  let stopped=false;
  const loop=(async()=>{
    while(!stopped) {
      try {
        const image=await page.screenshot({type:'jpeg',quality:80,timeout:3000,animations:'disabled'});
        const file=String(frames.length).padStart(5,'0')+'.jpg';
        writeFileSync(dir+'/'+file,image);frames.push({file,time:Date.now()-start});
      } catch {/* A navigation can interrupt a capture. */}
      await new Promise(r=>setTimeout(r,250));
    }
  })();
  return async()=>{stopped=true;await loop;writeFileSync(dir+'/frames.json',JSON.stringify({frames,duration:Date.now()-start}));};
}

test('main and side stream independently, return with review and transfer across chats',async({page,playwright})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:1440,height:900});
  const server=await productionServer(),fixture=await gatedStream(true,[
    {reasoning:'Organize the video around the attention experiment.',begin:'Structure: a quiet desk opens the story.',end:' Then show the experiment.'},
    {reasoning:'Compare the two hooks and their visual promise.',continuation:' The second hook sets up the experiment.',begin:'Opening B: silence before the notification.',end:' Cut to the phone lighting up.'},
    {reasoning:'Keep the sponsor segment brief and clearly labeled.',begin:'Sponsor integration: a ten-second mention.',end:' Place it after the experiment.'},
    {reasoning:'Combine the approved opening and sponsor placement.',begin:'Final script: open in silence.',end:' Add the sponsor after the experiment.'}
  ]);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  const stopCapture=captureFrames(page);
  const pause=async()=>{if(process.env.CAPTURE_CW_INTEGRATION) await new Promise(r=>setTimeout(r,900));};
  async function post<T>(path:string,data:unknown):Promise<T> {
    const r=await api.post('/api'+path,{data});expect(r.ok(),await r.text()).toBeTruthy();return await r.json() as T;
  }
  async function send(view:Locator,text:string) {
    await view.getByRole('textbox',{name:'Message'}).fill(text);
    await view.getByRole('button',{name:'Send',exact:true}).click();
  }
  try {
    const provider=await post<Provider>('/providers',{alias:'Acceptance fixture',endpoint:fixture.endpoint,model:'fixture-main',stream:true});
    const alternate=await post<Provider>('/providers',{alias:'Alternate fixture',endpoint:fixture.endpoint,model:'fixture-alternate',stream:true});
    expect((await api.put('/api/providers/'+provider.id+'/default',{data:{revision:provider.revision}})).ok()).toBeTruthy();
    const definition=youtubeChat();
    const mainTitle='YouTube · Video structure';
    definition.name=mainTitle;
    const initial=definition.nodes.find(n=>n.id==='initial')!;
    const seed=JSON.parse(String(initial.config.value)) as ConversationState;
    seed.events=seed.events.slice(0,4).map((e,i)=>({...e,content:[
      'Structure the YouTube video about attention.',
      'Start with a quiet desk, then introduce the notification experiment.',
      'How should the opening work?',
      'The opening needs a clear promise and a visual hook.'
    ][i]!}));
    initial.config.value=JSON.stringify(seed);
    const graph=await post<WorkflowRecord>('/workflows',{graph:definition});
    expect((await api.put('/api/workflows/'+graph.id+'/provider-bindings/demo-model',{data:{providerId:provider.id}})).ok()).toBeTruthy();
    const sponsor=await post<WorkflowRecord>('/chats',{workflowId:graph.id,name:'Sponsor research'});
    const nav=await (await api.get('/api/workspace/navigation')).json() as {pipelines:unknown[];conversations:{id:string;name:string}[]};
    const mainId=nav.conversations.find(c=>c.name===mainTitle)!.id;
    await page.goto(server.origin);
    await openChatPipeline(page,graph.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:mainTitle,exact:true}).click();
    const main=page.locator('.document-editor.visible .conversation-surface');
    await send(main,'Develop the next section of the video.');
    await expect.poll(()=>fixture.calls.length).toBe(1);
    await expect(main.locator('.streaming')).toBeVisible();
    const original=main.locator('.conversation-message.from-model').last();
    await original.getByLabel('Actions for Assistant').click();
    await original.getByRole('button',{name:'Discuss alongside'}).click();
    const side=page.locator('.side-chat-editor .conversation-surface');
    await expect(side.getByText('Discussing',{exact:true})).toBeVisible();
    await expect(main).toBeVisible();await pause();
    fixture.calls[0]!.advance();fixture.calls[0]!.advance();
    await expect(main.locator('.streaming')).toContainText('Structure: a quiet desk');
    await send(side,'Compare two opening options.');
    await expect.poll(()=>fixture.calls.length).toBe(2);
    const reasoning=side.locator('.streaming details.conversation-reasoning');
    await expect(reasoning).toBeVisible();await reasoning.locator('summary').click();
    await expect(reasoning).toContainText('Compare the two hooks');
    await pause();
    fixture.calls[1]!.advance();
    await expect(reasoning).toContainText('second hook sets up the experiment');
    fixture.calls[1]!.advance();
    await expect(side.locator('.streaming')).toContainText('Opening B: silence');
    await pause();
    fixture.calls[1]!.advance();fixture.calls[1]!.advance();
    await expect(side.getByText('Opening B: silence before the notification. Cut to the phone lighting up.',{exact:true})).toBeVisible();
    await side.getByLabel('Actions for Assistant').last().click();
    await side.getByRole('button',{name:'Return to parent'}).click();
    const review=page.getByRole('dialog',{name:'Return result to parent'});
    await review.getByRole('button',{name:'Cancel'}).click();
    await expect(main.getByText('Approved opening: silence first.')).toHaveCount(0);
    await side.getByLabel('Actions for Assistant').last().click();
    await side.getByRole('button',{name:'Return to parent'}).click();
    await review.getByRole('textbox',{name:'Result to return'}).fill('Approved opening: silence first.');
    await pause();
    await review.getByRole('button',{name:'Confirm and add to parent'}).click();
    await expect(main.getByText('Approved opening: silence first.')).toBeVisible();
    await expect(main.locator('.streaming')).toBeVisible();await pause();
    fixture.calls[0]!.advance();fixture.calls[0]!.advance();
    await expect(main.getByText('Structure: a quiet desk opens the story. Then show the experiment.',{exact:true})).toBeVisible();
    await expect.poll(()=>fixture.calls[0]!.closed).toBe(true);
    await expect(main.getByText('Approved opening: silence first.')).toBeVisible();
    await chatAction(main,'Transfer context');
    await main.getByRole('checkbox',{name:/Select message .* by Human/}).last().check();
    await main.getByRole('button',{name:'Add from another chat'}).click();
    await page.getByRole('dialog',{name:'Add from another chat'}).getByRole('button',{name:/Sponsor research/}).click();
    const other=page.locator('.document-editor.visible .conversation-surface');
    await other.getByRole('button',{name:'Cancel',exact:true}).click();
    await send(other,'Find the sponsor integration.');
    await expect.poll(()=>fixture.calls.length).toBe(3);
    fixture.calls[2]!.advance();fixture.calls[2]!.advance();fixture.calls[2]!.advance();fixture.calls[2]!.advance();
    await expect(other.getByText('Sponsor integration: a ten-second mention. Place it after the experiment.',{exact:true})).toBeVisible();
    await chatAction(other,'Transfer context');
    await other.getByRole('checkbox',{name:/Select message .* by Assistant/}).last().check();
    await pause();
    await other.getByRole('button',{name:'Add from another chat'}).click();
    await page.getByRole('dialog',{name:'Add from another chat'}).locator('[data-chat-id="'+mainId+'"]').click();
    await main.getByRole('checkbox',{name:/Select message .* by Human/}).last().check();
    await main.getByRole('button',{name:'Continue'}).click();
    const collect=page.getByRole('dialog',{name:'Review transfer'});
    await expect(collect.getByText('2 selected messages',{exact:false})).toBeVisible();
    await collect.getByRole('combobox',{name:'New chat model'}).selectOption(alternate.id);
    await pause();
    await collect.getByRole('button',{name:'Create chat with context'}).click();
    await expect(collect).toBeHidden();
    await expect(main.getByText('Approved opening: silence first.')).toBeVisible();
    await expect(main.getByText('Sponsor integration: a ten-second mention. Place it after the experiment.',{exact:true})).toBeVisible();await pause();
    await send(main,'Continue the script.');
    await expect.poll(()=>fixture.calls.length).toBe(4);
    fixture.calls[3]!.advance();fixture.calls[3]!.advance();fixture.calls[3]!.advance();fixture.calls[3]!.advance();
    await expect(main.getByText('Final script: open in silence. Add the sponsor after the experiment.',{exact:true})).toBeVisible();await pause();
    const requests=fixture.calls.map(c=>c.body);
    expect(requests[3]!.model).toBe('fixture-alternate');
    const body=JSON.stringify(requests[3]!.messages);
    expect(body).toContain('Approved opening: silence first.');
    expect(body).toContain('Sponsor integration: a ten-second mention. Place it after the experiment.');
    for(const text of ['Compare two opening options.','Opening B: silence before the notification.','Develop the next section','Compare the two hooks','Find the sponsor integration.'])
      expect(body).not.toContain(text);
    const sideBody=JSON.stringify(requests[1]!.messages);
    expect(sideBody).toContain('Compare two opening options.');
    expect(sideBody).not.toContain('Develop the next section of the video.');
    const after=await (await api.get('/api/workspace/navigation')).json() as {pipelines:unknown[];conversations:{id:string;name:string}[]};
    expect(after.pipelines).toHaveLength(nav.pipelines.length);
    const transferred=after.conversations.find(c=>c.name.startsWith('Transfer ·'))!;
    const material=await (await api.get('/api/chats/'+transferred.id+'/material')).json() as ChatMaterial;
    expect(new Set(material.origins.flatMap(o=>o.sources.map(s=>s.chatId)))).toEqual(new Set([mainId,sponsor.id]));
    if(process.env.CAPTURE_CW_INTEGRATION) {
      mkdirSync('.data/cw-integration',{recursive:true});
      writeFileSync('.data/cw-integration/fixture-requests.json',JSON.stringify(requests,null,2));
    }
    await server.stop();await server.start();await page.reload();
    await expect(page.getByRole('dialog',{name:/Conversation Viewer · Conversation/}).getByText('Final script: open in silence. Add the sponsor after the experiment.',{exact:true})).toBeVisible({timeout:15000});
  } finally {await stopCapture();await api.dispose();await server.close();await fixture.close();}
});

test('stopping the parent leaves the side stream running',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),fixture=await gatedStream();
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Independent streams',endpoint:fixture.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const definition=youtubeChat();
    const initial=definition.nodes.find(n=>n.id==='initial')!;
    const seed=JSON.parse(String(initial.config.value)) as ConversationState;
    seed.events=seed.events.slice(0,2);initial.config.value=JSON.stringify(seed);
    const graph=await (await api.post('/api/workflows',{data:{graph:definition}})).json() as WorkflowRecord;
    await api.put('/api/workflows/'+graph.id+'/provider-bindings/demo-model',{data:{providerId:p.id}});
    await page.goto(server.origin);await openChatPipeline(page,graph.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:youtubeTitle,exact:true}).click();
    const main=page.locator('.document-editor.visible .conversation-surface');
    await main.getByRole('textbox',{name:'Message'}).fill('Parent-only question');
    await main.getByRole('button',{name:'Send',exact:true}).click();
    await expect.poll(()=>fixture.calls.length).toBe(1);
    const message=main.locator('.conversation-message.from-model').last();
    await message.getByLabel('Actions for Assistant').click();
    await message.getByRole('button',{name:'Discuss alongside'}).click();
    const side=page.locator('.side-chat-editor .conversation-surface');
    await expect(side.getByText('Discussing',{exact:true})).toBeVisible();
    await side.getByRole('textbox',{name:'Message'}).fill('Side-only question');
    await side.getByRole('button',{name:'Send',exact:true}).click();
    await expect.poll(()=>fixture.calls.length).toBe(2);
    await main.getByRole('button',{name:'Stop',exact:true}).click();
    await expect.poll(()=>fixture.calls[0]!.closed).toBe(true);
    expect(fixture.calls[1]!.closed).toBe(false);
    const sideBody=JSON.stringify(fixture.calls[1]!.body.messages);
    expect(sideBody).toContain('Side-only question');expect(sideBody).not.toContain('Parent-only question');
    fixture.calls[1]!.advance();fixture.calls[1]!.advance();fixture.calls[1]!.advance();fixture.calls[1]!.advance();
    await expect(side.getByText('Answer 2 begins ends',{exact:true})).toBeVisible();
    await side.getByRole('button',{name:'Close side chat'}).click();
    await expect(main.getByRole('status')).toContainText(/stopped/i);
  } finally {await api.dispose();await server.close();await fixture.close();}
});
