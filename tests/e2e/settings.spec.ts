import {test,expect} from '@playwright/test';
import type {SettingsRecord,WorkflowRecord} from '@circuits/contracts';
import {readFile} from 'node:fs/promises';

for(const [width,height] of [[1280,800],[1920,1080]] as const) {
  test('Settings search, persistence, reset and navigation at '+width,async({page,request,baseURL},testInfo)=>{
    await page.setViewportSize({width,height});
    const origin=baseURL!;
    const read=async()=>await (await request.get('/api/settings')).json() as SettingsRecord;
    const reset=async()=>{
      const current=await read();
      await request.put('/api/settings',{headers:{origin},data:{revision:current.revision,changes:{},reset:['execution.activeSeconds','inference.temperature']}});
    };
    await reset();
    try {
      await page.goto('/');
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      const dialog=page.getByRole('dialog',{name:'Settings'});
      await expect(dialog.getByRole('heading',{name:'General'})).toBeVisible();
      if(process.env.CAPTURE_C0063) {
        await dialog.getByRole('button',{name:'Execution',exact:true}).click();
        await expect(dialog.getByText('Effective workflow budget')).toBeVisible();
        await page.screenshot({path:'docs/images/c0063/settings-'+width+'.png'});
      }
      await dialog.getByLabel('Search settings').fill('active time');
      await expect(dialog.getByRole('heading',{name:'Execution'})).toBeVisible();
      const seconds=dialog.getByLabel('Active time limit',{exact:true});
      await seconds.fill('45');await seconds.press('Enter');
      await expect(dialog.getByText('Effective · 45 · Application preference')).toBeVisible();
      await page.reload();
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await dialog.getByRole('button',{name:'Execution',exact:true}).click();
      await expect(dialog.getByLabel('Active time limit',{exact:true})).toHaveValue('45');
      await dialog.getByRole('button',{name:'Reset Active time limit'}).click();
      await expect(dialog.getByLabel('Active time limit',{exact:true})).toHaveValue('300');
      await dialog.getByRole('button',{name:'Close settings'}).click();
      await page.getByRole('button',{name:'Providers',exact:true}).click();
      const models=page.getByRole('dialog',{name:'Provider settings'});
      await expect(models.getByRole('heading',{name:'Models & Providers'})).toBeVisible();
      await models.getByRole('button',{name:'Close settings'}).click();
      await page.getByRole('button',{name:'Settings',exact:true}).click();
      await dialog.getByRole('button',{name:'Storage',exact:true}).click();
      const downloadPromise=page.waitForEvent('download');
      await dialog.getByRole('button',{name:'Export preferences'}).click();
      const download=await downloadPromise;
      const data=JSON.parse(await readFile((await download.path())!,'utf8')) as Record<string,unknown>;
      expect(Object.keys(data).sort()).toEqual(['format','overrides','version']);
      expect(JSON.stringify(data)).not.toMatch(/secret|bearer|endpoint|providerId/i);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
      await testInfo.attach('settings-export',{body:JSON.stringify(data),contentType:'application/json'});
    } finally {await reset();}
  });
}

test('workflow budget override remains visible and independent',async({page,request,baseURL})=>{
  page.setDefaultTimeout(6000);
  const origin=baseURL!;
  const graph=await (await request.get('/api/examples/hello-intelligence')).json() as WorkflowRecord['definition'];
  graph.name='Settings budget acceptance';graph.budget={maxModelCalls:3,activeSeconds:42};
  const created=await (await request.post('/api/workflows',{headers:{origin},data:{graph}})).json() as WorkflowRecord;
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.locator('[data-workflow-id='+JSON.stringify(created.id)+'] .platform-card-title').click();
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveAttribute('data-workflow-id',created.id);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Settings'});
    await dialog.getByRole('button',{name:'Execution',exact:true}).click();
    await expect(dialog.getByText('Workflow override · 3 calls · 42 seconds')).toBeVisible();
    await dialog.getByRole('button',{name:'Close settings'}).click();
    const saved=await (await request.get('/api/workflows/'+created.id)).json() as WorkflowRecord;
    expect(saved.definition.budget).toEqual(graph.budget);
  } finally {await request.delete('/api/workflows/'+created.id,{headers:{origin},data:{revision:created.revision}});}
});

