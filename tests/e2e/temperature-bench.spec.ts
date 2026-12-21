import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import type {Provider,Run,Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
const headers={origin:'http://127.0.0.1:4399'};
const card=(page:Page,id:string)=>page.locator('.document-editor.visible .react-flow__node[data-id='+JSON.stringify(id)+']');
async function open(page:Page,w:WorkflowRecord) {
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
  await expectActiveWorkflow(page,w.definition.name);
  await page.locator('.document-editor.visible').getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(500);
}
async function done(request:APIRequestContext,id:string,count:number) {
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[]).filter(r=>r.status==='succeeded').length).toBe(count);
}
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0039) await page.screenshot({path:'docs/images/c0039-'+name+'.png'});
}
test('Temperature Bench edits typed inputs, inspects requests and compares history',async({page,request})=>{
  test.setTimeout(90000);
  const scene='# Fixture scene\n\nThe bell sounded across the flooded square. The council could preserve the signal or silence it until the source was understood.'; 
  const f=await fixture('stream',Array(6).fill(scene),100);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'bench-ui',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/temperature-bench')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}})).ok()).toBeTruthy();
    await page.setViewportSize({width:1920,height:1080});
    await open(page,w);
    if(process.env.CAPTURE_C0039) {
      await card(page,'number-1').locator('.node-header strong').click();
      await page.getByRole('button',{name:'Toggle operator dock'}).click();
      const dock=page.getByRole('complementary',{name:'Operator dock'});
      await dock.getByRole('tab',{name:'Inspect'}).click();
      await dock.getByRole('button',{name:'Locate on canvas'}).click();
      await page.waitForTimeout(600);
      await page.screenshot({path:'docs/images/c0039-number.png'});
      await dock.getByRole('button',{name:'Close operator dock'}).click();
      await page.locator('.document-editor.visible').getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(400);
    }
    const slider=card(page,'number-1').getByRole('slider',{name:'Temperature 0.1 slider'});
    await slider.focus();
    await slider.press('ArrowRight');
    await expect(card(page,'number-1').getByRole('spinbutton',{name:'Temperature 0.1 Value'})).toHaveValue('0.2');
    await slider.press('ArrowLeft');
    await expect(slider).toHaveValue('0.1');
    expect(f.requests).toHaveLength(0);
    await card(page,'sampling-1').locator('.node-header strong').dblclick();
    let dialog=page.getByRole('dialog',{name:/Node Focus/});
    await dialog.getByText('Expose parameter inputs',{exact:true}).click();
    await expect(dialog.getByRole('checkbox',{name:/temperature/})).toBeChecked();
    await dialog.getByRole('checkbox',{name:/top_p/}).check();
    await expect(dialog.getByRole('checkbox',{name:/top_p/})).toBeChecked();
    await dialog.getByRole('checkbox',{name:/top_p/}).uncheck();
    await shot(page,'sampling');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await card(page,'llm-1').locator('.node-header strong').dblclick();
    dialog=page.getByRole('dialog',{name:/Node Focus/});
    await dialog.locator('summary').filter({hasText:'Generation and reasoning'}).click();
    await dialog.getByText('Inference options',{exact:true}).first().waitFor();
    await shot(page,'inference');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await done(request,w.id,1);
    expect(f.requests).toHaveLength(3);
    expect(f.requests.map(r=>r.body.temperature).sort()).toEqual([0.1,0.5,1].sort());
    const consoleToggle=page.getByRole('button',{name:'Toggle execution console'});
    if(await consoleToggle.getAttribute('aria-pressed')==='true') await consoleToggle.click();
    await page.locator('.document-editor.visible').getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    await shot(page,'bench');
    await card(page,'number-1').locator('.node-header strong').dblclick();
    dialog=page.getByRole('dialog',{name:/Node Focus/});
    await dialog.getByRole('spinbutton',{name:'Temperature 0.1 Value'}).fill('0.3');
    await page.keyboard.press('Escape');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await done(request,w.id,2);
    expect(f.requests).toHaveLength(6);
    await card(page,'llm-1').locator('.node-header strong').dblclick();
    dialog=page.getByRole('dialog',{name:/Node Focus/});
    await dialog.getByRole('button',{name:'Compare results'}).click();
    await expect(dialog.locator('.comparison-column')).toHaveCount(2);
    await dialog.getByText('Recorded generation',{exact:true}).first().click();
    await dialog.getByText('Recorded generation',{exact:true}).last().click();
    await shot(page,'comparison');
  } finally {await f.close();}
});

test('typed configuration cards preserve geometry at six zoom levels',async({page,request})=>{
  test.setTimeout(90000);
  const template=await (await request.get('/api/examples/temperature-bench')).json() as Workflow;
  const zooms=[0.25,0.4,0.75,1,1.5,2];
  for(const zoom of zooms) {
    const graph=structuredClone(template);
    graph.name='Typed layout '+zoom;
    const number=graph.nodes.find(n=>n.id==='number-1')!;
    const sampling=graph.nodes.find(n=>n.id==='sampling-1')!;
    number.size={width:230,height:150};
    sampling.size={width:300,height:230};
    graph.viewport={x:180-number.position.x*zoom,y:120-number.position.y*zoom,zoom};
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.locator('.platform-card[data-workflow-id='+JSON.stringify(w.id)+'] .platform-card-title').click();
    await expect(card(page,'number-1')).toBeVisible();
    await expect(card(page,'sampling-1')).toBeVisible();
    await page.waitForTimeout(250);
    const issues=await page.locator('.document-editor.visible .react-flow__node-circuit').evaluateAll(nodes=>nodes.flatMap(node=>{
      const card=node.querySelector('.circuit-card')!;
      const box=card.getBoundingClientRect();
      let bottom=box.top;
      const errors:string[]=[];
      for(const el of card.querySelectorAll(':scope > .node-header, :scope > .port-bank, :scope > .card-content, :scope > .card-status')) {
        const r=el.getBoundingClientRect();
        if(r.top<bottom-1.5 || r.bottom>box.bottom+1.5) errors.push(node.getAttribute('data-id')+' '+el.className);
        bottom=r.bottom;
      }
      return errors;
    }));
    expect(issues).toEqual([]);
  }
});
