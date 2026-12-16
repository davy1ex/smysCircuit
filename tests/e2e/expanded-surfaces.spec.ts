import {test,expect} from '@playwright/test';

test('expanded configuration edits save through autosave and cancel leaves text unchanged',async({page})=>{
  await page.goto('/');
  await page.getByRole('button',{name:'New',exact:true}).click();
  await page.getByRole('button',{name:'Hello Intelligence example'}).click();
  await expect(page.getByRole('tab',{name:'Hello Intelligence',exact:true}).last()).toHaveAttribute('aria-selected','true');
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
