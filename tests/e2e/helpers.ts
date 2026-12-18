import type { Locator, Page } from '@playwright/test';
type Scope=Locator|Page;
export async function openOperator(page:Page) {
  await page.getByRole('dialog',{name:/^(Templates|New circuit)$/}).waitFor({state:'hidden'});
  const editor=page.locator('.document-editor.visible');
  const dock=editor.getByRole('complementary',{name:'Operator dock'});
  if(!await dock.isVisible()) await editor.getByRole('button',{name:'Operator dock',exact:true}).click();
  await dock.getByRole('tab',{name:'Operate'}).click();
}
export async function openRecordedEvidence(page:Page) {
  const editor=page.locator('.document-editor.visible');
  await editor.getByRole('button',{name:'Recorded details'}).click();
  const focus=page.getByRole('dialog',{name:/Node Focus/});
  await focus.getByText('Provider request and execution evidence').click();
  return focus;
}
export async function openActions(scope:Scope) {
  const history=scope.getByRole('button',{name:'Close history'});
  if(await history.isVisible()) await history.click();
  const trigger=scope.locator('.context-trigger:visible');
  if(await trigger.getAttribute('aria-expanded')!=='true') await trigger.click();
}
export async function openWorkflowActions(scope:Scope) {
  const summary=scope.locator('.workflow-actions summary:visible');
  if(!await scope.locator('.workflow-actions[open] .shell-menu:visible').count()) await summary.click();
}
export async function openHistory(scope:Scope) {
  if(!await scope.getByLabel('Run history').isVisible()) await scope.getByRole('button',{name:'History',exact:true}).click();
}
export async function setPresentation(scope:Scope,mode:'graph'|'monitor') {
  await scope.locator('select[aria-label="Canvas presentation"]:visible').selectOption(mode);
}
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
