import {test,expect} from '@playwright/test';

for(const [width,height] of [[948,800],[1280,800],[1920,1080]] as const) {
  test('template gallery occupies the workspace at '+width,async({page})=>{
    await page.setViewportSize({width,height});
    await page.goto('/');
    const templates=page.getByRole('button',{name:'Templates',exact:true});
    await templates.click();
    const gallery=page.getByRole('region',{name:'Template gallery'});
    await expect(gallery.getByRole('button',{name:'Inspect MultiChat'})).toBeAttached();
    const box=await gallery.boundingBox();
    const rail=await page.locator('.workspace-rail').first().boundingBox();
    const heading=await page.locator('.workspace-heading').first().boundingBox();
    expect(box).toBeTruthy();expect(rail).toBeTruthy();expect(heading).toBeTruthy();
    expect(box!.x).toBeCloseTo(rail!.x+rail!.width,0);
    expect(box!.y).toBeCloseTo(heading!.y+heading!.height,0);
    expect(box!.x+box!.width).toBeCloseTo(width,0);
    expect(box!.y+box!.height).toBeCloseTo(height,0);
    await expect(gallery.getByRole('heading',{name:'Templates',exact:true})).toBeInViewport();
    await expect(gallery.getByRole('button',{name:'Inspect MultiChat'})).toBeInViewport();
    expect(await gallery.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+20));
    })).toBe(true);
    await gallery.getByRole('button',{name:'Return to editor'}).click();
    await expect(gallery).toBeHidden();
    await expect(page.locator('.document-editor.visible')).toBeVisible();
  });
}
