import {useTemplate} from './helpers/library.ts';
import {createNamedCircuit} from './helpers/library.ts';
import {openActions,openWorkflowActions,openHistory} from './helpers.ts';
import { test, expect } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import { fixture } from '../fixtures/provider.ts';
import { clickWire,openRecordedEvidence } from './helpers.ts';

test('Controlled Amnesia isolates context and supports prompt reuse and portability',async({page})=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Alias',{exact:true}).fill('amnesia-fixture');
    await settings.getByLabel('Endpoint base URL').fill(f.endpoint);
    await settings.getByLabel('Model ID').fill('fixture-model');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByText('Provider saved.')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await page.getByRole('button',{name:'Templates',exact:false}).first().click();
    await useTemplate(page,'Controlled Amnesia');
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveText('Controlled Amnesia');
    const card=(label:string)=>page.locator('.document-editor.visible .react-flow__node').filter({has:page.locator('.node-header strong',{hasText:label})});
    await card('Shared model').hover();
    await card('Shared model').getByRole('combobox').selectOption({label:'amnesia-fixture · fixture-model'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(2);
    const opinion='I love standing desks';
    const bodies=f.requests.map(r=>JSON.stringify(r.body));
    expect(bodies.filter(b=>b.includes(opinion))).toHaveLength(1);
    await expect(page.locator('.document-editor.visible .viewer-scroll')).toHaveCount(2);
    await page.getByRole('button',{name:'Toggle execution console'}).click();
    if(process.env.CAPTURE_C002) await page.screenshot({path:'docs/images/c002-controlled-amnesia.png'});
    await card('Opinion-aware critic').locator('.node-header').click();
    if(process.env.CAPTURE_C002) await page.screenshot({path:'docs/images/c002-inference.png'});
    await openActions(page);
    await page.getByRole('button',{name:'Inspect',exact:true}).click();
    const evidence=await openRecordedEvidence(page);
    await expect(evidence).toContainText(opinion);
    await evidence.getByRole('button',{name:'Close expanded view'}).click();
    const wire=page.locator('.document-editor.visible .react-flow__edge[data-id="toggle-me"] .wire-core');
    await clickWire(page,wire,'toggle-me');
    await expect(page.locator('.document-editor.visible .react-flow__edge.selected')).toHaveAttribute('data-id','toggle-me');
    await page.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Disable wire'}).click();
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    const selected=await page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true}).getAttribute('data-workflow-id').then(v=>v!);
    const saved=await (await page.request.get('/api/workflows/'+selected)).json();
    expect(saved.definition.edges.find((e:{id:string})=>e.id==='toggle-me').enabled).toBe(false);
    await card('Opinion-aware critic').locator('.node-header').click();
    await openHistory(page.locator('.document-editor.visible'));
    const previous=await page.locator('.document-editor.visible').getByLabel('Run history').inputValue();
    await openActions(page);
    await page.getByRole('button',{name:'Run Node',exact:true}).click();
    await openHistory(page.locator('.document-editor.visible'));
    await expect(page.locator('.document-editor.visible').getByLabel('Run history')).not.toHaveValue(previous);
    await expect.poll(()=>f.requests.length).toBe(3);
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    const afterEvidence=await openRecordedEvidence(page);
    expect(JSON.stringify(f.requests[2]!.body)).not.toContain(opinion);
    await expect(afterEvidence).not.toContainText(opinion);
    await afterEvidence.getByRole('button',{name:'Close expanded view'}).click();
    expect(JSON.stringify(f.requests[2]!.body)).not.toContain(opinion);
    if(process.env.CAPTURE_C002) writeFileSync('docs/images/c002-request-isolation.json',JSON.stringify({
      evidence:'Actual HTTP bodies received by the deterministic loopback fixture',
      blind:f.requests.find(r=>!JSON.stringify(r.body).includes(opinion))!.body,
      aware:f.requests.find(r=>JSON.stringify(r.body).includes(opinion))!.body,
      afterDisconnect:f.requests[2]!.body
    },null,2)+'\n');
    await openActions(page);
    await page.getByRole('button',{name:'Pin Output'}).click();
    await openActions(page);
    await expect(page.getByRole('button',{name:'Unpin'})).toBeVisible();
    await card('Shared critic instructions').getByRole('button',{name:'Prompt Library'}).click();
    const library=page.getByRole('dialog',{name:'Prompt Library'});
    await library.getByLabel('Name',{exact:true}).fill('Review prompt');
    await library.getByRole('button',{name:'Create preset'}).click();
    await expect(library.getByRole('button',{name:/Review prompt/})).toBeVisible();
    if(process.env.CAPTURE_C002) await page.screenshot({path:'docs/images/c002-prompt-library.png'});
    await library.getByRole('button',{name:/Logic Auditor/}).click();
    await library.getByRole('button',{name:'Load into node'}).click();
    await expect(card('Shared critic instructions').locator('textarea')).toHaveValue(/Audit the reasoning/);
    const downloadPromise=page.waitForEvent('download');
    await openWorkflowActions(page);
    await page.getByRole('button',{name:'Export',exact:true}).click();
    await page.getByRole('button',{name:'Download JSON'}).click();
    const download=await downloadPromise;
    const path=await download.path();
    if(!path) throw new Error('Missing download');
    const exported=JSON.parse(readFileSync(path,'utf8'));
    expect(exported.edges.find((e:{id:string})=>e.id==='toggle-me').enabled).toBe(false);
    expect(exported).not.toHaveProperty('attempts');
    await page.locator('.document-editor.visible input[type=file]').setInputFiles({name:'roundtrip.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(exported))});
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toHaveText('Controlled Amnesia');
    expect(f.requests).toHaveLength(3);
  } finally {await f.close();}
});

