import {openOperator} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';

async function capture(page:Page,name:string) {
  if(!process.env.CAPTURE_C0053) return;
  const dir='docs/images/c0053';
  mkdirSync(dir,{recursive:true});
  for(const [width,height] of [[1280,800],[1920,1080]]) {
    await page.setViewportSize({width:width!,height:height!});
    await page.screenshot({path:dir+'/after-'+name+'-'+width+'.png'});
  }
  await page.setViewportSize({width:1280,height:800});
}

test('first user discovers, configures and runs the introductory workflow',async({page})=>{
  test.setTimeout(60000);
  page.setDefaultTimeout(8000);
  const f=await fixture('stream',['# Example result\n\nLocal fixture answer.']);
  try {
    await page.goto('/');
    const editor=page.locator('.document-editor.visible');
    const guide=editor.getByRole('region',{name:'Workflow guide'});
    await openOperator(page);
    await expect(guide).toBeVisible();
    await capture(page,'launch');
    const selected=()=>page.locator('[role=tab][data-workflow-id][aria-selected=true]').getAttribute('data-workflow-id');
    const previous=await selected();
    await page.getByRole('button',{name:'New',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'New circuit'});
    await expect(dialog.getByText('Start with Hello Intelligence for one task and one model response.')).toBeVisible();
    await dialog.getByLabel('Search example workflows').fill('MultiChat');
    await expect(dialog.getByRole('button',{name:/MultiChat.*example/})).toBeVisible();
    await expect(dialog.getByRole('button',{name:'Hello Intelligence example'})).toHaveCount(0);
    await dialog.getByLabel('Search example workflows').fill('');
    await dialog.getByLabel('Example category').selectOption('Practical');
    await expect(dialog.getByRole('button',{name:'Hello Intelligence example'})).toBeVisible();
    await dialog.getByLabel('Example category').selectOption('All');
    await dialog.getByText('Inputs and results').first().click();
    await capture(page,'discovery');
    await dialog.getByRole('button',{name:'Hello Intelligence example'}).click();
    await expect.poll(selected).not.toBe(previous);
    await openOperator(page);
    await expect(guide).toContainText('Configuration required');
    await guide.getByRole('button',{name:'Configure providers'}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await expect(settings.getByText(/For LM Studio, start the local server/)).toBeVisible();
    await capture(page,'provider');
    await settings.getByLabel('Alias',{exact:true}).fill('first-run-fixture');
    await settings.getByLabel('Endpoint base URL').fill(f.endpoint);
    await settings.getByLabel('Model ID').fill('fixture');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByText('Provider saved.')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await guide.getByLabel('Bind provider demo-model').selectOption({label:'first-run-fixture · fixture'});
    await expect(guide).toContainText('Ready to run');
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await dock.getByRole('textbox',{name:'Your question'}).fill('Explain an eclipse.');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(dock.getByText('Local fixture answer.',{exact:false}).first()).toBeVisible();
    await capture(page,'result');
    await guide.getByText('How to use this workflow').click();
    await guide.getByRole('button',{name:'Inspect',exact:true}).first().click();
    await expect(dock.getByRole('tab',{name:'Inspect'})).toHaveAttribute('aria-selected','true');
    expect(f.requests).toHaveLength(1);
  } finally {await f.close();}
});

test('blank circuit explains construction and discovers compatible nodes',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'New',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'New circuit'});
  await dialog.getByLabel('Name',{exact:true}).fill('First circuit');
  await dialog.getByRole('button',{name:'Create',exact:true}).click();
  await expect(page.getByRole('tab',{name:'First circuit'})).toHaveAttribute('aria-selected','true');
  const editor=page.locator('.document-editor.visible');
  await expect(editor.getByText('Build your first circuit')).toBeVisible();
  await capture(page,'construction');
  await editor.getByRole('button',{name:'Browse nodes'}).click();
  const library=editor.getByRole('complementary',{name:'Node library'});
  await expect(library.getByText(/Click to add a node/)).toBeVisible();
  await library.getByLabel('Search components').fill('Text Input');
  await library.getByTitle('Add Text Input').click();
  await expect(editor.locator('.react-flow__node')).toHaveCount(1);
  await library.getByLabel('Search components').fill('LLM Inference');
  await library.getByTitle('Add LLM Inference',{exact:true}).click();
  await library.getByLabel('Search components').fill('Markdown Viewer');
  await library.getByTitle('Add Markdown Viewer').click();
  await expect(editor.locator('.react-flow__node')).toHaveCount(3);
  await capture(page,'components');
  await library.getByRole('button',{name:'Collapse library'}).click();
  await editor.getByRole('button',{name:'Fit View'}).click();
  async function connect(output:string,input:string) {
    await editor.getByRole('button',{name:output,exact:true}).focus();
    await page.keyboard.press('Enter');
    await editor.getByRole('button',{name:input,exact:true}).focus();
    await page.keyboard.press('Enter');
  }
  await connect('Connect output Text Input text','Connect input LLM Inference input');
  await connect('Connect output LLM Inference response','Connect input Markdown Viewer text');
  await expect(editor.locator('.react-flow__edge')).toHaveCount(2);
});
