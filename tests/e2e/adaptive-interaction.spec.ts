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
const intent=(overrides:Record<string,unknown>={})=>({
  hasAnswer:false,answer:'',assistance:'none',language:'',difficulty:'',topic:'',
  changeLanguage:false,changeDifficulty:false,changeTopic:false,
  advance:false,correctPrior:false,end:false,offTopic:false,...overrides
});
test('adaptive tutor presents one input and adapts the next task and clarification',async({page,request})=>{
  test.setTimeout(90000);
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const russian='Решите 3x + 5 = 20. Объясните решение.';
  const evaluation=(overrides:Record<string,unknown>={})=>({
    task:russian,feedback:'Вычтите 5 из обеих частей.',expected:5,newTask:false,acceptLanguage:false,
    difficulty:'standard',topic:'Linear equations',correct:false,assessment:'other',...overrides
  });
  const f=await fixture('json',[
    JSON.stringify({task:exercise,expected:5,topic:'Linear equations',language:'English',difficulty:'standard'}),
    JSON.stringify(intent({changeLanguage:true,language:'Russian',assistance:'clarify'})),
    JSON.stringify(evaluation({acceptLanguage:true})),
    JSON.stringify(intent({hasAnswer:true,answer:'5. Вычитаем 5 и делим на 3.'})),
    JSON.stringify(evaluation({feedback:'Верно.',correct:true,assessment:'correct'}))
  ]);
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
    await expect(region.getByRole('button',{name:'Continue',exact:true})).toBeVisible();
    await expect(region.getByRole('button',{name:'Clarify question'})).toHaveCount(0);
    await expect(region.getByRole('button',{name:'Cancel run'})).toHaveCount(0);
    await capture(page,'correction-tutor-initial');
    await region.getByRole('textbox',{name:'Your input'}).fill('пиши на русском и поясни вопрос');
    await dock.getByRole('tab',{name:'Results'}).click();
    await expect(region.getByRole('textbox',{name:'Your input'})).toHaveValue('пиши на русском и поясни вопрос');
    await region.getByRole('button',{name:'Continue',exact:true}).click();
    await wait(request,w.id,2);
    await expect(region).toContainText(russian);await expect(region).toContainText('Вычтите 5');
    await page.setViewportSize({width:1280,height:800});await capture(page,'correction-tutor-russian');
    await region.getByRole('textbox',{name:'Your input'}).fill('5. Вычитаем 5 и делим на 3.');
    await region.getByRole('button',{name:'Continue',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(5);
  } finally {
    if(workflowId) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    await f.close();
  }
});
test('adaptive interview shares controls, focus and persisted presentation',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('json',[
    JSON.stringify(intent({changeLanguage:true,language:'Russian',assistance:'clarify'})),
    JSON.stringify({task:'Что вы хотите достичь?',feedback:'Опишите результат.',acceptLanguage:true})
  ]);
  let workflowId:string|undefined;
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'interview-browser',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const w=await create(request,'adaptive-interview',p.id);workflowId=w.id;
    page.setDefaultTimeout(8000);await page.goto('/');await open(page,w);
    const editor=page.locator('.document-editor.visible');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await page.waitForTimeout(500);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await wait(request,w.id,1);
    const region=dock.getByRole('region',{name:'Human interaction'});
    await expect(region).toContainText('What are you trying to achieve?');
    await region.getByRole('textbox',{name:'Your input'}).fill('Пиши на русском и уточни вопрос');
    await region.getByRole('button',{name:'Continue',exact:true}).click();
    await wait(request,w.id,2);await expect(region).toContainText('Что вы хотите достичь?');
    await dock.getByRole('button',{name:'Go to waiting node'}).click();
    await dock.getByRole('button',{name:'Open Node Focus'}).click();
    const focus=page.getByRole('dialog',{name:/Session interaction.*Node Focus/});
    await expect(focus).toBeVisible();
    await focus.getByRole('textbox',{name:'Your input'}).fill('Draft correction');
    await capture(page,'correction-interview-focus');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await expect(region.getByRole('textbox',{name:'Your input'})).toHaveValue('Draft correction');
    await region.getByRole('button',{name:'End session'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(2);
  } finally {
    if(workflowId) {
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string;workflowId:string}};
      if(active.run?.workflowId===workflowId) await request.post('/api/runs/'+active.run.id+'/cancel',{headers,data:{}});
    }
    await f.close();
  }
});

test('long adaptive tasks keep actions reachable and preserve canvas geometry',async({page,request})=>{
  page.setDefaultTimeout(10000);
  const f=await fixture('json',[]);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'long-interview-browser',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const graph=await (await request.get('/api/examples/adaptive-interview')).json() as Workflow;
    const initial=graph.nodes.find(n=>n.id==='initial')!;
    const state=JSON.parse(String(initial.config.value)) as Record<string,unknown>;
    state.task=('Read the **requirements** and review the expression $x + 1 = 2$.\n\n').repeat(150);
    initial.config.value=JSON.stringify(state);
    graph.name='Long adaptive task';
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}})).ok()).toBeTruthy();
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
    const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
    expect(saved.definition.nodes.map(n=>[n.id,n.position,n.size])).toEqual(graph.nodes.map(n=>[n.id,n.position,n.size]));
    await region.getByRole('button',{name:'End session'}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(0);
  } finally {await f.close();}
});