test('assemble two isolated branches from a blank circuit using the component library',async({page})=>{
  const f=await fixture('stream');
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Alias',{exact:true}).fill('assembly-fixture');
    await settings.getByLabel('Endpoint base URL').fill(f.endpoint);
    await settings.getByLabel('Model ID').fill('assembly-model');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByText('Provider saved.')).toBeVisible();
    await settings.getByRole('button',{name:'Close settings'}).click();
    await createNamedCircuit(page,'Assembled comparison');
  await expect(page.getByRole('tab',{name:'Assembled comparison',exact:true})).toHaveAttribute('aria-selected','true');
    await page.getByRole('button',{name:'Components',exact:true}).click();
    for(const type of ['Text Input','System Prompt','Model Provider','Context','LLM Inference','LLM Inference','Markdown Viewer','Markdown Viewer']) {
      await page.locator('.document-editor.visible .library-item[title="Add '+type+'"]').click();
    }
    await page.getByRole('button',{name:'Collapse library'}).click();
    const cards=page.locator('.document-editor.visible .react-flow__node');
    await expect(cards).toHaveCount(8);
    await cards.nth(0).locator('textarea').fill('Evaluate an umbrella subscription');
    await cards.nth(1).locator('textarea').fill('Consider evidence');
    await cards.nth(2).getByRole('combobox').selectOption({label:'assembly-fixture · assembly-model'});
    await cards.nth(3).getByLabel('Document 1 text',{exact:true}).fill('An opinion');
    async function connect(from:number,out:string,to:number,input:string) {
      await cards.nth(from).getByRole('button',{name:new RegExp('Connect output .* '+out+'$')}).focus();
      await page.keyboard.press('Enter');
      await cards.nth(to).getByRole('button',{name:new RegExp('Connect input .* '+input+'$')}).focus();
      await page.keyboard.press('Enter');
    }
    for(const target of [4,5]) {
      await connect(0,'text',target,'input');
      await connect(1,'text',target,'system');
      await connect(2,'model',target,'model');
    }
    await connect(3,'context',5,'context');
    await connect(4,'response',6,'text');
    await connect(5,'response',7,'text');
    await expect(page.locator('.document-editor.visible .react-flow__edge')).toHaveCount(9);
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(page.locator('.document-editor.visible .run-state')).toContainText('succeeded');
    expect(f.requests).toHaveLength(2);
    expect(f.requests.filter(r=>JSON.stringify(r.body).includes('An opinion'))).toHaveLength(1);
    await expect(page.locator('.document-editor.visible .viewer-scroll')).toHaveCount(2);
  } finally {await f.close();}
});
