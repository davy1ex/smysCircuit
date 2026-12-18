import {useTemplate} from './helpers/library.ts';
import {openActions,openWorkflowActions,openRecordedEvidence} from './helpers.ts';
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fixture } from '../fixtures/provider.ts';

test('Context Laboratory edits documents, orders sources, isolates and exports',async({page})=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Alias',{exact:true}).fill('context-fixture');
    await settings.getByLabel('Endpoint base URL').fill(f.endpoint);
    await settings.getByLabel('Model ID').fill('fixture-model');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByText('Provider saved.')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Context Laboratory');
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveText('Context Laboratory');
    const card=(label:string)=>page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:label})});
    await card('Shared model').hover();
    await card('Shared model').getByRole('combobox').selectOption({label:'context-fixture · fixture-model'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    const dismiss=page.getByRole('button',{name:'Dismiss message'});
    if(await dismiss.isVisible()) await dismiss.click();
    if(process.env.CAPTURE_C0022) await page.screenshot({path:'docs/images/c0022-workflow.png'});
    const manual=card('Field notes');
    await manual.hover();
    await expect(manual.getByLabel('Document 1 text',{exact:true})).toHaveValue(/fictional/);
    if(process.env.CAPTURE_C0022) {
      const box=await manual.boundingBox();
      if(box) {
        await page.mouse.move(box.x-12,box.y+8);
        await page.mouse.wheel(0,-550);
        await page.waitForTimeout(300);
        await page.screenshot({path:'docs/images/c0022-context-editor.png'});
        await page.getByRole('button',{name:/fit view/i}).click();
      }
    }
    await manual.getByRole('button',{name:'Add Text'}).click();
    await manual.getByLabel('Document 3 title').fill('Third note');
    await manual.getByLabel('Document 3 text',{exact:true}).fill('Private test note');
    await manual.getByLabel('Document 3 sensitivity').selectOption('private');
    await manual.getByRole('button',{name:'Move document 3 up'}).click();
    await manual.getByRole('button',{name:'Inspect resolved context'}).click();
    await expect(manual.locator('pre')).toContainText('Private test note');
    await manual.getByRole('button',{name:'Remove document 2'}).click();
    const merge=card('Combined context');
    await merge.hover();
    await merge.getByRole('button',{name:'Move Memo context / context up'}).click();
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(2);
    expect(f.requests.filter(r=>JSON.stringify(r.body).includes('Weather station'))).toHaveLength(1);
    await card('With context').locator('.node-header').click();
    await openActions(page);
    await page.getByRole('button',{name:'Inspect',exact:true}).first().click();
    const evidence=await openRecordedEvidence(page);
    await expect(evidence).toContainText('Weather station');
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    await card('Combined context').locator('.node-header').click();
    await openActions(page);
    await page.getByRole('button',{name:'Pin Output'}).click();
    await openActions(page);
    await expect(page.getByRole('button',{name:'Unpin'})).toBeVisible();
    await openActions(page);
    await page.getByRole('button',{name:'Unpin'}).click();
    await page.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(300);
    const wire=page.locator('.document-editor.visible .react-flow__edge[data-id="toggle-context"] .wire-core');
    const point=await wire.evaluate((el:SVGPathElement)=>{
      const hits:string[]=[];
      for(let i=1;i<20;i++) {
        const p=el.getPointAtLength(el.getTotalLength()*i/20);
        const q=p.matrixTransform(el.getScreenCTM()!);
        const hit=document.elementFromPoint(q.x,q.y);
        hits.push(Math.round(q.x)+','+Math.round(q.y)+':'+hit?.getAttribute('class'));
        if(hit?.closest('.react-flow__edge')===el.closest('.react-flow__edge'))
          return {x:q.x,y:q.y};
      }
      throw new Error('No exposed point on the context wire '+hits.join(' '));
    });
    await page.mouse.click(point.x,point.y);
    await expect(page.locator('.document-editor.visible .react-flow__edge.selected')).toHaveAttribute('data-id','toggle-context');
    await page.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Disable wire'}).click();
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await card('With context').locator('.node-header').click();
    await openActions(page);
    await page.getByRole('button',{name:'Run Node',exact:true}).click();
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    await expect.poll(()=>f.requests.length).toBe(3);
    expect(JSON.stringify(f.requests[2]!.body)).not.toContain('Weather station');
    const downloadPromise=page.waitForEvent('download');
    await openWorkflowActions(page);
    await page.getByRole('button',{name:'Export',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'Export workflow'})).toContainText('private');
    await page.getByRole('button',{name:'Download JSON'}).click();
    const path=await (await downloadPromise).path();
    if(!path) throw new Error('Missing download');
    const graph=JSON.parse(readFileSync(path,'utf8'));
    await page.locator('.document-editor.visible input[type=file]').setInputFiles({name:'lab.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(graph))});
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveText('Context Laboratory');
    expect(f.requests).toHaveLength(3);
  } finally {await f.close();}
});
