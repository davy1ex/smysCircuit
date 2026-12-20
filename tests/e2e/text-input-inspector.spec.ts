import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord} from '@circuits/contracts';

test('Text Input is editable immediately in Inspect and survives reload',async({page,request,baseURL})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const source=graph.nodes.find(n=>n.type==='core.text')!;
  const response=await request.post('/api/workflows',{headers:{origin:baseURL!},data:{graph}});
  expect(response.ok()).toBeTruthy();
  const workflow=await response.json() as WorkflowRecord;
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('[data-workflow-id='+JSON.stringify(workflow.id)+']')
    .locator('.workflow-open, .card-open').click();
  await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true}))
    .toHaveAttribute('data-workflow-id',workflow.id);
  const editor=page.locator('.document-editor.visible');
  const selectInput=()=>editor.locator('.node-header strong').getByText(source.label,{exact:true}).click();
  const dock=editor.getByRole('complementary',{name:'Operator dock'});
  const input=dock.getByRole('textbox',{name:source.label+' Text'});
  await selectInput();
  await expect(input).toBeVisible();
  const value='First line\n'+('A longer task. '.repeat(30));
  await input.fill(value);
  await expect.poll(async()=>{
    const saved=await (await request.get('/api/workflows/'+workflow.id)).json() as WorkflowRecord;
    return saved.definition.nodes.find(n=>n.id===source.id)?.config.text;
  }).toBe(value);
  await page.reload();
  await selectInput();
  await expect(input).toHaveValue(value);
});
