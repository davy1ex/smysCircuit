import {test,expect} from '@playwright/test';

for(const [width,height] of [[1280,800],[1920,1080]] as const) {
  test('template gallery inspection and independent copies at '+width,async({page,request})=>{
    await page.setViewportSize({width,height});
    await page.goto('/');
    const counts=async()=>Promise.all(['/workflows','/knowledge/profiles','/knowledge/files'].map(async path=>
      (await (await request.get('/api'+path)).json() as unknown[]).length));
    const initial=await counts();
    const existing=await (await request.get('/api/workflows')).json() as {definition:{name:string}}[];
    const multiCount=existing.filter(w=>w.definition.name.startsWith('MultiChat')).length;
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toBeVisible();
    const tabs=await page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab').count();
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    const gallery=page.getByRole('region',{name:'Template gallery'});
    await gallery.getByRole('button',{name:'Core',exact:true}).click();
    await expect(gallery.locator('.template-card')).toHaveCount(7);
    await gallery.getByLabel('Search templates').fill('MultiChat');
    await expect(gallery.locator('.template-card')).toHaveCount(1);
    await gallery.getByRole('button',{name:'Inspect MultiChat'}).click();
    const detail=page.getByRole('dialog',{name:'MultiChat'});
    await expect(detail.locator('.template-visual.large')).toBeVisible();
    await detail.getByText('Example transcript').click();
    await detail.getByRole('button',{name:'View graph'}).click();
    await expect(detail.locator('.graph-thumbnail svg')).toBeVisible();
    await detail.getByRole('button',{name:'Example result'}).click();
    await page.keyboard.press('Escape');
    await expect(detail).toBeHidden();
    expect(await counts()).toEqual(initial);
    expect(await page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab').count()).toBe(tabs);
    await gallery.getByRole('button',{name:'Inspect MultiChat'}).click();
    await detail.getByRole('button',{name:'Use template'}).dblclick();
    await expect(gallery).toBeHidden();
    expect(await counts()).toEqual([initial[0]!+1,initial[1],initial[2]]);
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await gallery.getByRole('button',{name:'Inspect MultiChat'}).click();
    await detail.getByRole('button',{name:'Use template'}).click();
    await expect(gallery).toBeHidden();
    expect(await counts()).toEqual([initial[0]!+2,initial[1],initial[2]]);
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await expect(page.locator('.workflow-row').filter({hasText:'MultiChat'})).toHaveCount(multiCount+2);
  });
}

for(const [id,kind] of [
  ['hello-intelligence','chat'],['chat-reconstructed','chat'],['multichat','columns'],
  ['document-analysis','document'],['personal-assistant','profile'],['draft-critique-rewrite','sequence'],
  ['model-comparison','columns'],['brain-gym-v3','exercise'],['copium-detector','checks']
]) {
  test('prepared visual preview '+id,async({page})=>{
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    const card=page.locator('.template-card[data-template-id="'+id+'"]');
    await expect(card.locator('.visual-'+kind)).toBeVisible();
    await card.getByRole('button').click();
    await expect(page.getByRole('dialog').locator('.template-visual.large.visual-'+kind)).toBeVisible();
    await page.getByRole('button',{name:'View graph'}).click();
    await expect(page.getByRole('dialog').locator('.graph-thumbnail')).toBeVisible();
  });
}

test('use cases and historical archive remain read-only until use',async({page,request})=>{
  const counts=async()=>Promise.all(['/workflows','/knowledge/profiles','/knowledge/files'].map(async path=>
    ((await (await request.get('/api'+path)).json()) as unknown[]).length));
  const initial=await counts();
  await page.goto('/');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  const gallery=page.getByRole('region',{name:'Template gallery'});
  await expect(gallery.locator('[data-template-id="brain-gym-v3"]')).toBeVisible();
  await expect(gallery.locator('[data-template-id="brain-gym-v2"]')).toHaveCount(0);
  await gallery.getByRole('button',{name:'Browse archive'}).click();
  await gallery.getByLabel('Search templates').fill('Brain Gym');
  await expect(gallery.locator('.template-card')).toHaveCount(2);
  await gallery.getByRole('button',{name:'Inspect Brain Gym v2'}).click();
  let detail=page.getByRole('dialog',{name:'Brain Gym v2'});
  await expect(detail.getByText('Expected result')).toBeVisible();
  await detail.getByRole('button',{name:'Inspect current alternative'}).click();
  detail=page.getByRole('dialog',{name:'Brain Gym',exact:true});
  await expect(detail).toBeVisible();
  await detail.getByRole('button',{name:'View graph'}).click();
  await page.keyboard.press('Escape');
  await gallery.getByRole('button',{name:'Back to templates'}).click();
  await gallery.getByLabel('Search templates').fill('Chat Reconstructed');
  await expect(gallery.locator('.template-card')).toHaveCount(1);
  await expect(gallery.getByRole('button',{name:'Inspect Chat with Memory'})).toBeVisible();
  expect(await counts()).toEqual(initial);
});

test('creation failure stays in the dialog and retry uses the same request',async({page,request})=>{
  const before=await (await request.get('/api/workflows')).json() as unknown[];
  const requests:string[]=[];
  await page.route('**/api/workflow-templates/multichat/instantiate',async route=>{
    requests.push(route.request().postDataJSON().requestId as string);
    if(requests.length===1) await route.fulfill({status:500,json:{message:'Simulated creation failure'}});
    else await route.continue();
  });
  await page.goto('/');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Inspect MultiChat'}).click();
  const dialog=page.getByRole('dialog',{name:'MultiChat'});
  await dialog.getByRole('button',{name:'Use template'}).click();
  await expect(dialog.getByRole('alert')).toHaveText('Simulated creation failure');
  expect((await (await request.get('/api/workflows')).json()) as unknown[]).toHaveLength(before.length);
  await dialog.getByRole('button',{name:'Use template'}).click();
  await expect(dialog).toBeHidden();
  expect(requests).toHaveLength(2);expect(requests[0]).toBe(requests[1]);
});
