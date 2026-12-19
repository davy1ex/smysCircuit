import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import type {WorkflowRecord} from '@circuits/contracts';
import {productionServer} from './helpers/production-server.ts';

test('ordinary graph reads a Markdown version and reviews a proposal',async({page,playwright})=>{
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  try {
    const doc=await (await api.post('/api/markdown-artifacts',{data:{name:'Graph outline',content:'# Opening\n\nGraph text',sensitivity:'normal'}})).json();
    const graph=JSON.parse(readFileSync('examples/workflows/markdown-artifact-review.json','utf8'));
    for(const n of graph.nodes) if(n.config.artifactId)n.config.artifactId=doc.id;
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await page.goto(origin);
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    const library=page.getByRole('region',{name:'Workflow library'});
    await library.getByLabel('Search workspace').fill(graph.name);
    await library.locator('.platform-card-title').filter({hasText:graph.name}).first().click();
    const editor=page.locator('.document-editor.visible');
    await editor.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(async()=>((await (await api.get('/api/workflows/'+w.id+'/runs')).json()) as {status:string}[])[0]?.status).toBe('succeeded');
    await editor.locator('[data-id="viewer"]').getByRole('button',{name:'Expand output'}).click();
    let focus=page.getByRole('dialog',{name:/Node Focus/});
    await expect(focus.locator('.focus-output').getByText('Graph text',{exact:true})).toBeVisible();
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await editor.locator('[data-id="proposal"]').getByRole('button',{name:'Expand editor'}).click();
    focus=page.getByRole('dialog',{name:/Node Focus/});
    await focus.getByRole('button',{name:'Review Markdown proposal'}).click();
    const review=page.getByRole('dialog',{name:'Review artifact changes'});
    await review.getByRole('textbox',{name:'Artifact Markdown'}).fill('# Opening\n\nEdited graph text');
    await review.getByRole('button',{name:'Apply changes'}).click();
    await expect(review).toBeHidden();
    expect((await (await api.get('/api/markdown-artifacts/'+doc.id)).json()).revision).toBe(2);
  } finally {await api.dispose();await server.close();}
});
