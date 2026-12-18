import {chromium} from '@playwright/test';
import {mkdirSync,existsSync} from 'node:fs';
const phase=process.argv[2] ?? 'after',url=process.env.SMYS_CAPTURE_URL ?? 'http://127.0.0.1:4482';
const dir='docs/images/c00621/'+phase;mkdirSync(dir,{recursive:true});
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
try {
 for(const [width,height] of [[1280,800],[1920,1080]]) {
  const page=await browser.newPage({viewport:{width,height}});
  await page.goto(url);
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.locator('.template-card').first().waitFor();
  const shot=async n=>page.screenshot({path:dir+'/'+n+'-'+width+'.png'});
  await shot('gallery');
  await page.getByRole('button',{name:'Core',exact:true}).click();await shot('core');
  for(const id of ['hello-intelligence','chat-reconstructed','multichat','document-analysis','personal-assistant','draft-critique-rewrite','model-comparison','brain-gym','copium-detector']) {
   if(['brain-gym','copium-detector'].includes(id)) await page.getByRole('button',{name:'All',exact:true}).click();
   await page.locator('.template-card[data-template-id="'+id+'"] button').click();
   await page.getByRole('button',{name:'Use template'}).waitFor();
   await shot(id);
   await page.getByRole('button',{name:'Close template details'}).click();
  }
  await page.close();
 }
} finally {await browser.close();}
