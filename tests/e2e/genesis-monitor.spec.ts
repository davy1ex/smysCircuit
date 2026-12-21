import {expectActiveWorkflow} from './helpers/workflow-navigation.ts';
import {setPresentation} from './helpers.ts';
import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

test('Genesis monitoring shows real fixture streaming, stable inspection and committed report',async({page,request})=>{
  test.setTimeout(60000);
  const f=await fixture('stream',Array.from({length:8},(_,i)=>'# Fixture proposal '+(i+1)+'\n\nA thinking instrument that lets a person compare hypotheses and inspect the evidence before choosing an experiment.'),700);
  const headers={origin:'http://127.0.0.1:4399'};
  try {
    const p=await (await request.post('/api/providers',{headers,data:{alias:'genesis-browser',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    const graph=await (await request.get('/api/examples/genesis-machine')).json() as Workflow;
    const w=await (await request.post('/api/workflows',{headers,data:{graph}})).json() as WorkflowRecord;
    await request.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{headers,data:{providerId:p.id}});
    await page.setViewportSize({width:1440,height:900});
    await page.goto('/');
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await page.getByRole('region',{name:'Workflow library'}).locator('.platform-card-title').filter({hasText:graph.name}).click();
    await expectActiveWorkflow(page,graph.name);
    const editor=page.locator('.document-editor.visible');
    await setPresentation(editor,'monitor');
    await expect(editor.getByLabel('Canvas presentation')).toHaveValue('monitor');
    await page.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    await expect(editor.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await expect(editor.locator('.group-header')).toHaveCount(5);
    if(process.env.CAPTURE_C0037) await page.screenshot({path:'docs/images/c0037-genesis-monitor.png'});
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect(editor.locator('.monitor-stream').first()).toBeVisible();
    await expect(editor.locator('.group-frame.running').first()).toBeVisible();
    if(process.env.CAPTURE_SMYS_SHELL) await page.screenshot({path:'docs/images/shell/genesis-monitor.png'});
    if(process.env.CAPTURE_C0037) await page.screenshot({path:'docs/images/c0037-genesis-streaming.png'});
    await setPresentation(page,'graph');
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    if(process.env.CAPTURE_C0037) await page.screenshot({path:'docs/images/c0037-mode-switch.png'});
    await setPresentation(page,'monitor');
    await editor.getByRole('tab',{name:'Results',exact:true}).click();
    await expect(editor.locator('.monitor-status')).toContainText('succeeded',{timeout:30000});
    await expect(editor.locator('.monitor-status')).toContainText('8 calls started · 8 completed');
    expect(f.requests).toHaveLength(8);
    const runs=await (await request.get('/api/workflows/'+w.id+'/runs')).json() as unknown[];
    expect(runs).toHaveLength(1);
    await editor.getByRole('button',{name:'Operator dock',exact:true}).click();
    if(process.env.CAPTURE_C0037) await page.screenshot({path:'docs/images/c0037-genesis-complete.png'});
  } finally {await f.close();}
});
