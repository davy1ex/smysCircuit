import {chromium} from '@playwright/test';
import {mkdirSync,existsSync} from 'node:fs';
const phase=process.argv[2] ?? 'after',url=process.env.SMYS_CAPTURE_URL ?? 'http://127.0.0.1:4482';
if(!['before','after'].includes(phase)) throw Error('Expected before or after');
const dir='docs/images/c00622/'+phase;mkdirSync(dir,{recursive:true});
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
    for(const id of ['hello-intelligence','chat-reconstructed','multichat','document-analysis','personal-assistant','draft-critique-rewrite','model-comparison']) {
      await page.locator('.template-card[data-template-id="'+id+'"] button').click();
      await page.getByRole('button',{name:'Use template'}).waitFor();
      await shot(id);
      if(id==='multichat') {
        await page.getByRole('button',{name:'View graph'}).click();await shot('multichat-graph');
      }
      await page.getByRole('button',{name:'Close template details'}).click();
    }
    if(phase==='after') {
      await page.getByRole('button',{name:'Applications',exact:true}).click();await shot('applications');
      await page.locator('[data-template-id="brain-gym-v3"] button').click();await shot('brain-gym');
      await page.getByRole('button',{name:'Close template details'}).click();
      await page.locator('[data-template-id="copium-detector"] button').click();await shot('copium-detector');
      await page.getByRole('button',{name:'Close template details'}).click();
      await page.getByRole('button',{name:'Laboratory',exact:true}).click();await shot('laboratory');
      await page.getByRole('button',{name:'Playground',exact:true}).click();await shot('playground');
      await page.getByRole('button',{name:'Browse archive'}).click();await shot('archive');
      await page.getByRole('button',{name:'Back to templates'}).click();
      if(process.argv.includes('--create')) {
        await page.locator('[data-template-id="multichat"] button').click();
        await page.getByRole('button',{name:'Use template'}).click();
        await page.getByRole('region',{name:'Template gallery'}).waitFor({state:'hidden'});
        await shot('created-editor');
        await page.getByRole('button',{name:'Workflows',exact:true}).click();
        await page.getByLabel('Search workflows').fill('MultiChat');
        await page.locator('.workflow-row').filter({hasText:'MultiChat'}).first().waitFor();
        await shot('saved-workflow');
      }
    }
    await page.close();
  }
} finally {await browser.close();}
