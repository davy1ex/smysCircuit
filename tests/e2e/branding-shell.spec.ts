import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {openWorkflow as openPipeline} from './helpers/workflow-navigation.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function openWorkflow(page:Page,name:string) {
  await openPipeline(page,name);
}
test('registry library previews, search, details, bookmarks and view preferences',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'Components',exact:true}).click();
  const library=page.getByRole('complementary',{name:'Node library'});
  await expect(library.getByRole('button',{name:'Preview',exact:true})).toHaveAttribute('aria-pressed','true');
  await library.getByLabel('Search components').fill('finite numeric source');
  await expect(library.locator('.library-item')).toHaveCount(1);
  await library.getByLabel('Search components').fill('sampling-config');
  await expect(library.locator('.library-item')).toHaveCount(2);
  await library.getByLabel('Search components').fill('LLM Inference');
  const preview=library.locator('.library-card').filter({has:page.getByRole('button',{name:'Details for LLM Inference'})}).locator('.component-preview');
  await expect(preview).toContainText('core.sampling-config@1.0.0');
  await expect(preview).toContainText('Required');
  await expect(preview).toContainText('Optional');
  await expect(preview.locator('textarea,input,select')).toHaveCount(0);
  await library.getByRole('button',{name:'Details for LLM Inference'}).click();
  await expect(page.getByRole('dialog',{name:'Component details LLM Inference'})).toContainText('Sends connected inputs');
  await page.getByRole('button',{name:'Open documentation'}).click();
  await expect(page.getByRole('heading',{name:'Node catalog',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close documentation'}).click();
  await page.getByRole('button',{name:'Close component details'}).click();
  await library.getByRole('button',{name:'Bookmark LLM Inference'}).click();
  await library.getByRole('button',{name:'List',exact:true}).click();
  await expect(library.locator('.component-preview')).toHaveCount(0);
  await page.reload();
  await page.getByRole('button',{name:'Components',exact:true}).click();
  await expect(library.getByRole('button',{name:'List',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(library.getByRole('heading',{name:'Bookmarked'})).toBeVisible();
  await library.getByRole('button',{name:'Preview',exact:true}).click();
  const category=library.locator('.library-category').filter({hasText:'Sources'});
  await category.click();await expect(category).toHaveAttribute('aria-expanded','false');
  await category.click();await expect(category).toHaveAttribute('aria-expanded','true');
});
test('drag insertion and compatible connection discovery expose only explicitly selected ports',async({page,request})=>{
  const graph:Workflow={formatVersion:1,name:'Library interaction test',nodes:[
    {id:'number',type:'core.number',version:'1.0.0',label:'Number',position:{x:0,y:0},config:{value:0.5}}
  ],edges:[],bindings:[],viewport:{x:0,y:0,zoom:1}};
  const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
  await page.goto('/');await openWorkflow(page,w.definition.name);
  const editor=page.locator('.document-editor.visible');
  await editor.getByRole('button',{name:'Components',exact:true}).click();
  const library=editor.getByRole('complementary',{name:'Node library'});
  await library.getByLabel('Search components').fill('Boolean');
  const item=library.locator('.library-card').first();
  await item.dragTo(editor.locator('.react-flow__pane'),{targetPosition:{x:650,y:350}});
  await expect(editor.locator('.react-flow__node-circuit')).toHaveCount(2);
  await library.getByRole('button',{name:'Collapse library'}).click();
  await editor.getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(350);
  const source=editor.locator('.react-flow__node-circuit').filter({hasText:'Number'}).locator('.react-flow__handle.source');
  await source.hover();
  const a=await source.boundingBox(), canvas=await editor.locator('.canvas').boundingBox();
  if(!a || !canvas) throw new Error('Missing canvas or handle');
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2);await page.mouse.down();
  await page.mouse.move(canvas.x+canvas.width*0.55,canvas.y+canvas.height*0.85,{steps:15});await page.mouse.up();
  const discovery=editor.locator('.discovery-palette');
  await expect(discovery).toBeVisible();
  await discovery.getByLabel('Search compatible components').fill('Sampling Settings');
  await discovery.getByRole('button',{name:'Sampling Settings · param.temperature · Expose & connect'}).click();
  await expect(editor.locator('.react-flow__edge')).toHaveCount(1);
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id)).json()) as WorkflowRecord).definition.edges.length).toBe(1);
  const saved=await (await request.get('/api/workflows/'+w.id)).json() as WorkflowRecord;
  const sampling=saved.definition.nodes.find(n=>n.type==='core.sampling');
  expect(sampling?.exposedInputs).toEqual(['param.temperature']);
  expect(saved.definition.edges[0]).toMatchObject({source:'number',target:sampling?.id,targetPort:'param.temperature'});
});
test('desktop shell, overflow, contextual actions and presentation preserve the viewport',async({page,request})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Shell viewport review'}}})).json() as WorkflowRecord;
  const longNames:string[]=[];
  for(let i=0;i<9;i++) {
    const r=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Long workflow tab '+i+' with descriptive title'}}})).json() as WorkflowRecord;
    longNames.push(r.definition.name);
  }
  await page.goto('/');await openWorkflow(page,w.definition.name);
  const editor=page.locator('.document-editor.visible');
  for(const [width,height] of [[1280,800],[1440,900],[1920,1080],[2560,1440]]) {
    await page.setViewportSize({width:width!,height:height!});
    await editor.getByRole('button',{name:'Fit View'}).click();
    await expect(editor.getByLabel('Canvas presentation')).toBeVisible();
    await expect(editor.getByRole('button',{name:'Run',exact:true})).toBeVisible();
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    await expect(editor.getByRole('complementary',{name:'Operator dock'})).toBeVisible();
    const resize=editor.getByRole('separator',{name:'Resize operator dock'});
    for(let i=0;i<5;i++) await resize.press('ArrowLeft');
    await expect(editor.getByRole('button',{name:'Run',exact:true})).toBeVisible();
    for(let i=0;i<10;i++) await resize.press('ArrowRight');
    await expect(editor.getByRole('button',{name:'Run',exact:true})).toBeVisible();
    await editor.getByRole('button',{name:'Close operator dock'}).click();
    await editor.locator('.node-header').first().click();
    await editor.getByRole('button',{name:'Toggle execution console'}).click();
    await expect(editor.locator('.context-inspector')).toBeVisible();
    await expect(editor.getByRole('region',{name:'Execution console'})).toBeVisible();
    expect((await editor.locator('.react-flow').boundingBox())?.height).toBeGreaterThan(100);
    await editor.getByRole('button',{name:'Toggle execution console'}).click();
    await editor.getByRole('button',{name:'Close operator dock'}).click();
  }
  await page.setViewportSize({width:1280,height:800});
  const node=editor.locator('.node-header').first();
  await node.click({button:'right'});
  await expect(editor.getByRole('button',{name:'Run Node'})).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('button',{name:'Run Node'})).toHaveCount(0);
  const viewport=editor.locator('.react-flow__viewport');
  const before=await viewport.getAttribute('style');
  await editor.getByLabel('Canvas presentation').selectOption('monitor');
  await editor.getByLabel('Canvas presentation').selectOption('graph');
  expect(await viewport.getAttribute('style')).toBe(before);
  for(const name of longNames) await openWorkflow(page,name);
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill('Long workflow tab');
  for(const name of longNames) await expect(library.getByRole('button',{name,exact:true})).toBeVisible();
  const last=library.getByRole('button',{name:longNames.at(-1)!,exact:true});
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  await last.click();
  await expect(page.locator('.workspace-heading > strong')).toHaveText(longNames.at(-1)!);
});
test('capture recording views with a loopback fixture',async({page,request})=>{
  test.skip(!process.env.CAPTURE_SMYS_SHELL,'Set CAPTURE_SMYS_SHELL to refresh recording captures');
  test.setTimeout(60000);
  const f=await fixture('stream',[
    '# Fixture assessment\n\nCompare the proposal with the available evidence.',
    '# Moon phases\n\nThe Moon reflects sunlight. As it orbits Earth, we see different portions of its illuminated half.'
  ],3000);
  try {
    const provider=await (await request.post('/api/providers',{headers,data:{alias:'shell-fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/intellectual-department')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph:{...graph,name:'Intellectual Department (fixture)'}}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:provider.id}});
    await page.setViewportSize({width:1920,height:1080});await page.goto('/');await openWorkflow(page,w.definition.name);
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(800);
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.screenshot({path:'docs/images/shell/grouped.png'});
    const header=await editor.locator('.node-header').filter({hasText:'Advocate'}).boundingBox();
    if(header) {
      await page.mouse.move(header.x+header.width/2,header.y+header.height/2);
      await page.mouse.wheel(0,-550);await page.waitForTimeout(800);
      await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    }
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.circuit-card.running').first()).toBeVisible();
    await expect(editor.locator('.run-state')).toContainText('running');
    await expect(editor.locator('.live-output').first()).toHaveCount(1);
    await page.screenshot({path:'docs/images/shell/active.png'});
    await editor.getByLabel('Canvas presentation').selectOption('monitor');
    await page.screenshot({path:'docs/images/shell/monitor.png'});
    await editor.getByLabel('Canvas presentation').selectOption('graph');
    await editor.getByRole('button',{name:'Stop',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('cancelled');
    const helloGraph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
    const hello=await (await request.post('/api/workflows',{headers,data:{graph:{...helloGraph,name:'Hello Intelligence (fixture)'}}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+hello.id+'/provider-bindings/demo-model',{headers,data:{providerId:provider.id}});
    await page.reload();
    await openWorkflow(page,hello.definition.name);
    const helloEditor=page.locator('.document-editor.visible');
    await helloEditor.getByRole('button',{name:'Run',exact:true}).click();
    await expect(helloEditor.locator('.run-state')).toContainText('succeeded',{timeout:15000});
    await helloEditor.getByRole('button',{name:'Read response'}).click();
    await page.screenshot({path:'docs/images/shell/focus.png'});
  } finally {await f.close();}
});
