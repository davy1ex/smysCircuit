import {chromium,expect} from '@playwright/test';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';

const directory=mkdtempSync(join(tmpdir(),'smys-settings-restart-'));
const reservation=createServer();
await new Promise(r=>reservation.listen(0,'127.0.0.1',r));
const port=reservation.address().port;
await new Promise(r=>reservation.close(r));
const base='http://127.0.0.1:'+port;
let child;
async function start() {
  child=spawn(process.execPath,['dist/server.mjs'],{env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory},stdio:['ignore','pipe','pipe']});
  let stderr='';
  child.stderr.on('data',b=>{stderr+=b;});
  await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Startup timeout '+stderr)),10000);
    child.stdout.on('data',b=>{if(String(b).includes('listening on')) {clearTimeout(timer);resolve();}});
    child.once('exit',code=>{clearTimeout(timer);reject(new Error('Server exited '+code+' '+stderr));});
  });
}
async function stop() {
  if(child && child.exitCode===null) {const ended=once(child,'exit');child.kill('SIGTERM');await ended;}
}
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser;
try {
  await start();
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const open=async()=>{
    await page.goto(base);
    await page.getByRole('button',{name:'Settings',exact:true}).click();
    const d=page.getByRole('dialog',{name:'Settings'});
    await d.getByRole('button',{name:'Execution',exact:true}).click();
    return d;
  };
  let dialog=await open();
  const field=()=>dialog.getByRole('spinbutton',{name:'Active time limit',exact:true});
  await field().fill('73');await field().press('Enter');
  await expect(dialog.getByText('Effective · 73 · Application preference')).toBeVisible();
  await stop();await start();
  dialog=await open();
  await expect(field()).toHaveValue('73');
  await dialog.getByRole('button',{name:'Reset Active time limit'}).click();
  await expect(field()).toHaveValue('300');
  console.log('PASS production UI: value 73 persisted across server restart and reset to 300');
} finally {
  await browser?.close();await stop();rmSync(directory,{recursive:true,force:true});
}
