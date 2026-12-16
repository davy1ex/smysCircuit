import {test,expect} from '@playwright/test';

test('expanded configuration edits save through autosave and cancel leaves text unchanged',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'New',exact:true}).click();
  const created=page.waitForResponse(r=>r.url().endsWith('/api/workflows') && r.request().method()==='POST');
  await page.getByRole('button',{name:'Hello Intelligence example'}).click();
  const workflow=await (await created).json() as {id:string};
  await expect(page.locator('.document-editor.visible [role=tab][data-workflow-id='+JSON.stringify(workflow.id)+']')).toHaveAttribute('aria-selected','true');
  const editor=page.locator('.document-editor.visible');
  const field=editor.getByRole('textbox',{name:'Task Text'});
  await expect(field).toBeVisible();
  const original=await field.inputValue();
  await editor.getByRole('button',{name:'Expand Task Text'}).click();
  const dialog=page.getByRole('dialog',{name:'Task Text'});
  await dialog.getByRole('textbox').fill('A draft that is cancelled');
  await dialog.getByRole('button',{name:'Cancel'}).click();
  await expect(field).toHaveValue(original);
  await editor.getByRole('button',{name:'Expand Task Text'}).click();
  await dialog.getByRole('textbox').fill('A saved question\nwith two lines');
  await dialog.getByRole('button',{name:'Save text'}).click();
  await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
  await page.reload();
  await expect(editor.getByRole('textbox',{name:'Task Text'})).toHaveValue('A saved question\nwith two lines');
});
