import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { fixture } from '../tests/fixtures/provider.ts';
const mode=process.argv[2] ?? 'after';
if(!['before','after'].includes(mode)) throw new Error('Use before or after');
const listener=createServer();
await new Promise(r=>listener.listen(0,'127.0.0.1',r));
const port=listener.address().port;await new Promise(r=>listener.close(r));
const directory=mkdtempSync(join(tmpdir(),'circuits-visual-'));
const env={...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory};
for(const key of ['CIRCUITS_PROVIDER_ENDPOINT','CIRCUITS_PROVIDER_MODEL','CIRCUITS_PROVIDER_KEY','CIRCUITS_DEV']) delete env[key];
const child=spawn(process.execPath,['dist/server.mjs'],{env,stdio:['ignore','pipe','inherit']});
const exited=new Promise(r=>child.once('exit',r));
const base='http://127.0.0.1:'+port;
async function api(path,method='GET',body) {
  const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!res.ok) throw new Error(await res.text());return res.json();
}
let browser,f;
try {
  for(let i=0;i<100;i++){try{await api('/health');break;}catch{await new Promise(r=>setTimeout(r,50));}}
  f=await fixture('slow');
  const p=await api('/providers','POST',{alias:'visual-fixture',endpoint:f.endpoint,model:'fixture-model',stream:true});
  let [w]=await api('/workflows');
  await api('/workflows/'+w.id,'PUT',{revision:w.revision,graph:w.definition,providerBindings:{'demo-model':p.id}});
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
  const context=await browser.newContext({viewport:{width:1280,height:800}});
  const frames=join(directory,'frames');
  if(process.env.CAPTURE_VIDEO) mkdirSync(frames);
  let frame=0;
  async function captureFrames(page,count) {
    if(!process.env.CAPTURE_VIDEO) return;
    for(let i=0;i<count;i++) {
      await page.screenshot({path:join(frames,String(frame++).padStart(4,'0')+'.jpg'),type:'jpeg',quality:75});
      await page.waitForTimeout(120);
    }
  }
  const page=await context.newPage();
  const saves=[];page.on('request',r=>{if(r.method()==='PUT') saves.push(r.url());});
  await page.goto(base);await page.getByRole('button',{name:'Run',exact:true}).click();
  await page.locator('.circuit-card.running').first().waitFor();
  await page.getByRole('button',{name:'Toggle execution console'}).click();
  await page.locator('.node-header').first().click();
  const state=async()=>({pulses:await page.locator('.wire-pulse').count(),running:await page.locator('.circuit-card.running').count(),save:await page.locator('.save-indicator').innerText(),saves:saves.length});
  console.log('before',await state());
  await page.screenshot({path:'docs/images/c0021-'+mode+'.png'});
  await captureFrames(page,6);
  await page.mouse.click(1100,420);await captureFrames(page,6);await page.waitForTimeout(1000);
  console.log('after',await state());
  await page.screenshot({path:'docs/images/c0021-'+mode+'-deselected.png'});
  await page.locator('.node-header').nth(1).click();
  await captureFrames(page,5);
  await page.waitForTimeout(500);
  await page.getByRole('button',{name:'Stop',exact:true}).click();
  await context.close();
  if(process.env.CAPTURE_VIDEO && mode==='after') execFileSync('swift',[
    '-module-cache-path',join(directory,'swift-cache'),'scripts/frames-to-gif.swift',frames,'docs/images/c0021-after.gif'
  ],{stdio:'inherit'});
} finally {await browser?.close();child.kill('SIGTERM');await exited;await f?.close();rmSync(directory,{recursive:true,force:true});}
