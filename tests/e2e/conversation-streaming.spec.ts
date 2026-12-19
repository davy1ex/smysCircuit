import {test,expect,type Page,type APIRequestContext,type Locator} from '@playwright/test';
import {readFileSync} from 'node:fs';
import type {Workflow,WorkflowRecord,Provider,Run} from '@circuits/contracts';
import {gatedStream} from '../fixtures/gated-stream.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

type Kind='standard'|'memory'|'chain'|'chain-timeline'|'repeated';
function graphFor(kind:Kind) {
  const graph=JSON.parse(readFileSync('examples/workflows/'+(kind.startsWith('chain')?'22-multichat':'21-chat-reconstructed')+'.json','utf8')) as Workflow;
  graph.name='Streaming regression '+kind;
  if(kind==='memory' || kind==='repeated') {
    graph.nodes.push({id:'extra-memory',type:'core.memory',version:'1.0.0',label:'Memory',position:{x:0,y:0},
      config:{messages:[{role:'user',content:'Explicit memory sentinel'}]}});
    const wire=graph.edges.find(e=>e.target==='model-assistant' && e.targetPort==='memory')!;
    wire.source='extra-memory';wire.sourcePort='messages';
  }
  if(kind==='repeated') {
    graph.nodes.find(n=>n.id==='viewer')!.config.layout='participants';
    const initial=graph.nodes.find(n=>n.id==='initial')!;
    const value=JSON.parse(String(initial.config.value)) as {events:unknown[]};
    value.events.push({id:'seed',sequence:1,turn:5,sender:'human',recipients:['assistant'],content:'Earlier message',
      source:{artifactId:'seed-artifact',nodeId:'seed-node'}});
    initial.config.value=JSON.stringify(value);
  }
  if(kind.startsWith('chain')) {
    if(kind==='chain-timeline') graph.nodes.find(n=>n.id==='viewer')!.config.layout='timeline';
    for(const n of graph.nodes) {
      if(n.id==='initial' || n.id==='spec') n.config.value=String(n.config.value)
        .replaceAll('Engineer','Author').replaceAll('Inventor','Editor');
      if(n.id==='append-engineer') n.config.recipients='critic';
      if(n.id==='append-critic') n.config.recipients='inventor';
    }
  }
  return graph;
}

async function open(page:Page,api:APIRequestContext,origin:string,kind:Kind,endpoint:string) {
  async function post<T>(path:string,data:unknown):Promise<T> {
    const res=await api.post('/api'+path,{data});expect(res.ok(),await res.text()).toBeTruthy();return await res.json() as T;
  }
  const provider=await post<Provider>('/providers',{alias:'gated',endpoint,model:'fixture',stream:true});
  const workflow=await post<WorkflowRecord>('/workflows',{graph:graphFor(kind)});
  const bind=await api.put('/api/workflows/'+workflow.id+'/provider-bindings/demo-model',{data:{providerId:provider.id}});
  expect(bind.ok()).toBeTruthy();
  await page.goto(origin);
  if(kind==='standard') {
    const selected=await api.put('/api/providers/'+provider.id+'/default',{data:{revision:provider.revision}});
    expect(selected.ok()).toBeTruthy();
    await openChatPipeline(page,workflow.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'New chat'}).click();
    return {view:page.getByRole('dialog',{name:/Conversation Viewer · Conversation/}),workflow};
  }
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(workflow.definition.name);
  await library.getByRole('button',{name:workflow.definition.name,exact:true}).click();
  await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
  const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
  await view.getByRole('button',{name:'Run workflow'}).click();
  return {view,workflow};
}
async function send(view:Locator,chain=false) {
  const human=view.getByRole('region',{name:'Human interaction'});
  await expect(human).toBeVisible();
  await human.getByRole('textbox',{name:'Message'}).fill('Explain the proposal');
  if(chain) {
    for(const box of await human.getByRole('checkbox').all()) {
      const label=await box.evaluate(el=>el.parentElement?.textContent?.trim());
      await box.setChecked(label==='Author');
    }
  }
  await human.getByRole('button',{name:'Send',exact:true}).click();
}
async function observeAndFinish(view:Locator,fixture:Awaited<ReturnType<typeof gatedStream>>,number:number,reasoning=true,turn?:number) {
  await expect.poll(()=>fixture.calls.length).toBe(number);
  const call=fixture.calls[number-1]!;
  if(reasoning) {
    const details=view.locator('details.conversation-reasoning').last();
    await expect(details).toBeVisible({timeout:4000});
    await details.locator('summary').click();
    await expect(details).toContainText('Reasoning '+number);
    await expect(details.locator('summary')).toBeVisible();
    await new Promise(r=>setTimeout(r,150));call.advance();
    await expect(details).toContainText('Reasoning '+number+' continued');
  }
  await new Promise(r=>setTimeout(r,150));call.advance();
  await expect(view.locator('.conversation-message.streaming').last()).toContainText('Answer '+number+' begins',{timeout:4000});
  if(turn) await expect(view.getByRole('region',{name:'Round '+turn}).locator('.conversation-message.streaming')).toContainText('Answer '+number+' begins');
  await new Promise(r=>setTimeout(r,150));call.advance();
  await expect(view.locator('.conversation-message.streaming').last()).toContainText(' ends');
  expect(call.closed).toBeFalsy();
  call.advance();
}