test('validation, category reset and provider value sources',async({page,request,baseURL})=>{
  const origin=baseURL!;
  const read=async()=>await (await request.get('/api/settings')).json() as SettingsRecord;
  const reset=async()=>{
    const current=await read();
    await request.put('/api/settings',{headers:{origin},data:{revision:current.revision,changes:{},
      reset:['execution.maxCalls','execution.activeSeconds','inference.temperature']}});
  };
  await reset();
  try {
    const response=await request.post('/api/providers',{headers:{origin},data:{alias:'settings-preview-fixture',
      endpoint:'http://127.0.0.1:1234/v1',model:'fixture',stream:false,generationDefaults:{sampling:{temperature:0.4}}}});
    expect(response.ok()).toBeTruthy();
    const provider=await response.json() as {id:string};
    await page.goto('/');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Settings'});
    await dialog.getByRole('button',{name:'Execution',exact:true}).click();
    const calls=dialog.getByRole('spinbutton',{name:'Maximum model calls'});
    await calls.fill('21');await calls.press('Enter');
    await expect(dialog.getByRole('alert')).toContainText('Enter a valid value');
    await calls.fill('4');await calls.press('Enter');
    await expect(dialog.getByText('Effective · 4 · Application preference')).toBeVisible();
    await dialog.getByRole('spinbutton',{name:'Active time limit',exact:true}).fill('30');
    await dialog.getByRole('spinbutton',{name:'Active time limit',exact:true}).press('Enter');
    await expect(dialog.getByText('Effective · 30 · Application preference')).toBeVisible();
    await dialog.getByRole('button',{name:'Reset category'}).click();
    await dialog.getByRole('button',{name:'Value source for Maximum model calls'}).click();
    await expect(dialog.getByText('Effective · 20 · Built-in default')).toBeVisible();
    await dialog.getByRole('button',{name:'Inference',exact:true}).click();
    const temperature=dialog.getByRole('spinbutton',{name:'Temperature',exact:true});
    await temperature.fill('0.2');await temperature.press('Enter');
    await expect(dialog.getByText('Effective · 0.2 · Application preference')).toBeVisible();
    await dialog.getByLabel('Provider profile').selectOption(provider.id);
    await expect(dialog.getByText('temperature · 0.4 · provider profile')).toBeVisible();
  } finally {await reset();}
});

test('grouped settings navigation and switches work with the keyboard',async({page,request,baseURL})=>{
  const origin=baseURL!;
  const reset=async()=>{
    const r=await (await request.get('/api/settings')).json() as SettingsRecord;
    await request.put('/api/settings',{headers:{origin},data:{revision:r.revision,changes:{},reset:['general.animations']}});
  };
  await reset();
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Settings'});
    await expect(dialog.getByLabel('Search settings')).toBeFocused();
    const nav=dialog.getByRole('navigation',{name:'Settings categories'});
    await page.keyboard.press('Tab');
    await expect(nav.getByRole('button',{name:'General',exact:true})).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(nav.getByRole('button',{name:'Canvas & Editor'})).toBeFocused();
    await expect(dialog.getByRole('heading',{name:'Canvas & Editor'})).toBeVisible();
    await page.keyboard.press('End');
    await expect(dialog.getByRole('heading',{name:'About'})).toBeVisible();
    await page.keyboard.press('Home');
    await expect(dialog.getByRole('heading',{name:'General'})).toBeVisible();
    const toggle=dialog.getByRole('switch',{name:'Interface animations'});
    await toggle.focus();await page.keyboard.press('Space');
    await expect(toggle).not.toBeChecked();
    await expect(dialog.getByText('Effective · false · Application preference')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).click();
    await expect(dialog.getByRole('switch',{name:'Interface animations'})).not.toBeChecked();
    await dialog.getByRole('button',{name:'Reset Interface animations'}).click();
    await expect(dialog.getByRole('switch',{name:'Interface animations'})).toBeChecked();
  } finally {await reset();}
});
