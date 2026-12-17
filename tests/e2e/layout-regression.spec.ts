import {openHistory,setPresentation} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {Page,APIRequestContext} from '@playwright/test';
import type {Workflow,WorkflowRecord,Run,Provider} from '@circuits/contracts';

import {fixture} from '../fixtures/provider.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function openGraph(page:Page,request:APIRequestContext,example:string,prepare:(g:Workflow)=>void,providerId?:string) {
  const graph=await (await request.get('/api/examples/'+example)).json() as Workflow;
  prepare(graph);
  const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
  if(providerId) expect((await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId}})).ok()).toBeTruthy();
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.locator('.workflow-row[data-workflow-id='+JSON.stringify(w.id)+'] .workflow-open').click();
  await expect(page.locator('.document-editor.visible [role="tab"][aria-selected="true"][data-workflow-id='+JSON.stringify(w.id)+']')).toBeVisible();
  return page.locator('.document-editor.visible');
}

test('capture constrained component layouts',async({page,request})=>{
  await page.setViewportSize({width:1440,height:900});
  const editor=await openGraph(page,request,'hello-intelligence',g=>{
    g.nodes.find(n=>n.id==='input')!.position={x:0,y:0};
    g.nodes.find(n=>n.id==='input')!.size={width:230,height:150};
    g.nodes.find(n=>n.id==='llm')!.position={x:300,y:0};
    g.nodes.find(n=>n.id==='llm')!.size={width:300,height:360};
    g.nodes.find(n=>n.id==='viewer')!.position={x:670,y:0};
    g.nodes.find(n=>n.id==='viewer')!.size={width:340,height:300};
    g.nodes.find(n=>n.id==='input')!.config.text='A substantial editable request. '.repeat(30);
    g.nodes.find(n=>n.id==='llm')!.config.systemPrompt='Review the evidence carefully. '.repeat(30);
    g.viewport={x:180,y:160,zoom:1};
  });
  await expect(editor.locator('.circuit-card')).toHaveCount(3);
  await page.waitForTimeout(500);
  if(process.env.CAPTURE_LAYOUT_BEFORE) await page.screenshot({path:'docs/images/layout-before.png'});
  if(process.env.CAPTURE_LAYOUT_AFTER) await page.screenshot({path:'docs/images/layout-after.png'});
  if(process.env.CAPTURE_LAYOUT_AFTER) {
    const resized=await openGraph(page,request,'hello-intelligence',g=>{
      const task=g.nodes.find(n=>n.id==='input')!,model=g.nodes.find(n=>n.id==='llm')!,viewer=g.nodes.find(n=>n.id==='viewer')!;
      task.position={x:0,y:0};task.size={width:600,height:440};task.config.text='A substantial editable request. '.repeat(60);
      model.position={x:670,y:0};model.size={width:300,height:650};model.config.systemPrompt='Review the evidence carefully. '.repeat(60);
      viewer.position={x:1020,y:0};viewer.size={width:340,height:420};
      g.viewport={x:90,y:50,zoom:0.9};
    });
    await expect(resized.locator('.circuit-card')).toHaveCount(3);
    await page.waitForTimeout(300);
    await assertGeometry(resized);
    await page.screenshot({path:'docs/images/layout-wide-tall.png'});
  }
});

