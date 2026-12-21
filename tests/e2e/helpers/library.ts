import {expect,type Page} from '@playwright/test';
import {activeWorkflowId,expectActiveWorkflow} from './workflow-navigation.ts';
export async function openWorkflowGuide(page:Page) {
  await page.getByRole('region',{name:'Template gallery'}).waitFor({state:'hidden'});
  const editor=page.locator('.document-editor.visible');
  const dock=editor.getByRole('complementary',{name:'Operator dock'});
  const toggle=editor.getByRole('button',{name:'Operator dock',exact:true});
  const operate=dock.getByRole('tab',{name:'Operate'});
  await expect.poll(async()=>{
    if(await operate.isVisible()) {
      if(await operate.getAttribute('aria-selected')!=='true') await operate.click();
      return await operate.getAttribute('aria-selected')==='true';
    }
    if(await toggle.count() && await toggle.getAttribute('aria-pressed')==='false') await toggle.click();
    return false;
  },{timeout:10000}).toBe(true);
}
export async function createNamedCircuit(page:Page,name:string) {
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  const library=page.getByRole('region',{name:'Workflow library'});
  await library.getByRole('button',{name:'+ New pipeline'}).click();
  await expect(page.locator('.workspace-heading > strong')).toHaveText(/Untitled circuit/);
  const id=await activeWorkflowId(page);
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await library.getByLabel('Search workspace').fill('Untitled circuit');
  const card=library.locator('[data-workflow-id="'+id+'"]');
  await card.locator('summary').click();
  await card.getByRole('button',{name:'Edit details'}).click();
  const dialog=page.getByRole('dialog',{name:'Edit project details'});
  await dialog.getByLabel('Name',{exact:true}).fill(name);
  await dialog.getByRole('button',{name:'Save details'}).click();
  await page.getByRole('button',{name:'Return to editor'}).click();
  await expectActiveWorkflow(page,name,id);
}

const legacyTemplateIds:Record<string,string>={
  'Hello Intelligence':'hello-intelligence','Controlled Amnesia — Late Friend':'late-friend-amnesia',
  'Copium Detector — Artificial Conscience':'copium-detector','Context Laboratory':'context-laboratory',
  "I Didn't Ask You To":'human-interlock','Genesis Machine — The Future of Intelligence':'genesis-machine',
  'Controlled Amnesia':'controlled-amnesia','Internet Argument Machine':'internet-argument-machine',
  'Broken Telephone':'broken-telephone','MultiChat — Independent Perspectives':'multichat',
  'Chat Reconstructed — Conventional AI Messenger':'chat-reconstructed',
  'Intellectual Conference — Programmable Group Discussion':'intellectual-conference',
  'The Useless Messenger — AI Talking to AI':'useless-messenger',
  'Flip-Flop Detector — Переобувометр':'flip-flop-detector'
};
export async function useTemplate(page:Page,label:string) {
  const clean=label.replace(/ example$/,'');
  const id=legacyTemplateIds[clean] ?? clean.toLowerCase().replace(/ /g,'-');
  const gallery=page.getByRole('region',{name:'Template gallery'});
  const back=gallery.getByRole('button',{name:'Back to templates'});
  if(await back.isVisible()) await back.click();
  await gallery.getByLabel('Search templates').fill('');
  await gallery.getByRole('button',{name:'All',exact:true}).click();
  await gallery.locator('.template-card').first().waitFor();
  const card=gallery.locator('.template-card[data-template-id="'+id+'"]');
  if(!await card.count()) {
    await gallery.getByRole('button',{name:'Browse archive'}).click();
    await card.waitFor();
  }
  await card.getByRole('button').click();
  await page.getByRole('dialog',{name:/.+/}).getByRole('button',{name:'Use template'}).click();
  await page.getByRole('button',{name:'Use template'}).waitFor({state:'hidden'});
}
