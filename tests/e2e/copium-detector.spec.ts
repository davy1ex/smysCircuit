import {workflowTitle,activeWorkflowId} from './helpers/workflow-navigation.ts';
import {useTemplate} from './helpers/library.ts';
import {openWorkflowGuide as openOperator} from './helpers/library.ts';
import {test,expect} from '@playwright/test';
import type {Page} from '@playwright/test';
import {mkdirSync,readFileSync} from 'node:fs';
import type {HumanProfile,Provider} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {clickWire} from './helpers.ts';

const headers={origin:'http://127.0.0.1:4399'};
async function shot(page:Page,name:string) {
  if(process.env.CAPTURE_C0044) {
    mkdirSync('docs/images/copium-detector',{recursive:true});
    await page.screenshot({path:'docs/images/copium-detector/'+name+'.png'});
  }
}
test('Copium Detector binds local sections, runs, disconnects and compares recorded results',async({page,request})=>{
  test.setTimeout(90000);page.setDefaultTimeout(10000);
  const responses=[
    '# Аудит самообмана\n\nМотивация может вырасти. Размер эффекта неизвестен.',
    '# Аудит логики\n\nСтарый ноутбук справляется с задачами. Удовольствие от покупки — отдельная выгода.',
    '# Аудит принципов\n\nСверь покупку с бюджетом и указанными принципами.',
    '# Искусственная совесть\n\n## Практический вывод\n\nРазумно при условиях. Проверь бюджет и ожидаемую пользу.',
    '# Аудит самообмана\n\nПроверь, не выдаётся ли удовольствие за необходимость.',
    '# Аудит логики\n\nДанные не подтверждают рабочую необходимость покупки.',
    '# Аудит принципов\n\nПринципы недоступны. Учти указанные цели и ограничения.',
    '# Искусственная совесть\n\n## Практический вывод\n\nНедостаточно данных о практической пользе.'
  ];
  const f=await fixture('stream',responses,1200);
  let profileId='',workflowId='',providerId='';
  try {
    const data=JSON.parse(readFileSync('examples/knowledge/copium-recording-ru.json','utf8'));
    const p=await (await request.post('/api/knowledge/import',{headers,data})).json() as HumanProfile;
    profileId=p.id;
    const sections=p.sections;
    const names:Record<string,string>={principles:'Принципы',goals:'Цели',constraints:'Ограничения'};
    const provider=await (await request.post('/api/providers',{headers,data:{alias:'copium-fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    providerId=provider.id;
    await page.setViewportSize({width:1920,height:1080});
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Copium Detector — Artificial Conscience');
    const tab=workflowTitle(page,'Copium Detector — Artificial Conscience');
    await expect(tab).toBeVisible();
    workflowId=await activeWorkflowId(page);
    const editor=page.locator('.document-editor.visible');
    const card=(id:string)=>editor.locator('.react-flow__node[data-id="'+id+'"]');
    for(const id of ['principles','goals','constraints']) {
      await editor.getByRole('button',{name:'Fit View'}).click();
      await card(id).locator('.node-header strong').dblclick();
      const focus=page.getByRole('dialog',{name:/Node Focus/});
      await focus.getByRole('combobox',{name:'Profile',exact:true}).selectOption(p.id);
      await expect(focus.getByRole('combobox',{name:'Profile',exact:true})).toHaveValue(p.id);
      await focus.getByRole('combobox',{name:'Section',exact:true}).selectOption(sections.find(s=>s.name===names[id])!.id);
      if(id==='principles') {
        await focus.getByText(/Preview selected content/).click();
        await shot(page,'02-connected-principles');
      }
      await focus.getByRole('button',{name:'Close expanded view'}).click();
    }
    await editor.getByRole('button',{name:'Fit View'}).click();
    await card('provider').hover();
    await card('provider').getByRole('combobox').selectOption({label:'copium-fixture · fixture'});
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await page.waitForTimeout(500);
    const boxes=await editor.locator('.react-flow__node-circuit').evaluateAll(nodes=>nodes.map(node=>{
      const r=node.getBoundingClientRect();
      return {id:node.getAttribute('data-id'),left:r.left,right:r.right,top:r.top,bottom:r.bottom};
    }));
    for(let i=0;i<boxes.length;i++) for(let j=i+1;j<boxes.length;j++) {
      const a=boxes[i]!,b=boxes[j]!;
      expect(a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top,
        `Nodes ${a.id} and ${b.id} overlap ${JSON.stringify([a,b])}`).toBeFalsy();
    }
    await shot(page,'01-graph');
    await openOperator(page);
    const dock=editor.getByRole('complementary',{name:'Operator dock'});
    await expect(dock).toBeVisible();
    await dock.getByRole('tab',{name:'Operate'}).click();
    for(const label of ['Моё решение','Факты и обстоятельства','Как я это объясняю'])
      await expect(dock.getByRole('textbox',{name:label,exact:true})).toBeVisible();
    await editor.getByRole('button',{name:'Toggle operator dock'}).click();
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length).toBeGreaterThan(0);
    await shot(page,'03-active-fixture');
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:30000});
    expect(f.requests).toHaveLength(4);
    await card('logic').locator('.node-header strong').dblclick();
    await expect(page.getByRole('dialog',{name:/Node Focus/})).toContainText('Аудит логики');
    await shot(page,'04-logic-report');
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await card('bias').locator('.node-header strong').dblclick();
    await expect(page.getByRole('dialog',{name:/Node Focus/})).toContainText('Аудит самообмана');
    await shot(page,'10-bias-report');
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await card('synthesis').locator('.node-header strong').dblclick();
    await expect(page.getByRole('dialog',{name:/Node Focus/})).toContainText('Практический вывод');
    await shot(page,'05-final-assessment');
    await page.getByRole('button',{name:'Close expanded view'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await card('values').locator('.node-header strong').dblclick();
    const connectedRequest=page.getByRole('dialog',{name:/Node Focus/});
    await connectedRequest.getByText('Actual provider request',{exact:true}).click();
    await expect(connectedRequest.locator('details[open] pre')).toContainText('Не беру рассрочку');
    await connectedRequest.locator('details[open] pre').evaluate(el=>el.scrollIntoView({block:'start'}));
    await shot(page,'08-connected-request');
    await connectedRequest.getByRole('button',{name:'Close expanded view'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    const wire=editor.locator('.react-flow__edge[data-id="principles-connection"] .wire-core');
    await clickWire(page,wire,'principles-connection');
    await page.getByRole('complementary',{name:'Operator dock'}).getByRole('button',{name:'Disable wire'}).click();
    await expect(page.getByRole('button',{name:'Saved',exact:true})).toBeVisible();
    await shot(page,'06-principles-disconnected');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>f.requests.length,{timeout:30000}).toBe(8);
    await expect(editor.locator('.run-state')).toContainText('succeeded',{timeout:30000});
    expect(f.requests).toHaveLength(8);
    expect(f.requests.slice(4).every(r=>!JSON.stringify(r.body).includes('Не беру рассрочку'))).toBeTruthy();
    await card('synthesis').locator('.node-header strong').dblclick();
    const focus=page.getByRole('dialog',{name:/Node Focus/});
    await focus.getByRole('button',{name:'Compare results'}).click();
    await expect(focus.getByLabel('Left result')).toBeVisible();
    await expect(focus.getByLabel('Right result')).toBeVisible();
    await expect(focus).toContainText('Недостаточно данных');
    await expect(focus).toContainText('Разумно при условиях');
    await shot(page,'07-recorded-comparison');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await editor.getByRole('button',{name:'Fit View'}).click();
    await card('values').locator('.node-header strong').dblclick();
    const disconnectedRequest=page.getByRole('dialog',{name:/Node Focus/});
    await disconnectedRequest.getByText('Actual provider request',{exact:true}).click();
    await expect(disconnectedRequest.locator('details[open] pre')).not.toContainText('Не беру рассрочку');
    await disconnectedRequest.locator('details[open] pre').evaluate(el=>el.scrollIntoView({block:'start'}));
    await shot(page,'09-disconnected-request');
    await disconnectedRequest.getByRole('button',{name:'Close expanded view'}).click();
  } finally {
    if(workflowId) await request.delete('/api/workflows/'+workflowId,{headers});
    if(profileId) {
      const profiles=await (await request.get('/api/knowledge/profiles')).json() as HumanProfile[];
      const p=profiles.find(p=>p.id===profileId);
      if(p) await request.delete('/api/knowledge/profiles/'+p.id,{headers,data:{revision:p.revision}});
    }
    if(providerId) await request.delete('/api/providers/'+providerId,{headers});
    await f.close();
  }
});
