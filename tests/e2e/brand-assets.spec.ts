import {test, expect} from '@playwright/test';

test('workspace and browser metadata use the S-circuit brand assets',async({page,request})=>{
  await page.goto('/');
  const brand=page.locator('.shell-brand');
  await expect(brand).toContainText('SMYS Circuits');
  await expect(brand.locator('img')).toHaveAttribute('src','/brand/mark.svg');
  await expect.poll(()=>brand.locator('img').evaluate((img:HTMLImageElement)=>img.complete && img.naturalWidth>0)).toBe(true);
  await expect(page.locator('link[rel="icon"][type="image/png"][sizes="32x32"]')).toHaveAttribute('href','/favicon.png');
  await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(0);
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href','/brand/icon-180.png');
  for(const path of ['/favicon.png','/favicon-16.png','/favicon-48.png','/favicon.ico','/brand/icon-180.png']) {
    expect((await request.get(path)).ok()).toBe(true);
  }
  expect((await request.get('/favicon.png')).headers()['content-type']).toContain('image/png');
  const pixels=await page.evaluate(async()=>{
    const image=new Image();image.src='/favicon.png';await image.decode();
    const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d')!;context.drawImage(image,0,0);
    const data=context.getImageData(0,0,canvas.width,canvas.height).data;
    let opaque=0;for(let i=3;i<data.length;i+=4) if(data[i]===255) opaque++;
    return {cornerAlpha:data[3],opaque};
  });
  expect(pixels.cornerAlpha).toBe(0);
  expect(pixels.opaque).toBeGreaterThan(0);
  const manifest=await (await request.get('/site.webmanifest')).json() as {name:string;icons:{src:string}[]};
  expect(manifest.name).toBe('SMYS Circuits');
  for(const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
});
