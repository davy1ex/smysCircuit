import {useTemplate} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Workflow,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';

const examples=[
  ['hello-intelligence','Hello Intelligence'],['chatgpt-disassembled','ChatGPT Disassembled'],
  ['controlled-amnesia','Controlled Amnesia'],['internet-argument-machine','Internet Argument Machine'],
  ['broken-telephone','Broken Telephone'],['human-interlock',"I Didn't Ask You To"],
  ['brain-gym','Brain Gym'],['context-laboratory','Context Laboratory'],['intellectual-department','Intellectual Department'],
  ['genesis-machine','Genesis Machine — The Future of Intelligence']
] as const;

test('recording examples open independently with one local model selection and no inference',async({page,request})=>{
  test.setTimeout(90000);
  const f=await fixture('json');
  const origin='http://127.0.0.1:4399';
  try {
    const profile=await request.post('/api/providers',{headers:{origin},data:{
      alias:'layout-preview',endpoint:f.endpoint,model:'fixture',stream:false
    }});
    expect(profile.ok()).toBeTruthy();
    if(process.env.CAPTURE_C0034) await page.setViewportSize({width:1920,height:1080});
    await page.goto('/');
    await expect(page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{selected:true})).toBeVisible();
    for(const [id,name] of examples) {
      const template=await (await request.get('/api/examples/'+id)).json() as Workflow;
      await page.getByRole('button',{name:'Templates',exact:true}).click();
      await useTemplate(page,name);
      await expect(page.getByRole('dialog',{name:'Templates'})).toHaveCount(0);
      const selected=page.getByRole('tablist',{name:'Open workflows'}).getByRole('tab',{name:new RegExp('^'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?: \\(\\d+\\))?$'),selected:true});
      await expect(selected).toBeVisible();
      const workflowId=await selected.getAttribute('data-workflow-id');
      const editor=page.locator('.document-editor.visible');
      await expect(editor.locator('.react-flow__node-circuit')).toHaveCount(template.nodes.length);
      await expect(editor.locator('.react-flow__edge')).toHaveCount(template.edges.length);
      const providerLabel=id==='hello-intelligence'?'LLM Inference provider':'Shared model provider';
      const providerNode=template.nodes.find(n=>n.type===(id==='hello-intelligence'?'core.llm':'core.provider'));
      if(providerNode) await editor.locator('.react-flow__node').filter({has:page.locator('.node-header strong',{hasText:providerNode.label})}).hover();
      await editor.getByRole('combobox',{name:providerLabel,exact:true}).selectOption({label:'layout-preview · fixture'});
      await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
      const bindings=await (await request.get('/api/workflows/'+workflowId+'/provider-bindings')).json();
      expect(bindings['demo-model']).toBeTruthy();
      expect(await (await request.get('/api/workflows/'+workflowId+'/runs')).json()).toEqual([]);
      const boxes=await editor.locator('.react-flow__node-circuit').evaluateAll(nodes=>nodes.map(node=>{
        const r=node.getBoundingClientRect();
        return {name:node.getAttribute('data-id'),left:r.left,right:r.right,top:r.top,bottom:r.bottom};
      }));
      for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
        const a=boxes[i]!,b=boxes[j]!;
        expect(a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top,
          `${name} nodes ${a.name} and ${b.name} overlap`).toBeFalsy();
      }
      if(process.env.CAPTURE_C0034) {
        await page.getByRole('button',{name:'Fit View'}).click();
        await page.waitForTimeout(800);
        await page.screenshot({path:'docs/images/c0034-'+id+'.png'});
      }
      const current=await (await request.get('/api/workflows/'+workflowId)).json() as WorkflowRecord;
      expect(current.definition.name).toMatch(new RegExp('^'+name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?: \\(\\d+\\))?$'));
      expect(await (await request.get('/api/examples/'+id)).json()).toEqual(template);
      await selected.locator('..').getByRole('button',{name:/Close/}).click();
    }
    expect(f.requests).toHaveLength(0);
  } finally {await f.close();}
});