async function assertGeometry(editor:ReturnType<Page['locator']>) {
  const issues=await editor.locator('.react-flow__node-circuit').evaluateAll(nodes=>nodes.flatMap(node=>{
    const card=node.querySelector('.circuit-card')!;
    const rect=(el:Element)=>el.getBoundingClientRect();
    const box=rect(card),scale=box.width/(node as HTMLElement).offsetWidth;
    const regions=Array.from(card.querySelectorAll(':scope > .node-header, :scope > .port-bank, :scope > .card-content, :scope > .card-status'));
    const errors:string[]=[];
    const id=node.getAttribute('data-id');
    const eps=1.5;
    let bottom=box.top;
    for(const region of regions) {
      const r=rect(region);
      if(r.top<bottom-eps || r.bottom>box.bottom+eps || r.left<box.left-eps || r.right>box.right+eps)
        errors.push(id+': overlapping or outside region '+region.className);
      bottom=r.bottom;
    }
    const header=card.querySelector('.node-header')!;
    const title=rect(header.querySelector('strong')!);
    for(const button of header.querySelectorAll('button')) {
      const b=rect(button);
      if(title.right>b.left+eps) errors.push(id+': title overlaps header control');
    }
    const content=card.querySelector('.card-content')!;
    const primary=rect(content.querySelector('.card-primary')!);
    const action=rect(content.querySelector('.card-expand')!);
    if(primary.bottom>action.top+eps || action.bottom>rect(content).bottom+eps)
      errors.push(id+': expansion overlaps content or status');
    const secondary=content.querySelector('.card-secondary')!;
    if(getComputedStyle(secondary).display!=='none' && rect(secondary).height>0 && action.bottom>rect(secondary).top+eps)
      errors.push(id+': primary overlaps secondary');
    for(const handle of node.querySelectorAll('.react-flow__handle')) {
      const h=rect(handle),cx=h.left+h.width/2;
      const expected=handle.classList.contains('source') ? box.right : box.left;
      if(Math.abs(cx-expected)>2*scale+1) errors.push(id+': detached handle');
    }
    return errors;
  }));
  expect(issues).toEqual([]);
}

for(const example of ['intellectual-department','brain-gym','chatgpt-disassembled','genesis-machine']) {
  for(const zoom of [0.25,0.40,0.75,1,1.5,2]) {
    test(example+' layout at '+Math.round(zoom*100)+'%',async({page,request})=>{
      const editor=await openGraph(page,request,example,g=>{
        g.nodes.forEach((n,i)=>{
          n.size=i%3===0 ? {width:230,height:150} : i%3===1 ? {width:650,height:600} : {width:300,height:360};
        });
        g.nodes[0]!.label='A long component title for checking header readability and control spacing';
        const first=g.nodes[0]!;
        g.viewport={x:180-first.position.x*zoom,y:120-first.position.y*zoom,zoom};
      });
      await expect(editor.locator('.circuit-card')).toHaveCount(await editor.locator('.react-flow__node-circuit').count());
      await expect(editor.locator('.circuit-card').first()).toBeVisible();
      await page.waitForTimeout(300);
      await assertGeometry(editor);
      if(zoom===1) {
        await editor.getByRole('button',{name:'Toggle operator dock'}).click();
        await assertGeometry(editor);
        await editor.getByRole('button',{name:'Close operator dock'}).click();
        await setPresentation(editor,'monitor');
        await assertGeometry(editor);
        await setPresentation(editor,'graph');
      }
    });
  }
}

test('Intellectual Department visual review at six zoom levels',async({page,request})=>{
  test.setTimeout(90000);
  await page.setViewportSize({width:1440,height:900});
  for(const zoom of [0.25,0.40,0.75,1,1.5,2]) {
    const center=zoom<=0.4 ? {x:1900,y:750} : zoom<=1 ? {x:1450,y:1150} : {x:1310,y:1200};
    const editor=await openGraph(page,request,'intellectual-department',g=>{
      g.viewport={x:720-center.x*zoom,y:400-center.y*zoom,zoom};
    });
    await expect(editor.locator('.circuit-card').first()).toBeVisible();
    await page.waitForTimeout(300);
    await assertGeometry(editor);
    if(process.env.CAPTURE_LAYOUT_AFTER)
      await page.screenshot({path:'docs/images/layout-department-'+Math.round(zoom*100)+'.png'});
    await editor.locator('.workspace-tab.current .tab-close').click();
  }
});

