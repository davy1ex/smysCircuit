import {chromium} from '@playwright/test';
import {mkdirSync,existsSync} from 'node:fs';
const executablePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch(existsSync(executablePath)?{executablePath}:{});
const dir='docs/images/c0062';mkdirSync(dir,{recursive:true});
try {
 for(const [width,height] of [[1280,800],[1920,1080]]) {
  const page=await browser.newPage({viewport:{width,height}});
  const shot=async n=>page.screenshot({path:dir+'/'+n+'-'+width+'.png'});
  const count=async()=> (await (await page.request.get('http://127.0.0.1:4482/api/workflows')).json()).length;
  await page.goto('http://127.0.0.1:4482');
  await page.getByRole('button',{name:'Templates',exact:true}).click();
  await page.getByRole('button',{name:'Inspect MultiChat',exact:true}).waitFor();
  const before=await count();
  await shot('gallery');
  await page.getByRole('button',{name:'Core',exact:true}).click();await shot('core');
  await page.getByRole('button',{name:'Inspect MultiChat',exact:true}).click();await shot('multichat-result');
  await page.getByRole('button',{name:'View graph'}).click();await shot('multichat-graph');
  if(await count()!==before) throw Error('Preview created a project');
  await page.getByRole('button',{name:'Use template'}).click();
  await page.getByRole('tab',{selected:true,name:/MultiChat/}).waitFor();await shot('created');
  if(await count()!==before+1) throw Error('Unexpected creation count');
  await page.getByRole('button',{name:'Workflows',exact:true}).click();
  await page.getByRole('button',{name:/^MultiChat/}).first().waitFor();await shot('workflows');
  await page.close();
 }
} finally {await browser.close();}