for(const kind of ['standard','memory','chain','chain-timeline'] as const) {
  test('live reasoning and text before completion: '+kind,async({page,playwright})=>{
    test.setTimeout(60000);
    const server=await productionServer(),fixture=await gatedStream();
    const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
    try {
      const {view}=await open(page,api,server.origin,kind,fixture.endpoint);
      await send(view,kind.startsWith('chain'));
      for(let n=1;n<=(kind.startsWith('chain')?3:1);n++) await observeAndFinish(view,fixture,n);
      await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
      if(kind.startsWith('chain')) {
        await expect(view.locator('.conversation-reasoning')).toHaveCount(3);
        await expect(view.locator('.conversation-reasoning').nth(0)).toContainText('Reasoning 1');
        await expect(view.locator('.conversation-reasoning').nth(2)).toContainText('Reasoning 3');
        await expect(view.locator(kind==='chain'?'.conversation-panels':'.conversation-timeline')).toBeVisible();
      }
    } finally {await api.dispose();await server.close();await fixture.close();}
  });
}

test('repeated calls use invocation identity even when turns differ from iterations',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),fixture=await gatedStream();
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    const {view}=await open(page,api,server.origin,'repeated',fixture.endpoint);
    await send(view);
    await observeAndFinish(view,fixture,1,true,6);
    await send(view);
    await observeAndFinish(view,fixture,2,true,7);
    await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
    await expect(view.getByText('Answer 2 begins ends',{exact:true})).toBeVisible();
  } finally {await api.dispose();await server.close();await fixture.close();}
});

for(const stage of ['reasoning','answer'] as const) {
  test('Stop during '+stage+' preserves only uncommitted text',async({page,playwright})=>{
    test.setTimeout(60000);
    const server=await productionServer(),fixture=await gatedStream();
    const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
    try {
      const {view,workflow}=await open(page,api,server.origin,'chain',fixture.endpoint);
      await send(view,true);
      await expect.poll(()=>fixture.calls.length).toBe(1);
      const reasoning=view.locator('.conversation-message.streaming details.conversation-reasoning');
      await expect(reasoning).toBeVisible();await reasoning.locator('summary').click();
      await expect(reasoning).toContainText('Reasoning 1');
      if(stage==='answer') {
        fixture.calls[0]!.advance();await expect(reasoning).toContainText('continued');
        fixture.calls[0]!.advance();
        await expect(view.locator('.conversation-message.streaming')).toContainText('Answer 1 begins');
      }
      await view.getByRole('button',{name:'Stop run'}).click();
      await expect.poll(()=>fixture.calls[0]!.closed).toBe(true);
      await expect(view.getByRole('status')).toContainText('Stopped');
      await expect(view.getByText('cancelled · uncommitted')).toBeVisible();
      if(stage==='answer') await expect(view.getByText('Answer 1 begins',{exact:true})).toBeVisible();
      const runs=await (await api.get('/api/workflows/'+workflow.id+'/runs')).json() as Run[];
      const run=runs[0]!;
      expect(run.status).toBe('cancelled');
      expect(JSON.stringify(run)).not.toContain('Reasoning 1');
      expect(run.attempts.find(a=>a.nodeId==='model-engineer')?.outputs).toBeUndefined();
      expect(fixture.calls).toHaveLength(1);
      await view.getByRole('button',{name:'Back to graph'}).click();
      await page.locator('.document-editor.visible').getByRole('button',{name:'Conversation',exact:true}).click();
      await expect(view.getByRole('status')).toContainText('Stopped');
    } finally {await api.dispose();await server.close();await fixture.close();}
  });
}

test('provider without reasoning streams text without a reasoning section',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),fixture=await gatedStream(false);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    const {view}=await open(page,api,server.origin,'chain',fixture.endpoint);
    await send(view,true);
    for(let n=1;n<=3;n++) {
      await expect.poll(()=>fixture.calls.length).toBe(n);
      const call=fixture.calls[n-1]!;
      await expect(view.locator('.conversation-message.streaming').last()).toContainText('Answer '+n+' begins');
      await expect(view.locator('details.conversation-reasoning')).toHaveCount(0);
      call.advance();call.advance();call.advance();
      await expect(view.locator('.conversation-message.streaming').last()).toContainText(' continues more ends');
      call.advance();
    }
    await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
  } finally {await api.dispose();await server.close();await fixture.close();}
});

test('participant columns show text in the conversation turn even without reasoning',async({page,playwright})=>{
  test.setTimeout(60000);
  const server=await productionServer(),fixture=await gatedStream(false);
  const api=await playwright.request.newContext({baseURL:server.origin,extraHTTPHeaders:{origin:server.origin}});
  try {
    const {view}=await open(page,api,server.origin,'repeated',fixture.endpoint);
    await send(view);
    await expect.poll(()=>fixture.calls.length).toBe(1);
    const round=view.getByRole('region',{name:'Round 6'});
    await expect(round.locator('.conversation-message.streaming')).toContainText('Answer 1 begins');
    await expect(round.locator('details.conversation-reasoning')).toHaveCount(0);
    fixture.calls[0]!.advance();
    await expect(round.locator('.conversation-message.streaming')).toContainText(' continues');
    fixture.calls[0]!.advance();fixture.calls[0]!.advance();fixture.calls[0]!.advance();
    await expect(view.getByRole('region',{name:'Human interaction'})).toBeVisible();
  } finally {await api.dispose();await server.close();await fixture.close();}
});
