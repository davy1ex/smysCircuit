import {openOperator} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import type {Provider,Run,Workflow} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {openActions} from './helpers.ts';

async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0052) {
    mkdirSync('docs/images/c0052',{recursive:true});
    await page.screenshot({path:'docs/images/c0052/'+name+'.png'});
  }
}
test('component discovery, presets and detector use the ordinary workspace',async({page,request})=>{
  test.setTimeout(60000);
  page.setDefaultTimeout(6000);
  const f=await fixture('json',['{"position":"support"}','{"position":"oppose"}']);
  try {
    const origin='http://127.0.0.1:4399';
    const response=await request.post('/api/providers',{headers:{origin},data:{alias:'workshop-fixture',endpoint:f.endpoint,model:'fixture',stream:false}});
    const provider=await response.json() as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'New',exact:true}).click();
    const create=page.getByRole('dialog',{name:'New circuit'});
    await create.getByLabel('Name',{exact:true}).fill('Workshop test circuit');
    await create.getByRole('button',{name:'Create',exact:true}).click();
    await expect(page.getByRole('tab',{name:'Workshop test circuit'})).toBeVisible();
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Components',exact:true}).click();
    const library=page.getByRole('complementary',{name:'Node library'});
    await library.getByLabel('Search components').fill('Position Comparator');
    await expect(library.getByText('The Flip-Flop Detector / Переобувометр compares two explicit positions.')).toBeVisible();
    await shot(page,'01-component-discovery');
    await library.getByTitle('Add Position Comparator').click();
    await expect(editor.locator('.react-flow__node').filter({hasText:'Position Comparator'})).toBeVisible();
    await editor.getByRole('button',{name:'Components',exact:true}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(350);
    await shot(page,'02-comparator-canvas');
    await editor.getByRole('button',{name:'Components',exact:true}).click();
    await library.getByLabel('Search components').fill('LLM Inference');
    await library.getByTitle('Add LLM Inference',{exact:true}).click();
    await library.getByRole('button',{name:'Collapse library'}).click();
    const selected=editor.locator('.react-flow__node.selected');
    await selected.getByRole('button',{name:'Read response'}).click();
    const sourceFocus=page.getByRole('dialog',{name:/Node Focus/});
    await sourceFocus.getByRole('textbox',{name:'LLM Inference System instructions'}).fill('Review the logic and identify counterexamples.');
    await sourceFocus.getByRole('button',{name:'Close expanded view'}).click();
    await openActions(editor);
    await editor.getByRole('button',{name:'Save as preset'}).click();

    const dialog=page.getByRole('dialog',{name:'Save component preset'});
    await dialog.getByLabel('Name',{exact:true}).fill('Logic Auditor');
    await dialog.getByLabel('System instructions').check();

    await shot(page,'03-save-preset');
    await dialog.getByRole('button',{name:'Save preset'}).click();

    await library.getByLabel('Search components').fill('Logic Auditor');
    await expect(library.locator('.library-item').filter({hasText:'Logic Auditor'})).toBeVisible();
    await shot(page,'04-reuse-preset');
    const llms=editor.locator('.react-flow__node').filter({hasText:'LLM Inference'});
    const before=await llms.count();
    await library.locator('.library-item').filter({hasText:'Logic Auditor'}).click();
    await expect(llms).toHaveCount(before+1);
    await editor.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(350);
    await shot(page,'08-inserted-preset');
    await llms.last().getByRole('button',{name:'Read response'}).click();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await focus.getByRole('textbox',{name:'LLM Inference System instructions'}).fill('Audit counterexamples.');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    const stored=await (await request.get('/api/component-presets')).json() as {config:Record<string,unknown>}[];
    expect(stored.find(p=>p.config.systemPrompt!==undefined)?.config.systemPrompt).toBe('Review the logic and identify counterexamples.');
    await library.getByRole('button',{name:'Manage preset Logic Auditor'}).click();
    const manage=page.getByRole('dialog',{name:'Manage component preset'});
    await manage.getByLabel('Name').fill('Logic Reviewer');
    await manage.getByRole('button',{name:'Rename'}).click();
    await library.getByLabel('Search components').fill('Logic Reviewer');
    await expect(library.locator('.library-item').filter({hasText:'Logic Reviewer'})).toBeVisible();
    await page.getByRole('button',{name:'New',exact:true}).click();
    await page.getByRole('dialog',{name:'New circuit'}).getByRole('button',{name:/Flip-Flop Detector/}).click();
    await openOperator(page);
    const guide=editor.getByRole('region',{name:'Workflow guide'});
    for(const alias of ['demo-a','demo-b']) await guide.getByLabel('Bind provider '+alias).selectOption(provider.id);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>{
      const workflows=await (await request.get('/api/workflows')).json() as {id:string;definition:Workflow}[];
      const current=workflows.at(-1)!;
      const runs=await (await request.get('/api/workflows/'+current.id+'/runs')).json() as Run[];
      return runs[0]?.status;
    },{timeout:30000}).toBe('succeeded');
    await page.setViewportSize({width:1920,height:1080});
    await editor.getByRole('button',{name:'Fit View'}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('heading',{name:'Comparison',exact:true}).scrollIntoViewIfNeeded();
    await expect(dock.getByText('Comparison: categorical reversal.',{exact:false})).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page,'05-completed-detector');
    expect(f.requests).toHaveLength(2);
  } finally {await f.close();}
});

