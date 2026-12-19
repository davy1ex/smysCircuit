import {readFileSync} from 'node:fs';
import {expect,type Page} from '@playwright/test';

export async function openChatPipeline(page:Page,workflowId?:string) {
  const navigation=await (await page.request.get(new URL('/api/workspace/navigation',page.url()).href)).json() as {
    pipelines:{id:string;name:string;chatCompatible:boolean}[];
  };
  let pipeline=navigation.pipelines.find(p=>p.id===workflowId) ?? navigation.pipelines.find(p=>p.chatCompatible);
  if(!pipeline) {
    const graph=JSON.parse(readFileSync('examples/workflows/21-chat-reconstructed.json','utf8'));
    const response=await page.request.post(new URL('/api/workflows',page.url()).href,{headers:{origin:new URL(page.url()).origin},data:{graph}});
    expect(response.ok()).toBeTruthy();
    const record=await response.json() as {id:string;definition:{name:string}};
    pipeline={id:record.id,name:record.definition.name,chatCompatible:true};
  }
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(pipeline.name);
  await library.locator('.platform-card-title').filter({hasText:pipeline.name}).first().click();
  await expect(page.locator('.document-editor.visible .workspace-heading > strong')).toHaveText(pipeline.name);
  await page.getByRole('button',{name:'Chats',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Chats'})).toBeVisible();
}

export async function openConversation(page:Page,name:string,id?:string) {
  const response=await page.request.get(new URL('/api/workspace/navigation',page.url()).href);
  const data=await response.json() as {conversations:{id:string;name:string;workflowId:string}[]};
  const chat=data.conversations.find(c=>id ? c.id===id : c.name===name);
  if(!chat) throw new Error('Conversation not found: '+name);
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByLabel('Search workspace').fill(name);
  const card=library.locator('.platform-card').filter({has:page.getByRole('button',{name:'Conversations',exact:false})}).first();
  await card.getByRole('button',{name:/Conversations ·/}).click();
  await library.locator('.nav-chat[data-conversation-id="' + chat.id + '"]').getByRole('button',{name:chat.name,exact:true}).click();
}