test('streaming, historical, failed and waiting states retain card geometry',async({page,request})=>{
  test.setTimeout(90000);
  const long='# A long report\n\n'+('Evidence and limitations. **Review carefully.**\n\n').repeat(100);
  const f=await fixture('stream',Array.from({length:20},()=>long),450);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'layout-fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    for(const example of ['chatgpt-disassembled','brain-gym','intellectual-department','genesis-machine']) {
      const editor=await openGraph(page,request,example,()=>{});
      const id=await page.locator('.document-editor.visible [role="tab"][aria-selected="true"][data-workflow-id]').getAttribute('data-workflow-id');
      expect(id).toBeTruthy();
      await request.put('/api/workflows/'+id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
      // Reload the mounted editor to pick up the local provider binding.
      await page.reload();
      await expect(editor.locator('.circuit-card').first()).toBeVisible();
      const bounds=()=>editor.locator('.react-flow__node-circuit').evaluateAll(nodes=>Object.fromEntries(nodes.map(n=>{
        const r=n.getBoundingClientRect();return [n.getAttribute('data-id'),[Math.round(r.width),Math.round(r.height)]];
      })));
      const initial=await bounds();
      await editor.getByRole('button',{name:'Run',exact:true}).click();
      await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status,
        {timeout:30000}).toBe(example==='brain-gym'?'waiting_for_human':'succeeded');
      await assertGeometry(editor);
      expect(await bounds()).toEqual(initial);
      if(example==='brain-gym') {
        const dock=editor.locator('.operator-dock');
        await dock.getByRole('textbox',{name:'Your answer'}).fill('A substantial answer. '.repeat(100));
        await dock.getByRole('button',{name:'Submit answer'}).click();
        await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status,{timeout:30000}).toBe('succeeded');
      }
      if(example==='chatgpt-disassembled') {
        f.setMode('error');
        await editor.getByRole('button',{name:'Run',exact:true}).click();
        await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status).toBe('failed');
        await assertGeometry(editor);
        const runs=await (await request.get('/api/workflows/'+id+'/runs')).json() as Run[];
        await openHistory(editor);
        await editor.getByLabel('Run history').selectOption(runs[1]!.id);
        await assertGeometry(editor);
        f.setMode('stream');
      }
    }
  } finally {await f.close();}
});

test('completed and stale content in constrained cards',async({page,request})=>{
  await page.setViewportSize({width:1440,height:900});
  const f=await fixture('stream',['# Evidence report\n\n'+('A long paragraph with **important evidence**.\n\n').repeat(60)],100);
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'layout-evidence',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const editor=await openGraph(page,request,'hello-intelligence',g=>{
      const task=g.nodes.find(n=>n.id==='input')!,model=g.nodes.find(n=>n.id==='llm')!,viewer=g.nodes.find(n=>n.id==='viewer')!;
      task.position={x:0,y:0};task.size={width:230,height:150};task.config.text='A substantial editable request. '.repeat(30);
      model.position={x:300,y:0};model.size={width:300,height:360};model.config.systemPrompt='Review the evidence carefully. '.repeat(30);
      viewer.position={x:670,y:0};viewer.size={width:340,height:300};
      g.viewport={x:180,y:160,zoom:1};
    },p.id);
    const id=await page.locator('.document-editor.visible [role="tab"][aria-selected="true"][data-workflow-id]').getAttribute('data-workflow-id');
    await expect(editor.locator('.circuit-card')).toHaveCount(3);
    await expect(editor.getByLabel('LLM Inference provider')).toHaveValue(p.id);
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await request.get('/api/workflows/'+id+'/runs')).json()) as Run[])[0]?.status).toBe('succeeded');
    await editor.getByRole('textbox',{name:'Task Text'}).fill('Revised request after the recorded run.');
    await editor.locator('[data-id="llm"] summary').filter({hasText:'System instructions'}).click();
    if(await editor.locator('.operator-dock').isVisible()) await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    for(const name of ['Toggle node inspector','Toggle execution console']) {
      const toggle=editor.getByRole('button',{name});
      if(await toggle.getAttribute('aria-pressed')==='true') await toggle.click();
    }
    await page.waitForTimeout(500);
    if(process.env.CAPTURE_LAYOUT_BEFORE) await page.screenshot({path:'docs/images/layout-before-results.png'});
    if(process.env.CAPTURE_LAYOUT_AFTER) await page.screenshot({path:'docs/images/layout-after-results.png'});
    if(!process.env.CAPTURE_LAYOUT_BEFORE) await assertGeometry(editor);
  } finally {await f.close();}
});