test('unavailable imported component remains visible and blocks execution',async({page,request})=>{
  const graph=await (await request.get('/api/examples/flip-flop-detector')).json() as Workflow;
  graph.name='Unavailable component example';
  graph.nodes.find(n=>n.id==='compare')!.type='missing.comparator';
  await page.goto('/');
  const editor=page.locator('.document-editor.visible');
  await editor.locator('input[type=file]').setInputFiles({name:'unavailable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(graph))});
  await expect(page.getByRole('tab',{name:'Unavailable component example'})).toBeVisible();
  await editor.getByRole('button',{name:'Fit View'}).click();
  await expect(editor.getByText(/Unsupported missing.comparator/)).toBeAttached();
  await editor.getByRole('button',{name:'Run',exact:true}).click();
  await expect(page.getByText(/Unknown component or version: missing.comparator/).first()).toBeVisible();
  await shot(page,'06-unavailable-component');
});

test('MultiChat comparison fits the narrow operator dock',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('stream',['Engineer response','Critic response','Inventor response'],5);
  let runId:string|undefined;
  try {
    const origin='http://127.0.0.1:4399';
    const response=await request.post('/api/providers',{headers:{origin},data:{alias:'narrow-fixture',endpoint:f.endpoint,model:'fixture',stream:true}});
    const provider=await response.json() as Provider;
    await page.goto('/');
    await page.getByRole('button',{name:'New',exact:true}).click();
    await page.getByRole('dialog',{name:'New circuit'}).getByRole('button',{name:/MultiChat.*example/}).click();
    const editor=page.locator('.document-editor.visible');
    await openOperator(page);
    const binding=editor.getByLabel('Bind provider demo-model');
    await expect.poll(async()=>{
      if(await binding.inputValue()!==provider.id) await binding.selectOption(provider.id);
      const workflows=await (await request.get('/api/workflows')).json() as {id:string}[];
      const saved=await (await request.get('/api/workflows/'+workflows.at(-1)!.id+'/provider-bindings')).json() as Record<string,string>;
      return saved['demo-model'];
    },{timeout:10000}).toBe(provider.id);
    await editor.getByRole('button',{name:'Conversation',exact:true}).click();
    const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await view.getByRole('button',{name:'Run workflow'}).click();
    await expect.poll(async()=>{
      const active=await (await request.get('/api/execution/active')).json() as {run?:{id:string}};
      runId=active.run?.id;return !!runId;
    }).toBe(true);
    const human=view.getByRole('region',{name:'Human interaction'});
    await human.getByRole('textbox',{name:'Message'}).fill('Compare a proposal.');
    for(const checkbox of await human.getByRole('checkbox').all()) await checkbox.check();
    await human.getByRole('button',{name:'Send',exact:true}).click();
    await expect(view.locator('.conversation-panel')).toHaveCount(3);
    await expect(view.getByText('Inventor response',{exact:false})).toBeVisible();
    await view.getByRole('button',{name:'Back to graph'}).click();
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    const separator=editor.getByRole('separator',{name:'Resize operator dock'});
    await separator.focus();
    for(let i=0;i<20;i++) await page.keyboard.press('ArrowRight');
    await dock.getByRole('region',{name:'Conversation'}).scrollIntoViewIfNeeded();
    const panels=dock.locator('.conversation-panel');
    await expect(panels).toHaveCount(3);
    const boxes=await panels.evaluateAll(els=>els.map(el=>({width:el.getBoundingClientRect().width,scroll:el.scrollWidth,client:el.clientWidth})));
    expect(boxes.every(b=>b.scroll<=b.client+1)).toBe(true);
    const bounds=await dock.boundingBox();
    expect(bounds!.width).toBeLessThanOrEqual(300);
    const send=await dock.getByRole('button',{name:'Send',exact:true}).boundingBox();
    expect(send).toBeTruthy();
    expect(send!.x+send!.width).toBeLessThanOrEqual(bounds!.x+bounds!.width);
    await shot(page,'07-multichat-narrow-dock');
  } finally {
    if(runId) {
      await request.post('/api/runs/'+runId+'/cancel',{headers:{origin:'http://127.0.0.1:4399'}});
      await expect.poll(async()=>((await (await request.get('/api/execution/active')).json()) as {run:unknown}).run).toBeNull();
    }
    await f.close();
  }
});
