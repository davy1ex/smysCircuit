import {expectActiveWorkflow,openCardMenu} from './helpers/workflow-navigation.ts';
import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowCard,WorkflowRecord} from '@circuits/contracts';

test('project cards manage identity, metadata and safe previews',async({page,request,baseURL})=>{
  const headers={origin:baseURL!};
  const graph=await (await request.get('/api/examples/brain-gym-v3')).json();
  const title='Library identity '+Date.now();
  graph.name=title;graph.nodes[0].config={...graph.nodes[0].config,text:'PRIVATE_CARD_SENTINEL'};
  const records:WorkflowRecord[]=[];
  for(let i=0;i<3;i++) {
    const response=await request.post('/api/workflows',{headers,data:{graph}});
    expect(response.ok()).toBeTruthy();records.push(await response.json() as WorkflowRecord);
  }
  await page.goto('/');
  const nav=page.getByRole('navigation',{name:'Workspace navigation'});
  const library=page.getByRole('region',{name:'Workflow library'});
  const search=library.getByLabel('Search workspace');
  await nav.getByRole('button',{name:'Workflows',exact:true}).click();
  await search.fill(title);
  await expect(library.locator('.platform-card')).toHaveCount(3);
  const card=library.locator('[data-workflow-id="'+records[0]!.id+'"]');
  await expect(card.locator('svg')).toHaveCount(1);
  await expect(library).not.toContainText('PRIVATE_CARD_SENTINEL');
  const menu=card.locator('summary');
  await openCardMenu(card);
  await card.getByRole('button',{name:'Favorite',exact:true}).click();
  await expect.poll(async()=>((await (await request.get('/api/workflow-library/'+records[0]!.id)).json()) as WorkflowCard).favorite).toBe(true);
  await openCardMenu(card);
  await card.getByRole('button',{name:'Edit details'}).click();
  const edit=page.getByRole('dialog',{name:'Edit project details'});
  await edit.getByLabel('Description').fill('Distinct searchable description');
  await edit.getByRole('button',{name:'Save details'}).click();
  await expect(card).toContainText('Distinct searchable description');
  await card.getByRole('button',{name:title,exact:true}).click();
  await expectActiveWorkflow(page,title,records[0]!.id);
  await nav.getByRole('button',{name:'Workflows',exact:true}).click();
  await expect(search).toHaveValue(title);
  await card.getByRole('button',{name:title,exact:true}).click();
  await expectActiveWorkflow(page,title,records[0]!.id);
  await nav.getByRole('button',{name:'Workflows',exact:true}).click();
  await search.fill(title);
  await expect(library.locator('.platform-card')).toHaveCount(3);
  await openCardMenu(card);
  page.once('dialog',d=>void d.dismiss());
  await card.getByRole('button',{name:'Delete pipeline'}).click();
  await expect(card).toBeVisible();
  await page.reload();
  await nav.getByRole('button',{name:'Workflows',exact:true}).click();
  await search.fill(title);
  await menu.click();
  await expect(card.getByRole('button',{name:'Remove favorite'})).toBeVisible();
  const response=await request.get('/api/workflow-library/'+records[0]!.id);
  const data=await response.json() as WorkflowCard;
  expect(JSON.stringify(data.preview)).not.toContain('PRIVATE_CARD_SENTINEL');
  page.once('dialog',d=>void d.accept());
  await card.getByRole('button',{name:'Delete pipeline'}).click();
  await expect(card).toHaveCount(0);
});

test('workspace search finds project descriptions',async({page,request,baseURL})=>{
  const graph=await (await request.get('/api/examples/brain-gym-v3')).json() as Workflow;
  const name='Description search '+Date.now();
  const response=await request.post('/api/workflows',{headers:{origin:baseURL!},data:{graph:{...graph,name}}});
  expect(response.ok()).toBeTruthy();
  const record=await response.json() as WorkflowRecord;
  await page.goto('/');
  await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  const search=library.getByLabel('Search workspace');
  await search.fill(name);
  const card=library.locator('[data-workflow-id="'+record.id+'"]');
  await openCardMenu(card);
  await card.getByRole('button',{name:'Edit details'}).click();
  const edit=page.getByRole('dialog',{name:'Edit project details'});
  await edit.getByLabel('Description').fill('Distinct searchable description');
  await edit.getByRole('button',{name:'Save details'}).click();
  await expect(card).toContainText('Distinct searchable description');
  await search.fill('Distinct searchable description');
  await expect(library.locator('.platform-card')).toHaveCount(1);
  await expect(card).toBeVisible();
});

test('large project thumbnails fit the graph and card menus support Escape',async({page,request,baseURL})=>{
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const name='Large library circuit '+Date.now(),source=graph.nodes[0]!;
  const nodes=Array.from({length:100},(_,i)=>({...source,id:'node-'+i,position:{x:(i%10)*400,y:Math.floor(i/10)*300}}));
  const response=await request.post('/api/workflows',{headers:{origin:baseURL!},data:{graph:{...graph,name,nodes,edges:[],bindings:[],groups:[],loops:[],description:undefined}}});
  expect(response.ok(),await response.text()).toBeTruthy();
  const record=await response.json() as WorkflowRecord;
  await page.goto('/');
  await page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Workflows'}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(name);
  const card=library.locator('[data-workflow-id="'+record.id+'"]');
  await expect(card.locator('svg rect')).toHaveCount(100);
  for(const [width,height] of [[1280,800],[1920,1080]]) {
    await page.setViewportSize({width:width!,height:height!});
    await expect(card.locator('svg')).toBeVisible();
    const box=await card.locator('svg').boundingBox();expect(box!.width).toBeGreaterThan(100);
    const menu=card.locator('summary');
    await menu.focus();await page.keyboard.press('Enter');
    await expect(card.getByRole('button',{name:'Edit details'})).toBeVisible();
    await page.keyboard.press('Escape');await expect(menu).toBeFocused();
  }
});
