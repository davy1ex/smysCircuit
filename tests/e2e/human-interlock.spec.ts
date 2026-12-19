import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {Run,WorkflowRecord} from '@circuits/contracts';
import {writeFileSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const r=await request.post('/api'+path,{headers:{origin},data});
  expect(r.ok(),await r.text()).toBeTruthy();return r.json();
}
async function example(request:APIRequestContext,id:string,providerId:string) {
  const graph=await (await request.get('/api/examples/'+id)).json();
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const r=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId}});
  expect(r.ok()).toBeTruthy();return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expect(page.getByRole('tab',{name:w.definition.name,exact:true})).toHaveAttribute('aria-selected','true');
}
const editor=(page:Page)=>page.locator('.document-editor.visible');
async function pending(request:APIRequestContext,id:string) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.status;
  }).toBe('waiting_for_human');
  return run!;
}
async function finished(request:APIRequestContext,id:string) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.status;
  }).toBe('succeeded');
  return run!;
}
async function prepareCapture(page:Page,panDown=false) {
  await expect(editor(page).locator('.react-flow__node').first()).toBeVisible();
  await page.getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(400);
  await page.getByRole('button',{name:'Zoom In'}).click();
  await page.getByRole('button',{name:'Zoom In'}).click();
  if(panDown) {
    await page.mouse.move(1100,550);await page.mouse.down();
    await page.mouse.move(1100,710,{steps:10});await page.mouse.up();
  }
  await page.waitForTimeout(800);
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
}
async function capture(page:Page,path:string) {
  await expect(editor(page).locator('.circuit-card.running')).toHaveCount(0);
  await expect(editor(page).locator('.circuit-card.waiting_for_human')).toHaveCount(1);
  await page.getByRole('button',{name:'Toggle execution console'}).click();
  await page.waitForTimeout(400);
  await page.screenshot({path});
}
test('Human Interlock pauses, survives workspace changes and forwards only the edited task',async({page,request})=>{
  const proposal='Implement a complete application and generate code.';
  const approved='Discuss the idea and its alternatives. Do not write implementation plans, generate code, or start development.';
  const f=await fixture('json',[proposal,'Discussion of alternatives.',proposal,proposal]);
  try {
    const p=await post(request,'/providers',{alias:'interlock-browser',endpoint:f.endpoint,model:'fixture',stream:false}) as {id:string};
    const w=await example(request,'human-interlock',p.id);
    const other=await example(request,'brain-gym',p.id);
    await page.goto('/');await open(page,w);await open(page,other);
    await page.getByRole('tab',{name:w.definition.name,exact:true}).click();
    if(process.env.CAPTURE_C003) await prepareCapture(page);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    const waiting=await pending(request,w.id);
    await expect(editor(page).getByRole('region',{name:'Human interaction'}).getByRole('paragraph').filter({hasText:proposal})).toBeVisible();
    expect(f.requests).toHaveLength(1);
    expect(waiting.attempts.find(a=>a.nodeId==='executor')?.status).toBe('queued');
    if(process.env.CAPTURE_C003) await capture(page,'docs/images/c003-human-interlock.png');
    await page.getByRole('tab',{name:other.definition.name,exact:true}).click();
    await expect(page.getByRole('button',{name:'Waiting for human'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await expect(page.getByRole('button',{name:'Run',exact:true})).toBeDisabled();
    await page.getByRole('button',{name:'Close '+w.definition.name}).click();
    await page.getByRole('button',{name:'Waiting for human'}).click();
    await expect(editor(page).getByRole('region',{name:'Human interaction'}).getByRole('paragraph').filter({hasText:proposal})).toBeVisible();
    await page.reload();
    await expect(editor(page).getByRole('region',{name:'Human interaction'}).getByRole('paragraph').filter({hasText:proposal})).toBeVisible();
    await editor(page).getByRole('textbox',{name:'Edited task'}).fill(approved);
    await editor(page).getByRole('button',{name:'Approve edited'}).click();
    const done=await finished(request,w.id);
    expect(f.requests).toHaveLength(2);
    expect((f.requests[1]!.body.messages as {role:string;content:string}[]).at(-1)?.content).toBe(approved);
    expect(done.attempts.find(a=>a.nodeId==='gate')?.interaction?.request.value.value).toBe(proposal);
    expect(done.attempts.find(a=>a.nodeId==='executor')?.inputs.input?.[0]?.value).toBe(approved);
    if(process.env.CAPTURE_C003) writeFileSync('docs/images/c003-interlock-evidence.json',JSON.stringify({
      source:'Production browser test with deterministic loopback provider',
      waiting:{status:waiting.status,calls:waiting.calls,executor:waiting.attempts.find(a=>a.nodeId==='executor')?.status},
      original:done.attempts.find(a=>a.nodeId==='gate')?.interaction?.request.value.value,
      action:done.attempts.find(a=>a.nodeId==='gate')?.interaction?.action,
      executorInput:done.attempts.find(a=>a.nodeId==='executor')?.inputs.input?.[0]?.value,
      requests:f.requests.map(r=>r.body)
    },null,2)+'\n');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await pending(request,w.id);
    await editor(page).getByRole('button',{name:'Reject',exact:true}).click();
    await expect(editor(page).locator('.run-state')).toContainText('cancelled');
    expect(f.requests).toHaveLength(3);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await pending(request,w.id);
    await editor(page).getByRole('button',{name:'Approve original'}).click();
    await finished(request,w.id);expect(f.requests).toHaveLength(5);
    expect((f.requests[4]!.body.messages as {content:string}[]).at(-1)?.content).toBe(proposal);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await pending(request,w.id);
    await page.getByRole('tab',{name:other.definition.name,exact:true}).click();
    await expect(page.getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await page.getByRole('tab',{name:w.definition.name,exact:true}).click();
    await page.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(editor(page).locator('.run-state')).toContainText('cancelled');
    expect(f.requests).toHaveLength(6);
  } finally {await f.close();}
});
test('Brain Gym submits an independent answer with the original exercise as explicit context',async({page,request})=>{
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const answer='Subtract 5, then divide by 3. x = 5.';
  const f=await fixture('json',[exercise,'Your subtraction and division are correct.',exercise]);
  try {
    const p=await post(request,'/providers',{alias:'brain-browser',endpoint:f.endpoint,model:'fixture',stream:false}) as {id:string};
    const w=await example(request,'brain-gym',p.id);
    await page.goto('/');await open(page,w);
    if(process.env.CAPTURE_C003) await prepareCapture(page,true);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await pending(request,w.id);
    await expect(editor(page).getByRole('region',{name:'Human interaction'}).getByRole('paragraph').filter({hasText:exercise})).toBeVisible();
    expect(f.requests).toHaveLength(1);
    await expect(editor(page).getByRole('button',{name:'Submit answer'})).toBeDisabled();
    if(process.env.CAPTURE_C003) await capture(page,'docs/images/c003-brain-gym.png');
    await editor(page).getByRole('textbox',{name:'Your answer'}).fill(answer);
    await editor(page).getByRole('button',{name:'Submit answer'}).click();
    const done=await finished(request,w.id);
    expect(f.requests).toHaveLength(2);
    const messages=f.requests[1]!.body.messages as {role:string;content:string}[];
    const envelope=JSON.parse(messages.at(-1)!.content.split('\n').slice(1).join('\n')) as {request:string;additionalContext:{text:string}[]};
    expect(envelope.request).toBe(answer);
    expect(envelope.additionalContext[0]?.text).toBe(exercise);
    expect(messages.some(m=>m.content.includes(exercise))).toBeTruthy();
    expect(done.attempts.find(a=>a.nodeId==='evaluate')?.inputs.input?.[0]?.value).toBe(answer);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await pending(request,w.id);
    await editor(page).getByRole('button',{name:'Cancel',exact:true}).click();
    await expect(editor(page).locator('.run-state')).toContainText('cancelled');
    expect(f.requests).toHaveLength(3);
  } finally {await f.close();}
});
