import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord} from '@circuits/contracts';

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
  await editor.locator('.group-header').click();
  await editor.getByRole('button',{name:'Ungroup'}).click();
  await expect(editor.locator('.group-header')).toHaveCount(0);
  await expect(editor.locator('.node-header')).toHaveCount(template.nodes.length+2);
});
