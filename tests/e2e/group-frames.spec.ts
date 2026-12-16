import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord} from '@circuits/contracts';
import {readFileSync} from 'node:fs';

const origin='http://127.0.0.1:4399';
test('group editing, persistence and cross-workflow clipboard',async({page,request})=>{
  page.setDefaultTimeout(6000);
  const template=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const create=async(name:string)=>{
    const r=await request.post('/api/workflows',{headers:{origin},data:{graph:{...template,name}}});
    expect(r.ok()).toBeTruthy();return await r.json() as WorkflowRecord;
  };
  const a=await create('Frame source'), b=await create('Frame target');
  await page.goto('/');
  const open=async(name:string)=>{
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).getByRole('button',{name:new RegExp('^'+name+'(?: · Open)?$')}).click();
  };
  await open(a.definition.name);
  await expect(page.getByRole('tab',{name:a.definition.name,selected:true})).toBeVisible();
  await page.getByRole('button',{name:'Fit View'}).click();
  const editor=page.locator('.document-editor.visible');
  const headers=editor.locator('.node-header');
  await headers.nth(0).click();await headers.nth(1).click({modifiers:['Shift']});
  await editor.getByRole('button',{name:'Group Selection'}).click();
  await expect(editor.locator('.group-header')).toBeVisible();
  await editor.getByLabel('Title',{exact:true}).fill('Input section');
  await editor.getByLabel('Color',{exact:true}).selectOption('violet');
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  const saved=await (await request.get('/api/workflows/'+a.id)).json() as WorkflowRecord;
  expect(saved.definition.groups?.[0]?.members).toHaveLength(2);
  await page.reload();
  await expect(editor.locator('.group-header')).toContainText('Input section');
  await page.getByRole('button',{name:'Fit View'}).click();
  await page.waitForTimeout(500);
  const header=editor.locator('.group-header');
  const box=await header.boundingBox();expect(box).toBeTruthy();
  await page.mouse.move(box!.x+15,box!.y+box!.height/2);
  await page.mouse.down();await page.mouse.move(box!.x+65,box!.y+box!.height/2+25,{steps:10});await page.mouse.up();
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+a.id)).json()) as WorkflowRecord).definition.groups?.[0]?.position.x).not.toBe(saved.definition.groups?.[0]?.position.x);
  const moved=await (await request.get('/api/workflows/'+a.id)).json() as WorkflowRecord;
  const dx=moved.definition.groups![0]!.position.x-saved.definition.groups![0]!.position.x;
  const dy=moved.definition.groups![0]!.position.y-saved.definition.groups![0]!.position.y;
  for(const id of saved.definition.groups![0]!.members) {
    const before=saved.definition.nodes.find(n=>n.id===id)!.position;
    const after=moved.definition.nodes.find(n=>n.id===id)!.position;
    expect(after.x).toBeCloseTo(before.x+dx);expect(after.y).toBeCloseTo(before.y+dy);
  }
  await editor.locator('.group-header').click();
  await editor.getByRole('button',{name:'Copy group'}).click();
  await open(b.definition.name);
  await expect(page.getByRole('tab',{name:b.definition.name,selected:true})).toBeVisible();
  await page.keyboard.press('Control+v');
  await expect(editor.locator('.group-header')).toContainText('Input section');
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+b.id)).json()) as WorkflowRecord).definition.groups?.length).toBe(1);
  const pasted=await (await request.get('/api/workflows/'+b.id)).json() as WorkflowRecord;
  expect(pasted.definition.groups?.[0]?.id).not.toBe(saved.definition.groups?.[0]?.id);
  expect(pasted.definition.groups?.[0]?.members.every(id=>!a.definition.nodes.some(n=>n.id===id))).toBeTruthy();
  if(process.env.CAPTURE_C0036_COPY) {
    await page.setViewportSize({width:1920,height:1080});
    await page.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
    await page.screenshot({path:'docs/images/c0036-group-copy.png'});
  }
  await page.getByRole('button',{name:'Export',exact:true}).click();
  const download=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download JSON'}).click();
  const path=await (await download).path();expect(path).toBeTruthy();
  const exported=JSON.parse(readFileSync(path!,'utf8')) as Workflow;
  expect(exported.groups).toEqual(pasted.definition.groups);
  await editor.locator('.group-header').click();
  await editor.getByRole('button',{name:'Ungroup'}).click();
  await expect(editor.locator('.group-header')).toHaveCount(0);
  await expect(editor.locator('.node-header')).toHaveCount(template.nodes.length+2);
  await editor.locator('input[type=file]').setInputFiles({name:'grouped.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
  await expect(editor.locator('.group-header')).toContainText('Input section');
  const importedId=await page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true}).getAttribute('data-workflow-id');
  expect(importedId).not.toBe(b.id);
  const imported=await (await request.get('/api/workflows/'+importedId)).json() as WorkflowRecord;
  expect(imported.definition.groups).toEqual(exported.groups);
});

test('empty frames support membership, resizing and fit',async({page,request})=>{
  const template=await (await request.get('/api/examples/hello-intelligence')).json() as Workflow;
  const response=await request.post('/api/workflows',{headers:{origin},data:{graph:{...template,name:'Empty frame tools'}}});
  const w=await response.json() as WorkflowRecord;
  await page.goto('/');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('region',{name:'Workflow library'}).locator('.workflow-open').filter({hasText:w.definition.name}).click();
  await expect(page.getByRole('tab',{name:w.definition.name,selected:true})).toBeVisible();
  const editor=page.locator('.document-editor.visible');
  await editor.getByRole('button',{name:'Components',exact:true}).click();
  await editor.getByRole('button',{name:'＋ Group Frame'}).click();
  await expect(editor.locator('.group-header')).toBeVisible();
  await editor.getByLabel('width',{exact:true}).fill('600');
  await page.getByRole('button',{name:'Fit View'}).click();await page.waitForTimeout(500);
  const handle=editor.locator('.react-flow__node-frame .react-flow__resize-control.handle.bottom.right');
  const box=await handle.boundingBox();expect(box).toBeTruthy();
  await page.mouse.move(box!.x+box!.width/2,box!.y+box!.height/2);
  await page.mouse.down();await page.mouse.move(box!.x+box!.width/2+40,box!.y+box!.height/2+25,{steps:10});await page.mouse.up();
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id)).json()) as WorkflowRecord).definition.groups?.[0]?.size.width).toBeGreaterThan(600);
  await editor.locator('.node-header').first().click();
  await editor.getByLabel('Move selection to group').selectOption({label:'Group Frame'});
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id)).json()) as WorkflowRecord).definition.groups?.[0]?.members.length).toBe(1);
  await editor.locator('.group-header').click();
  await editor.getByRole('button',{name:'Fit to Contents'}).click();
  await editor.locator('.node-header').first().click();
  await editor.getByRole('button',{name:'Remove from group'}).click();
  await expect.poll(async()=>((await (await request.get('/api/workflows/'+w.id)).json()) as WorkflowRecord).definition.groups?.[0]?.members.length).toBe(0);
});
