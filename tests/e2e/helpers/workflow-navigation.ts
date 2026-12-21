import {expect, type Locator, type Page} from '@playwright/test';

export function workflowTitle(page:Page,name:string) {
  const escaped=name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  return page.locator('.workspace-heading > strong').getByText(new RegExp('^'+escaped+'(?: \\(\\d+\\))?$'));
}

export async function activeWorkflowId(page:Page) {
  await expect.poll(()=>page.evaluate(()=>{
    try {return (JSON.parse(localStorage.getItem('thinking-circuits.workspace.v1') ?? '{}') as {active?:string}).active ?? '';}
    catch {return '';}
  })).not.toBe('');
  return page.evaluate(()=>JSON.parse(localStorage.getItem('thinking-circuits.workspace.v1') ?? '{}').active as string);
}

export async function expectActiveWorkflow(page:Page,name:string,id?:string) {
  await expect(workflowTitle(page,name)).toBeVisible();
  if(id) await expect.poll(()=>activeWorkflowId(page)).toBe(id);
}

export async function expectActiveWorkflowId(page:Page,id:string) {
  await expect(page.locator('.workspace-heading > strong')).toBeVisible();
  await expect.poll(()=>activeWorkflowId(page)).toBe(id);
}

export async function openWorkflow(page:Page,name:string,id?:string) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(name);
  const card=id ? library.locator('[data-workflow-id='+JSON.stringify(id)+']') : library;
  await card.getByRole('button',{name,exact:true}).click();
  await expectActiveWorkflow(page,name,id);
}

export async function openCardMenu(card:Locator) {
  const menu=card.locator('details.nav-actions');
  if(await menu.getAttribute('open')===null) await menu.locator('summary').click();
}
