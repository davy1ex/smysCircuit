import type { Locator, Page } from '@playwright/test';
export async function clickWire(page:Page,wire:Locator,id:string) {
  const find=()=>wire.evaluate((el:SVGPathElement,edgeId)=>{
    for(let i=10;i<90;i+=3) {
      const p=el.getPointAtLength(el.getTotalLength()*i/100);
      const q=p.matrixTransform(el.getScreenCTM()!);
      if(document.elementFromPoint(q.x,q.y)?.closest('.react-flow__edge')?.getAttribute('data-id')===edgeId)
        return {x:q.x,y:q.y};
    }
    return null;
  },id);
  let point=await find();
  if(!point) {
    await page.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(350);point=await find();
  }
  if(!point) throw new Error('Wire is not visible: '+id);
  await page.mouse.click(point.x,point.y);
}
