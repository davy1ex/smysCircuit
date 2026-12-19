import {test,expect} from '@playwright/test';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {writeFileSync,mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';
import {readFileSync} from 'node:fs';

test.use({video:process.env.CAPTURE_CW3?'on':'off'});
test('save, attach, review and pin Markdown versions',async({page,playwright})=>{
  test.setTimeout(120000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['# Outline\n\n## Opening\nA quiet desk.','# Outline\n\n## Opening\nA phone lights up.',
    '# Outline\n\n## Opening\nA phone lights up.'],20);
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    graph.name='Markdown review';
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await api.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{data:{providerId:p.id}});
    const other=await (await api.post('/api/chats',{data:{workflowId:w.id,name:'Opening review'}})).json() as WorkflowRecord;
    await page.goto(origin);await openChatPipeline(page,w.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'Markdown review',exact:true}).click();
    const chat=page.locator('.document-editor.visible .conversation-surface');
    async function send(text:string,answer:string){
      await chat.getByRole('textbox',{name:'Message'}).fill(text);
      await chat.getByRole('button',{name:'Send',exact:true}).click();
      await expect(chat.getByText(answer,{exact:true})).toBeVisible({timeout:15000});
    }
    await send('Draft a YouTube outline.','A quiet desk.');
    await chat.getByLabel('Actions for Assistant').last().click();
    await chat.getByRole('button',{name:'Save as artifact'}).click();
    let dialog=page.getByRole('dialog',{name:'Save as artifact'});
    await dialog.getByRole('textbox',{name:'Artifact title'}).fill('Video outline');
    await expect(dialog.getByText('A quiet desk.',{exact:true})).toBeVisible();
    await dialog.getByRole('textbox',{name:'Artifact Markdown'}).fill('# Outline\n\n## Opening\nA quiet desk.\n\nReview notes.');
    await dialog.getByRole('button',{name:'Save artifact'}).click();
    await expect(dialog).toBeHidden();
    // Open the independent chat through the workspace's chat library.
    await chat.getByRole('button',{name:'Back to graph'}).click();
    await page.getByRole('button',{name:'Chats',exact:true}).click();
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'Opening review',exact:true}).click();
    await chat.getByRole('button',{name:'Artifacts',exact:true}).click();
    dialog=page.getByRole('dialog',{name:'Markdown artifacts'});
    await dialog.getByRole('button',{name:'Attach version 1'}).click();
    await expect(dialog).toBeHidden();
    await send('Revise the opening section.','A phone lights up.');
    expect(JSON.stringify(f.requests[1]!.body)).toContain('A quiet desk.');
    await chat.getByLabel('Actions for Assistant').last().click();
    await chat.getByRole('button',{name:'Update existing artifact'}).click();
    dialog=page.getByRole('dialog',{name:'Review artifact changes'});
    await dialog.getByRole('combobox',{name:'Existing artifact'}).selectOption({label:'Video outline · v1'});
    await dialog.getByRole('button',{name:'Review proposal'}).click();
    await expect(dialog.getByLabel('Markdown diff')).toContainText('A phone lights up.');
    await dialog.getByRole('button',{name:'Discard'}).click();
    expect((await (await api.get('/api/markdown-artifacts')).json())[0].revision).toBe(1);
    await chat.getByLabel('Actions for Assistant').last().click();
    await chat.getByRole('button',{name:'Update existing artifact'}).click();
    await dialog.getByRole('combobox',{name:'Existing artifact'}).selectOption({label:'Video outline · v1'});
    await dialog.getByRole('button',{name:'Review proposal'}).click();
    await dialog.getByRole('button',{name:'Apply changes'}).click();
    await expect(dialog).toBeHidden();
    expect((await (await api.get('/api/markdown-artifacts')).json())[0].revision).toBe(2);
    await chat.getByRole('button',{name:'Artifacts',exact:true}).click();
    await page.getByRole('button',{name:/Video outline · v2/}).click();
    dialog=page.getByRole('dialog',{name:'Markdown artifact'});
    await dialog.getByLabel('Document version').selectOption('1');
    await expect(dialog.getByText('A quiet desk.',{exact:true})).toBeVisible();
    await dialog.getByRole('button',{name:'Close expanded view'}).click();
    await server.stop();await server.start();await page.reload();
    expect((await (await api.get('/api/chats/'+other.id+'/markdown')).json())[0].revision).toBe(1);
    await openChatPipeline(page,w.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'Opening review',exact:true}).click();
    await chat.getByRole('button',{name:'Artifacts',exact:true}).click();
    await page.getByRole('button',{name:/Video outline · v2/}).click();
    const reopened=page.getByRole('dialog',{name:'Markdown artifact'});
    await reopened.getByLabel('Document version').selectOption('1');
    await expect(reopened.getByText('Review notes.',{exact:true})).toBeVisible();
    await reopened.getByRole('button',{name:'Close expanded view'}).click();
    const response=chat.locator('.conversation-message.from-model').last();
    await response.getByText('A phone lights up.',{exact:true}).evaluate(el=>{
      const range=document.createRange();range.selectNodeContents(el);
      const selection=window.getSelection()!;selection.removeAllRanges();selection.addRange(range);
      el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
    });
    await response.getByLabel('Actions for Assistant').click();
    await response.getByRole('button',{name:'Save as artifact'}).click();
    const fragment=page.getByRole('dialog',{name:'Save as artifact'});
    await expect(fragment.getByRole('textbox',{name:'Artifact Markdown'})).toHaveValue('A phone lights up.');
    await fragment.getByRole('textbox',{name:'Artifact title'}).fill('Selected opening');
    await fragment.getByRole('button',{name:'Save artifact'}).click();
    await expect(fragment).toBeHidden();
    const saved=await (await api.get('/api/markdown-artifacts')).json() as {name:string;content:string}[];
    expect(saved.find(d=>d.name==='Selected opening')?.content).toBe('A phone lights up.');

    if(process.env.CAPTURE_CW3) {
      mkdirSync('.data/cw3',{recursive:true});
      writeFileSync('.data/cw3/fixture-requests.json',JSON.stringify(f.requests.map(r=>r.body),null,2));
    }
  } finally {await api.dispose();await server.close();await f.close();}
});
