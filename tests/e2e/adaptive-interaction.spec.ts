import {test,expect,type APIRequestContext,type Page} from '@playwright/test';
import type {Workflow,WorkflowRecord,Run,Provider} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function create(request:APIRequestContext,id:string,providerId?:string) {
  const graph=await (await request.get('/api/examples/'+id)).json() as Workflow;
  const response=await request.post('/api/workflows',{headers,data:{graph}});
  expect(response.ok(),await response.text()).toBeTruthy();
  const w=await response.json() as WorkflowRecord;
  if(providerId) expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId}})).ok()).toBeTruthy();
  return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
}
async function wait(request:APIRequestContext,id:string,iteration:number) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.attempts.some(a=>a.status==='waiting_for_human' && a.iteration===iteration);
  }).toBeTruthy();
  return run!;
}
async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_C003101) return;
  mkdirSync('docs/images/c003101',{recursive:true});
  await page.screenshot({path:'docs/images/c003101/'+name+'.png'});
}
test('adaptive tutor uses authored actions in the dock and preserves drafts and history',async({page,request})=>{
  test.setTimeout(90000);
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const assessment=(feedback:string,correct=false,assessment='other',task=exercise)=>JSON.stringify({task,feedback,expected:5,correct,assessment});
  const f=await fixture('json',[JSON.stringify({task:exercise,expected:5,topic:'Linear equations',language:'English',difficulty:'standard'}),
    assessment('Nine does not satisfy the equation. Subtract 5 first.',false,'incorrect'),
    assessment('The number is right. Explain how you isolated x.',false,'incomplete'),
    assessment('Subtract 5 from both sides.'),assessment('The left side contains a variable term.'),
    JSON.stringify({action:'language',text:'Russian'}),assessment('Теперь решаем уравнение.',false,'other','Решите 3x + 5 = 20 и объясните решение.'),
    JSON.stringify({action:'offtopic',text:'хочу какать'}),assessment('Можно продолжить или закончить.'),
    assessment('Верно. Вычли 5 и разделили на 3.',true,'correct')]);
  let workflowId:string|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'adaptive-browser',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const w=await create(request,'brain-gym-v3',p.id);workflowId=w.id;
    await page.setViewportSize({width:1920,height:1080});page.setDefaultTimeout(8000);await page.goto('/');await open(page,w);
    const editor=page.locator('.document-editor.visible');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await page.waitForTimeout(500);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await wait(request,w.id,1);
    const region=dock.getByRole('region',{name:'Human interaction'});
    await expect(region).toContainText(exercise);
    await capture(page,'01-initial-desktop');
    await region.getByRole('textbox',{name:'Your input'}).fill('9');
    await dock.getByRole('tab',{name:'Results'}).click();
    await expect(region.getByRole('textbox',{name:'Your input'})).toHaveValue('9');
    await region.getByRole('button',{name:'Check answer'}).click();
    await wait(request,w.id,2);await expect(region).toContainText('Nine does not satisfy');
    await page.setViewportSize({width:1280,height:800});await capture(page,'02-correction-laptop');
    await region.getByRole('textbox',{name:'Your input'}).fill('x = 5');
    await region.getByRole('button',{name:'Check answer'}).click();
    await wait(request,w.id,3);await expect(region).toContainText('Explain how');await capture(page,'05-incomplete-reasoning');
    await region.getByRole('button',{name:'Request hint'}).click();
    await wait(request,w.id,4);await expect(region).toContainText('Subtract 5');await capture(page,'06-hint');
    await region.getByRole('button',{name:'Clarify question'}).click();
    await wait(request,w.id,5);await expect(region).toContainText('variable term');await capture(page,'07-clarification');
    await region.getByRole('textbox',{name:'Your input'}).fill('пиши на русском');
    await region.getByRole('button',{name:'Interpret free text'}).click();
    await wait(request,w.id,6);
    await expect(region).toContainText('Решите');
    await region.getByText('Session state',{exact:true}).click();
    await expect(region).toContainText('Russian');await capture(page,'03-language-and-counters');
    await region.getByText('answers',{exact:true}).scrollIntoViewIfNeeded();
    await capture(page,'10-session-counters');
    await region.getByRole('textbox',{name:'Your input'}).fill('хочу какать');
    await region.getByRole('button',{name:'Interpret free text'}).click();
    await wait(request,w.id,7);await expect(region).toContainText('Можно продолжить');await capture(page,'08-off-topic');
    await page.reload();await expect(dock.getByRole('region',{name:'Human interaction'})).toContainText('Можно продолжить');
    await region.getByText(/Previous interactions/).click();
    await expect(region).toContainText('хочу какать');
    await region.getByRole('textbox',{name:'Your input'}).fill('5. Subtract 5 then divide by 3.');
    await region.getByRole('button',{name:'Check answer'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    const run=(await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[])[0]!;
    expect(run.loops?.['tutor-loop']?.reason).toBe('condition');
    expect(f.requests).toHaveLength(10);await capture(page,'09-completed');
  } finally {
    if(workflowId) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    await f.close();
  }
});
test('adaptive interview uses the same interaction and supports node focus',async({page,request})=>{
  test.setTimeout(60000);
  page.setDefaultTimeout(8000);
  const w=await create(request,'adaptive-interview');
  await page.goto('/');await open(page,w);
  const editor=page.locator('.document-editor.visible');
  const dock=editor.getByRole('complementary',{name:'Operator dock'});
  await page.waitForTimeout(500);
  await editor.getByRole('button',{name:'Run',exact:true}).click();
  await wait(request,w.id,1);
  const region=dock.getByRole('region',{name:'Human interaction'});
  await expect(region).toContainText('What are you trying to achieve?');
  await capture(page,'04-interview');
  await region.getByRole('textbox',{name:'Your input'}).fill('Build a circuit');
  await region.getByRole('button',{name:'Record answer'}).click();await wait(request,w.id,2);
  await region.getByRole('button',{name:'Continue'}).click();await wait(request,w.id,3);
  await expect(region).toContainText('How would you recognize success?');
  await dock.getByRole('button',{name:'Go to waiting node'}).click();
  await expect(dock.getByRole('tab',{name:'Node'})).toHaveAttribute('aria-selected','true');
  await region.getByRole('textbox',{name:'Your input'}).fill('Draft correction');
  await dock.getByRole('button',{name:'Open Node Focus'}).click();
  const focus=page.getByRole('dialog',{name:/Interview interaction.*Node Focus/});
  await expect(focus).toBeVisible();
  await capture(page,'11-interview-focus');
  await expect(focus.getByRole('textbox',{name:'Your input'})).toHaveValue('Draft correction');
  const expandBox=await focus.getByRole('button',{name:'Expand Your input'}).boundingBox();
  const stateBox=await focus.getByText('Session state',{exact:true}).boundingBox();
  expect(expandBox && stateBox && stateBox.y>=expandBox.y+expandBox.height).toBeTruthy();
  await focus.getByRole('button',{name:'Close expanded view'}).click();
  const divider=dock.locator('..').getByRole('separator',{name:'Resize operator dock'});
  await divider.press('ArrowLeft');await divider.press('ArrowRight');
  await expect(region.getByRole('textbox',{name:'Your input'})).toHaveValue('Draft correction');
  await region.getByRole('button',{name:'End interview'}).click();
  await expect(editor.locator('.run-state')).toContainText('succeeded');
});

test('long adaptive tasks keep actions reachable and preserve canvas geometry',async({page,request})=>{
  page.setDefaultTimeout(10000);
  const graph=await (await request.get('/api/examples/adaptive-interview')).json() as Workflow;
  const initial=graph.nodes.find(n=>n.id==='initial')!;
  const state=JSON.parse(String(initial.config.value)) as Record<string,unknown>;
  state.task=('Read the **requirements** and review the expression $x + 1 = 2$.\n\n').repeat(150);
  initial.config.value=JSON.stringify(state);
  graph.name='Long adaptive task';
  const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
  await page.goto('/');await open(page,w);
  const editor=page.locator('.document-editor.visible');
  await page.waitForTimeout(500);
  await editor.getByRole('button',{name:'Run',exact:true}).click();
  await wait(request,w.id,1);
  const dock=editor.getByRole('complementary',{name:'Operator dock'});
  const region=dock.getByRole('region',{name:'Human interaction'});
  await expect(region.locator('.adaptive-task')).toBeVisible();
  const task=region.locator('.adaptive-task');
  expect(await task.evaluate(el=>el.scrollHeight>el.clientHeight)).toBeTruthy();
  await region.getByRole('textbox',{name:'Your input'}).fill('Long task answer');
  await region.getByRole('button',{name:'Record answer'}).click();
  await wait(request,w.id,2);
  await expect(region.getByText('Answer recorded.')).toBeVisible();
  const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
  expect(saved.definition.nodes.map(n=>[n.id,n.position,n.size])).toEqual(graph.nodes.map(n=>[n.id,n.position,n.size]));
  await region.getByRole('button',{name:'End interview'}).click();
  await expect(editor.locator('.run-state')).toContainText('succeeded');
});
