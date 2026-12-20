import {test,expect} from '@playwright/test';
import type {Provider,WorkflowRecord} from '@circuits/contracts';
import {mkdirSync} from 'node:fs';
import {fixture} from '../fixtures/provider.ts';
import {productionServer} from './helpers/production-server.ts';

test('workspace navigation and lifecycle with a YouTube production discussion',async({page,playwright})=>{
  test.setTimeout(30000);
  const server=await productionServer(),origin=server.origin;
  const api=await playwright.request.newContext({baseURL:origin,extraHTTPHeaders:{origin}});
  const model=await fixture('stream',[
    '## Opening sequence\n\nStart with a wide shot of the desk. Cut to the phone lighting up, then hold on the empty room.\n\n**Sound:** quiet room tone.',
    'Use a three-second pause before the first question. Add a close-up of the calendar to establish the stakes.'
  ],80,true);
  try {
    const p=await (await api.post('/api/providers',{data:{alias:'Studio fixture',endpoint:model.endpoint,model:'studio-model',stream:true}})).json() as Provider;
    await api.put('/api/providers/'+p.id+'/default',{data:{revision:p.revision}});
    const graph=await (await api.get('/api/examples/chat-reconstructed')).json();
    graph.name='Script pipeline';
    const w=await (await api.post('/api/workflows',{data:{graph}})).json() as WorkflowRecord;
    const chat=await (await api.post('/api/chats',{data:{workflowId:w.id,name:'YouTube · Attention economy'}})).json() as WorkflowRecord;
    const project=await (await api.post('/api/workspace/projects',{data:{name:'Video production'}})).json();
    await api.put('/api/workspace/pipelines/'+w.id+'/project',{data:{projectId:project.projects[0].id}});
    await page.goto(origin);
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    const nav=page.getByRole('region',{name:'Workflow library'});
    // Conversations belong to the shared pipeline.
    const pipeline=nav.locator('[data-workflow-id="'+w.id+'"]');
    await pipeline.getByRole('button',{name:/Conversations ·/}).click();
    await nav.locator('.nav-chat').getByRole('button',{name:'YouTube · Attention economy'}).click();
    const view=page.getByRole('dialog',{name:/Conversation Viewer · Conversation/});
    await view.getByRole('textbox',{name:'Message'}).fill('Plan the opening for a YouTube video about attention and notifications.');
    await view.getByRole('button',{name:'Send',exact:true}).click();
    await expect(view.getByText('Start with a wide shot',{exact:false})).toBeVisible();
    await expect(view.locator('.response-metadata summary')).toContainText('fixture-revision');
    await view.getByRole('textbox',{name:'Message'}).fill('How should we pace the first question?');
    await view.getByRole('button',{name:'Send',exact:true}).click();
    await expect(view.getByText('Use a three-second pause',{exact:false})).toBeVisible();
    if(process.env.CAPTURE_CW23) {
      mkdirSync('.data/cw23',{recursive:true});
      await page.screenshot({path:'.data/cw23/01-workspace.png'});
      await page.setViewportSize({width:900,height:650});
      await page.screenshot({path:'.data/cw23/02-narrow.png'});
      await page.setViewportSize({width:1280,height:800});
    }
    await view.getByLabel('Actions for Assistant').first().click();
    await view.getByRole('button',{name:'Branch from here'}).click();
    await view.getByText('Conversation menu', {exact:true}).click();
    await expect(view.getByRole('button',{name:'Go to source message'})).toBeVisible();
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await nav.locator('.nav-row').filter({hasText:'YouTube · Attention economy'}).first().locator('summary').click();
    await nav.locator('.nav-actions[open]').getByRole('button',{name:'Archive',exact:true}).click();
    await nav.getByRole('button',{name:'Archive',exact:true}).first().click();
    await nav.locator('.nav-row').filter({hasText:'YouTube · Attention economy'}).first().locator('summary').click();
    await nav.getByRole('button',{name:'Restore',exact:true}).click();
    await page.reload();
    await page.getByRole('button',{name:'Workflows',exact:true}).click();
    await nav.locator('[data-workflow-id="'+w.id+'"]').getByRole('button',{name:/Conversations ·/}).click();
    await expect(nav.getByRole('button',{name:'YouTube · Attention economy',exact:true})).toBeVisible();
    const preview=await (await api.get('/api/chats/'+chat.id+'/deletion')).json();
    expect(preview.items.length).toBe(2);
    await nav.getByRole('button',{name:'SQLite storage'}).click();
    await expect(page.getByRole('dialog',{name:'SQLite storage'})).toContainText('Database pages');
  } finally {await api.dispose();await server.close();await model.close();}
});
