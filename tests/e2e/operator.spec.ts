import {test,expect} from '@playwright/test';
import type {APIRequestContext,Page} from '@playwright/test';
import type {Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const origin='http://127.0.0.1:4399';
async function post(request:APIRequestContext,path:string,data:unknown) {
  const res=await request.post('/api'+path,{headers:{origin},data});
  expect(res.ok(),await res.text()).toBeTruthy();return res.json();
}
async function example(request:APIRequestContext,key:string,providerId:string,controls:Record<string,string>) {
  const graph=await (await request.get('/api/examples/'+key)).json() as Workflow;
  for(const node of graph.nodes) {
    const controlId=controls[node.id];
    if(controlId) node.operator=[{controlId,label:node.id==='evaluate'?'Feedback':node.label,order:node.id==='topic'||node.id==='input'?0:10}];
  }
  const w=await post(request,'/workflows',{graph}) as WorkflowRecord;
  const r=await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers:{origin},data:{providerId}});
  expect(r.ok()).toBeTruthy();return w;
}
async function open(page:Page,w:WorkflowRecord) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
  await expect(visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(w.id)+']')).toHaveAttribute('aria-selected','true');
}
const visible=(page:Page)=>page.locator('.document-editor.visible');
async function status(request:APIRequestContext,id:string,status:string) {
  let run:Run|undefined;
  await expect.poll(async()=>{
    run=(await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[])[0];
    return run?.status;
  }).toBe(status);
  return run!;
}
test('operator Brain Gym shares drafts and execution across modes and isolates workflows',async({page,request})=>{
  const exercise='Solve 3x + 5 = 20. Explain your reasoning.';
  const feedback='# Feedback\n\n| Step | Result |\n| --- | --- |\n| Divide | $x=5$ |';
  const f=await fixture('stream',[exercise,feedback],900);
  try {
    const p=await post(request,'/providers',{alias:'operator-fixture',endpoint:f.endpoint,model:'fixture',stream:true}) as {id:string};
    const brain=await example(request,'brain-gym',p.id,{topic:'text',evaluate:'response'});
    const hello=await example(request,'hello-intelligence',p.id,{input:'text',llm:'response'});
    await page.goto('/');await open(page,brain);await open(page,hello);
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    const op=visible(page).getByRole('main',{name:'Operator workspace'});
    await expect(op.getByRole('textbox',{name:'Learning Topic'})).toBeVisible();
    expect(f.requests).toHaveLength(0);
    await op.getByRole('textbox',{name:'Learning Topic'}).fill('Linear equations');
    await visible(page).getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(1);
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    const waiting=await status(request,brain.id,'waiting_for_human');
    await expect(visible(page).getByRole('textbox',{name:'Original proposal'})).toHaveValue(exercise);
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('');
    await expect(op.getByText(feedback,{exact:true})).toHaveCount(0);
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-brain-before.png'});
    await op.getByRole('textbox',{name:'Your answer'}).fill('Subtract 5 and divide by 3. x = 5.');
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    await expect(visible(page).getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(hello.id)+']').click();
    await expect(visible(page).getByRole('button',{name:'Editor',exact:true})).toHaveAttribute('aria-pressed','true');
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(visible(page).getByRole('textbox',{name:'Task'})).toBeVisible();
    await expect(visible(page).getByRole('button',{name:'Stop',exact:true})).toBeDisabled();
    await visible(page).locator('[role=tab][data-workflow-id='+JSON.stringify(brain.id)+']').click();
    await visible(page).getByRole('button',{name:'Operator',exact:true}).click();
    await expect(op.getByRole('textbox',{name:'Your answer'})).toHaveValue('Subtract 5 and divide by 3. x = 5.');
    await op.getByRole('button',{name:'Submit answer'}).click();
    await expect(op.getByText('Streaming · uncommitted')).toBeVisible();
    const done=await status(request,brain.id,'succeeded');
    await expect(op.getByText('Committed artifact')).toBeVisible();
    await expect(op.getByRole('heading',{name:'Feedback',level:2})).toBeVisible();
    expect(f.requests).toHaveLength(2);
    expect(done.attempts.find(a=>a.nodeId==='evaluate')?.inputs.input?.[0]?.value).toBe('Subtract 5 and divide by 3. x = 5.');
    const interaction=waiting.attempts.find(a=>a.interaction)?.interaction;
    if(!interaction) throw new Error('Missing waiting interaction');
    const duplicate=await request.post('/api/workflows/'+brain.id+'/runs/'+waiting.id+'/interactions/'+interaction.id,{headers:{origin},data:{action:'submit',value:'again'}});
    expect(duplicate.ok()).toBeFalsy();
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-brain-after.png'});
    await op.getByRole('button',{name:'Expand Feedback'}).click();
    await expect(page.getByRole('dialog',{name:'Feedback'}).locator('table')).toBeVisible();
    if(process.env.CAPTURE_C0035) await page.screenshot({path:'docs/images/c0035-markdown.png'});
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await visible(page).getByRole('button',{name:'Editor',exact:true}).click();
    await expect(visible(page).locator('.react-flow__node')).toHaveCount(brain.definition.nodes.length);
    await page.reload();
    await expect(visible(page).getByRole('button',{name:'Editor',exact:true})).toHaveAttribute('aria-pressed','true');
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});
