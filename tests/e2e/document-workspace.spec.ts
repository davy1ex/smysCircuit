import {test,expect} from '@playwright/test';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';
import {openChatPipeline} from './helpers/chat-navigation.ts';

const outline=readFileSync('examples/markdown/mind-training-outline.md','utf8');
const revision='Show a pull-up bar. Ask viewers to remember three words while the host counts ten repetitions.';

test('long outline becomes a shared editable document and a real Markdown file',async({page,playwright})=>{
  test.setTimeout(120000);page.setDefaultTimeout(10000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const f=await fixture('stream',['Let us discuss the idea of training the mind. ',outline,revision],5);
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Fixture',endpoint:f.endpoint,model:'fixture',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));graph.name='Outline discussion';
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    await api.put('/api/workflows/'+w.id+'/provider-bindings/demo-model',{data:{providerId:p.id}});
    const other=await (await api.post('/api/chats',{data:{workflowId:w.id,name:'Opening workshop'}})).json() as WorkflowRecord;
    await page.goto(origin);await openChatPipeline(page,w.id);
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'Outline discussion',exact:true}).click();
    const chat=page.locator('.document-editor.visible .conversation-surface');
    async function send(prompt:string,answer:string) {
      await chat.getByRole('textbox',{name:'Message'}).fill(prompt);await chat.getByRole('button',{name:'Send',exact:true}).click();
      await expect(chat.getByText(answer,{exact:true})).toBeVisible({timeout:15000});
    }
    await send('Discuss a YouTube video about training the mind like a muscle.','Let us discuss the idea of training the mind.');
    await send('Draft the outline for approval.','Can you do ten mental pull-ups?');
    await chat.getByLabel('Actions for Assistant').last().click();await chat.getByRole('button',{name:'Save as artifact'}).click();
    const save=page.getByRole('dialog',{name:'Save as artifact'});
    await save.getByRole('textbox',{name:'Artifact title'}).fill('Mind training outline');
    await save.getByRole('button',{name:'Save artifact'}).click();await expect(save).toBeHidden();
    let dock=page.getByRole('complementary',{name:'Document workspace'});
    await expect(dock.getByRole('heading',{name:'Mind training outline · v1'})).toBeVisible();
    const docs=await (await api.get('/api/markdown-artifacts')).json() as {id:string;content:string;revision:number}[];
    const doc=docs.find(d=>d.content.includes('## Recovery'))!;expect(doc).toBeTruthy();
    const copies=await (await api.get('/api/markdown-artifacts/'+doc.id+'/working-copies')).json() as {path:string}[];
    expect(readFileSync(copies[0]!.path,'utf8')).toBe(doc.content);
    await dock.getByRole('button',{name:'Full screen'}).click();
    const full=page.getByRole('dialog',{name:'Document workspace'});await expect(full.getByText('Sleep and rest support learning.')).toBeVisible();
    await full.getByRole('button',{name:'Close expanded view'}).click();
    await dock.getByRole('button',{name:'Collapse'}).click();
    await chat.getByRole('button',{name:'Back to graph'}).click();await page.getByRole('button',{name:'Chats',exact:true}).click();
    await page.getByRole('dialog',{name:'Chats'}).getByRole('button',{name:'Opening workshop',exact:true}).click();
    await chat.getByRole('button',{name:'Artifacts',exact:true}).click();
    dock=page.getByRole('complementary',{name:'Document workspace'});
    await dock.getByRole('button',{name:'Mind training outline · v1'}).click();
    await dock.getByRole('button',{name:'Attach version 1'}).click();
    await send('Rewrite only the Opening section.','Show a pull-up bar. Ask viewers to remember three words while the host counts ten repetitions.');
    expect(JSON.stringify(f.requests[2]!.body)).toContain('Sleep and rest support learning.');
    await dock.getByText('Review a section from this chat').click();
    await dock.getByLabel('Document section').selectOption({label:'## Opening'});
    await dock.getByLabel('Model response').selectOption({index:1});
    await dock.getByRole('button',{name:'Review section change'}).click();
    await expect(dock.getByLabel('Markdown diff')).toContainText('remember three words');
    await dock.getByRole('button',{name:'Apply changes'}).click();
    await expect(dock.getByRole('heading',{name:'Mind training outline · v2'})).toBeVisible();
    const v2=await (await api.get('/api/markdown-artifacts/'+doc.id)).json() as {content:string};
    expect(v2.content).toContain(revision);expect(v2.content).toContain('## Recovery\n\nSleep and rest support learning.');
    expect(v2.content).toContain('### Examples\n\nRecall a passage');
    expect((await (await api.get('/api/chats/'+other.id+'/markdown')).json())[0].revision).toBe(1);
    await dock.getByText('Markdown files').click();await dock.getByRole('button',{name:'Create working .md'}).click();
    await expect(dock.getByText('Working file · base v2 · current v2')).toBeVisible();
    const files=await (await api.get('/api/markdown-artifacts/'+doc.id+'/working-copies')).json() as {path:string}[];
    const external=files[0]!.path;expect(readFileSync(external,'utf8')).toBe(v2.content);
    writeFileSync(external,readFileSync(external,'utf8').replace('Invite viewers','Encourage viewers'));
    await dock.getByRole('button',{name:'Refresh file'}).click();
    await expect(dock.getByLabel('Markdown diff')).toContainText('Encourage viewers');
    await dock.getByRole('button',{name:'Import file as new version'}).click();
    await expect(dock.getByRole('heading',{name:'Mind training outline · v3'})).toBeVisible();
    await dock.getByText('Version history').click();await dock.getByRole('button',{name:'Review restoration of v1'}).click();
    await expect(dock.getByLabel('Markdown diff')).toContainText('Show a pull-up bar');
    await dock.getByRole('button',{name:'Discard'}).click();
    expect((await (await api.get('/api/markdown-artifacts/'+doc.id+'/versions')).json()).length).toBe(3);
    await dock.getByText('Version history').click();
    await dock.getByRole('button',{name:'Review restoration of v1'}).click();
    await dock.getByRole('button',{name:'Apply changes'}).click();
    await expect(dock.getByRole('heading',{name:'Mind training outline · v4'})).toBeVisible();
    await dock.getByRole('button',{name:'Edit document'}).click();
    await dock.getByRole('textbox',{name:'Document Markdown'}).fill(outline+'\nProduction notes.');
    await dock.getByRole('button',{name:'Save new version'}).click();
    await expect(dock.getByRole('heading',{name:'Mind training outline · v5'})).toBeVisible();
    const history=await (await api.get('/api/markdown-artifacts/'+doc.id+'/versions')).json() as {revision:number;content:string;restoredFrom?:number}[];
    expect(history).toHaveLength(5);expect(history.find(v=>v.revision===1)?.content).toBe(outline);
    expect(history.find(v=>v.revision===4)?.restoredFrom).toBe(1);
    if(process.env.CAPTURE_CW3_WORKSPACE) {
      mkdirSync('.data/cw3-workspace',{recursive:true});
      writeFileSync('.data/cw3-workspace/approved-v2.md',v2.content);
      writeFileSync('.data/cw3-workspace/external-import-v3.md',history.find(v=>v.revision===3)!.content);
      writeFileSync('.data/cw3-workspace/fixture-requests.json',JSON.stringify(f.requests.map(r=>r.body),null,2));
    }
  } finally {await api.dispose();await server.close();await f.close();}
});
