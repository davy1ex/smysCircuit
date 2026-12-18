import {chromium,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtempSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {once} from 'node:events';

const phase=process.argv[2];
if(!['before','after'].includes(phase)) throw new Error('Choose before or after');
const directory=mkdtempSync(join(tmpdir(),'smys-settings-capture-'));
const reservation=createServer();
await new Promise(r=>reservation.listen(0,'127.0.0.1',r));
const port=reservation.address().port;
await new Promise(r=>reservation.close(r));
const base='http://127.0.0.1:'+port;
const buildRoot=resolve(process.env.SMYS_CAPTURE_BUILD_ROOT ?? '.');
const environment=Object.fromEntries(Object.entries(process.env).filter(([key])=>!key.startsWith('CIRCUITS_PROVIDER_') && key!=='CIRCUITS_DEV'));
const child=spawn(process.execPath,['dist/server.mjs'],{cwd:buildRoot,env:{...environment,PORT:String(port),CIRCUITS_DATA_DIR:directory},stdio:['ignore','pipe','pipe']});
let browser;
try {
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Startup timeout')),10000);
    child.stdout.on('data',b=>{if(String(b).includes('listening on')) {clearTimeout(timer);resolve();}});
    child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code));});
  });
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
  for(const [width,height] of [[1280,800],[1920,1080]]) {
    const page=await browser.newPage({viewport:{width,height}});
    if(width===1280) {
      const response=await page.request.post(base+'/api/providers',{headers:{origin:base},data:{
        alias:'local-example',endpoint:'http://127.0.0.1:1234/v1',model:'Example model',stream:true,dialect:'lm-studio'
      }});
      if(!response.ok()) throw new Error(await response.text());
    }
    await page.goto(base);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const dialog=page.getByRole('dialog',{name:'Settings'});
    await expect(dialog.getByRole('heading',{name:'General'})).toBeVisible();
    const dir='docs/images/c00631/'+phase;mkdirSync(dir,{recursive:true});
    const capture=async name=>{await page.mouse.move(10,10);await page.screenshot({path:dir+'/'+name+'-'+width+'.png'});};
    await capture('general');
    await dialog.getByRole('button',{name:'Inference',exact:true}).click();
    await dialog.getByLabel('Provider profile').selectOption({label:'local-example'});
    await capture('inference');
    await dialog.getByRole('button',{name:'Models & Providers',exact:true}).click();
    const models=page.getByRole('dialog',{name:'Provider settings'});
    await models.getByRole('button',{name:/local-example/}).click();
    await expect(models.getByLabel('Model ID')).toHaveValue('Example model');
    await capture('models');
    await page.close();
  }
} finally {
  await browser?.close();
  if(child.exitCode===null) {const ended=once(child,'exit');child.kill('SIGTERM');await ended;}
  rmSync(directory,{recursive:true,force:true});
}
