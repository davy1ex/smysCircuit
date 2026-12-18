import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import type {Provider,Run,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fixture} from '../fixtures/provider.ts';
import {useTemplate,openWorkflowGuide} from './helpers/library.ts';

async function productionServer() {
  const directory=mkdtempSync(join(tmpdir(),'cw1-browser-'));
  const socket=createServer();
  await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));
  const address=socket.address();
  if(!address || typeof address==='string') throw new Error('No local port');
  const port=address.port;
  await new Promise<void>(r=>socket.close(()=>r()));
  const origin='http://127.0.0.1:'+port;
  let child:ReturnType<typeof spawn>|undefined;
  async function stop() {
    if(!child || child.exitCode!==null) return;
    const exited=once(child,'exit');child.kill('SIGTERM');await exited;child=undefined;
  }
  async function start() {
    child=spawn(process.execPath,['dist/server.mjs'],{env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory},stdio:['ignore','pipe','pipe']});
    for(let i=0;i<200;i++) {
      try {if((await fetch(origin+'/api/health')).ok) return;} catch {/* Waiting for server. */}
      if(child.exitCode!==null) throw new Error('Production server exited');
      await new Promise(r=>setTimeout(r,50));
    }
    throw new Error('Production server did not start');
  }
  await start();
  return {origin,start,stop,async close(){await stop();rmSync(directory,{recursive:true,force:true});}};
}
async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_CW1) return;
  mkdirSync('.data/cw1',{recursive:true});
  await page.screenshot({path:'.data/cw1/'+name+'.png'});
}
async function latest(request:APIRequestContext) {
  const workflows=await (await request.get('/api/workflows')).json() as WorkflowRecord[];
  return (await (await request.get('/api/workflows/'+workflows.at(-1)!.id+'/runs')).json() as Run[])[0]!;
}

test('CW.1 daily chat stops, follows up, restarts and recovers from provider failure',async({page,playwright})=>{
  test.setTimeout(120000);
  const server=await productionServer();
  const origin=server.origin;
  const request=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['First response','Late response','Corrected response','Unused','Recovered response'],1200);
  try {
    const p=await (await request.post('/api/providers',{headers:{origin},data:{
      alias:'cw1-fixture',endpoint:f.endpoint,model:'fixture-model',stream:true}})).json() as Provider;
    await page.goto(origin);
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Chat Reconstructed — Conventional AI Messenger');
    await openWorkflowGuide(page);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('region',{name:'Workflow guide'}).getByLabel('Bind provider demo-model').selectOption(p.id);
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const chat=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    const input=()=>chat.getByRole('textbox',{name:'Message'});
    await expect(input()).toBeVisible();
    await capture(page,'01-open');
    await input().fill('FIRST_QUESTION');
    await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('First response',{exact:false}).first()).toBeVisible({timeout:15000});
    await expect(input()).toBeVisible({timeout:15000});
    f.setMode('slow');
    await input().fill('SECOND_QUESTION');await input().press('Enter');
    await expect(chat.getByText('Streaming · uncommitted')).toBeVisible();
    await capture(page,'02-streaming');
    const stoppedId=(await latest(request)).id;
    await chat.getByRole('button',{name:'Stop',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/runs/'+stoppedId)).json()) as Run).status).toBe('cancelled');
    await expect(chat.getByText('Generation stopped. You can send a follow-up.')).toBeVisible();
    await expect(input()).toBeVisible({timeout:15000});
    await capture(page,'03-stopped');
    const stopped=await (await request.get('/api/runs/'+stoppedId)).json() as Run;
    expect(stopped.status).toBe('cancelled');
    expect(stopped.attempts.filter(a=>a.nodeId==='append-assistant' && a.status==='succeeded')).toHaveLength(1);
    f.setMode('stream');
    await input().fill('CORRECTION');await chat.getByRole('button',{name:'Send',exact:true}).click();
    await expect(chat.getByText('Corrected response',{exact:false}).first()).toBeVisible({timeout:15000});
    await expect(input()).toBeVisible({timeout:15000});
    expect(f.requests).toHaveLength(3);
    const corrected=JSON.stringify(f.requests[2]!.body);
    expect(corrected).toContain('FIRST_QUESTION');expect(corrected).toContain('First response');
    expect(corrected).toContain('SECOND_QUESTION');expect(corrected).toContain('CORRECTION');
    expect(corrected).not.toContain('Late response');
    await capture(page,'04-follow-up');
    await server.stop();await server.start();await page.reload();
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    await expect(chat.getByText('Corrected response',{exact:false}).first()).toBeVisible();
    await expect(input()).toBeVisible();
    // Complete the waiting session, then exercise a fresh failed inference.
    await chat.getByText('Session actions').click();
    await chat.getByRole('button',{name:'End session'}).click();
    await expect(chat.getByText('Session ended',{exact:true})).toBeVisible({timeout:15000});
    await expect(input()).toBeVisible({timeout:15000});
    f.setMode('error');
    await input().fill('FAILURE_QUESTION');await input().press('Enter');
    await expect(chat.getByRole('button',{name:'Retry last message'})).toBeVisible({timeout:15000});
    await capture(page,'05-error');
    f.setMode('stream');
    await chat.getByRole('button',{name:'Retry last message'}).click();
    await expect(input()).toBeVisible({timeout:15000});
    await expect.poll(()=>f.requests.length).toBe(5);
    expect(JSON.stringify(f.requests[4]!.body).match(/FAILURE_QUESTION/g)).toHaveLength(1);
    await capture(page,'06-recovered');
    if(process.env.CAPTURE_CW1) writeFileSync('.data/cw1/requests.json',JSON.stringify(f.requests.map(r=>r.body),null,2));
    await chat.getByRole('button',{name:'Stop',exact:true}).click();
  } finally {await request.dispose();await server.close();await f.close();}
});
