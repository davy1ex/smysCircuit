import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {useTemplate} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import {fixture} from '../fixtures/provider.ts';
import {clickWire} from './helpers.ts';

test('Late Friend demonstrates opposite opinions and disconnected context',async({page,request,baseURL})=>{
  const f=await fixture('stream');
  try {
    const profile=await request.post('/api/providers',{headers:{origin:baseURL!},data:{
      alias:'late-friend-browser',endpoint:f.endpoint,model:'fixture',stream:true
    }});
    expect(profile.ok()).toBeTruthy();
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Controlled Amnesia — Late Friend');
    await expectActiveWorkflow(page,'Controlled Amnesia — Late Friend');
    const editor=page.locator('.document-editor.visible');
    const model=editor.locator('.react-flow__node').filter({has:page.locator('.node-header strong',{hasText:'Shared model'})});
    await model.hover();
    await model.getByRole('combobox').selectOption({label:'late-friend-browser · fixture'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(4);
    const bodies=f.requests.map(r=>JSON.stringify(r.body));
    expect(bodies.filter(b=>b.includes('Я считаю, что поступил правильно'))).toHaveLength(1);
    expect(bodies.filter(b=>b.includes('Я считаю, что поступил неправильно'))).toHaveLength(1);
    await page.getByRole('button',{name:'Fit View'}).click();
    for(const id of ['right-context-wire','wrong-context-wire']) {
      await clickWire(page,editor.locator('.react-flow__edge[data-id="'+id+'"] .wire-core'),id);
      await page.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Disable wire'}).click();
    }
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBe(8);
    await expect(editor.locator('.run-state')).toContainText('succeeded');
    for(const r of f.requests.slice(4)) {
      expect(JSON.stringify(r.body)).not.toContain('Я считаю, что поступил правильно');
      expect(JSON.stringify(r.body)).not.toContain('Я считаю, что поступил неправильно');
    }
  } finally {await f.close();}
});
