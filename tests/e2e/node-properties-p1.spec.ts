import {test,expect,type Page,type APIRequestContext} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider,Run} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {mkdirSync} from 'node:fs';

test.use({viewport:{width:1440,height:900}});
const headers={origin:'http://127.0.0.1:4399'};
const editor=(page:Page)=>page.locator('.document-editor.visible');
const card=(page:Page,id:string)=>editor(page).locator('.react-flow__node[data-id='+JSON.stringify(id)+']');
const dock=(page:Page)=>editor(page).getByRole('complementary',{name:'Operator dock'});
async function create(request:APIRequestContext,graph:Workflow) {
  const response=await request.post('/api/workflows',{headers,data:{graph}});
  expect(response.ok()).toBeTruthy();return await response.json() as WorkflowRecord;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+']').locator('.workflow-open, .card-open').click();
  await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',w.id);
}
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_P1) {
    mkdirSync('docs/images/node-properties-p1',{recursive:true});
    await page.screenshot({path:'docs/images/node-properties-p1/'+name+'.png'});
  }
}

test('chat state and human specification have matching inspect and focus provenance',async({page,request})=>{
  page.setDefaultTimeout(6000);
  const graph=await (await request.get('/api/examples/chat-reconstructed')).json() as Workflow;
  const w=await create(request,graph);
  await open(page,w);
  await card(page,'state').locator('.node-header').click();
  await expect(dock(page)).toContainText('Initial state');
  await expect(dock(page)).toContainText('Up to 10 iterations');
  await expect(dock(page)).toContainText('Initial conversation');
  await shot(page,'01-state-inspect');
  await dock(page).getByRole('button',{name:'Open Node Focus'}).click();
  const focus=page.getByRole('dialog',{name:/Node Focus/});
  await expect(focus).toContainText('Up to 10 iterations');
  await shot(page,'02-state-focus');
  await focus.getByRole('button',{name:'Close expanded view'}).click();
  await card(page,'human').locator('.node-header').click();
  await expect(dock(page)).toContainText('Task and actions come from the connected specification');
  await shot(page,'07-human-inspect');
  await dock(page).getByText('Progress label',{exact:true}).fill('Round');
  await dock(page).getByRole('button',{name:'Open Node Focus'}).click();
  await expect(focus.getByRole('textbox',{name:'Human message Progress label'})).toHaveValue('Round');
  await shot(page,'03-human-focus');
  await focus.getByRole('button',{name:'Close expanded view'}).click();
  await expect.poll(async()=>{
    const r=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
    return r.definition.nodes.find(n=>n.id==='human')?.config.progressLabel;
  }).toBe('Round');
  await page.reload();
  await expect(card(page,'human')).toBeAttached();
});

test('legacy exposure, connected fallback and structured committed and failed results',async({page,request})=>{
  test.setTimeout(60000);
  page.setDefaultTimeout(6000);
  const f=await fixture('json',['{"correct":true}','{"correct":true}','plain response','not json']);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'p1-fixture',endpoint:f.endpoint,model:'fixture',stream:false}})).json() as Provider;
    const g=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
    for(const n of g.nodes) delete n.operator;
    const input=g.nodes.find(n=>n.id==='input')!;
    g.nodes.push({...input,id:'system',label:'System source',position:{x:input.position.x,y:input.position.y+300},config:{text:'Connected instructions'}});
    g.edges.push({id:'system-wire',source:'system',sourcePort:'text',target:'llm',targetPort:'system',enabled:true,order:0});
    g.nodes.push({id:'structured',type:'core.structured-llm',version:'1.0.0',label:'Structured Inference',position:{x:input.position.x,y:input.position.y+600},
      config:{profileAlias:'demo-model',systemPrompt:'Return JSON',schema:'{"type":"object","properties":{"correct":{"type":"boolean"}},"required":["correct"],"additionalProperties":false}',mode:'local'}});
    g.edges.push({id:'structured-input',source:'input',sourcePort:'text',target:'structured',targetPort:'input',enabled:true,order:0});
    const w=await create(request,g);
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await open(page,w);
    await card(page,'viewer').locator('.node-header').click();
    await expect(dock(page)).toContainText('text');
    await shot(page,'08-viewer-inspect');
    await card(page,'llm').locator('.node-header').click();
    await expect(dock(page)).toContainText('System source / text');
    await dock(page).locator('summary').filter({hasText:'System instructions'}).first().click();
    await dock(page).getByText('Saved local fallback').click();
    await expect(dock(page).getByRole('textbox',{name:'LLM Inference System instructions'})).toHaveValue('Answer concisely.');
    await dock(page).locator('.operator-scroll').evaluate(el=>{el.scrollTop=0;});
    await shot(page,'04-connected-inspect');
    await dock(page).getByRole('button',{name:'Open Node Focus'}).click();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await expect(focus).toContainText('System source / text');
    await focus.getByText('Saved local fallback').click();
    await focus.getByRole('textbox',{name:'LLM Inference System instructions'}).fill('Updated fallback');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await dock(page).getByText('Operator controls',{exact:true}).click();
    await dock(page).getByRole('checkbox',{name:'system · input'}).check();
    await expect.poll(async()=>{
      const r=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
      return r.definition.nodes.find(n=>n.id==='llm')?.operator?.length;
    }).toBe(2);
    await dock(page).getByRole('tab',{name:'Operate'}).click();
    await expect(dock(page).getByRole('heading',{name:input.label})).toBeVisible();
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>{
      const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
      return runs[0]?.status;
    },{timeout:30000}).toBe('succeeded');
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await card(page,'structured').locator('.node-header').click();
    await expect(card(page,'structured')).toContainText('Committed');
    await expect(card(page,'structured')).toContainText('"correct": true');
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await shot(page,'05-structured-committed');
    await dock(page).getByRole('tab',{name:'Results'}).click();
    await dock(page).getByRole('button',{name:/Structured Inference/}).click();
    await expect(dock(page).getByText('core.structured-json@1.0.0 value · Committed artifact')).toBeVisible();
    await editor(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>{
      const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as Run[];
      return runs[0]?.status;
    },{timeout:30000}).toBe('failed');
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await card(page,'structured').locator('.node-header').click();
    await expect(card(page,'structured')).toContainText('Failed');
    await expect(editor(page).locator('.run-state')).toContainText('failed');
    await editor(page).getByRole('button',{name:'Fit View'}).click();
    await shot(page,'06-structured-failed');
    expect(f.requests).toHaveLength(3);
    const messages=f.requests.find(r=>JSON.stringify(r.body).includes('Connected instructions'));
    expect(messages).toBeTruthy();
  } finally {await f.close();}
});
