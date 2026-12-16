import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { fixture } from '../tests/fixtures/provider.ts';

const label=process.argv[2];
if(!['before','after'].includes(label)) throw new Error('Use before or after');
const listener=createServer();
await new Promise(resolve=>listener.listen(0,'127.0.0.1',resolve));
const port=listener.address().port;
await new Promise(resolve=>listener.close(resolve));
const directory=mkdtempSync(join(tmpdir(),'circuits-review-'));
const env={...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory};
for(const key of ['CIRCUITS_PROVIDER_ENDPOINT','CIRCUITS_PROVIDER_MODEL','CIRCUITS_PROVIDER_KEY','CIRCUITS_DEV']) delete env[key];
const child=spawn(process.execPath,['dist/server.mjs'],{env,stdio:['ignore','pipe','inherit']});
const exited=new Promise(resolve=>child.once('exit',resolve));
let browser, f;
const base='http://127.0.0.1:'+port;
async function api(path,method='GET',body) {
  const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!res.ok) throw new Error(await res.text());
  return res.json();
}
try {
  for(let i=0;i<100;i++) {
    try {await api('/health');break;} catch {if(i===99) throw new Error('Server did not start');await new Promise(r=>setTimeout(r,50));}
  }
  f=await fixture('stream');
  const provider=await api('/providers','POST',{alias:'review-fixture',endpoint:f.endpoint,model:'fixture-model',stream:true});
  let [workflow]=await api('/workflows');
  const graph=workflow.definition;
  graph.nodes.find(n=>n.id==='input').position={x:0,y:0};
  graph.nodes.find(n=>n.id==='llm').position={x:365,y:0};
  graph.nodes.find(n=>n.id==='viewer').position={x:740,y:0};
  graph.viewport={x:90,y:160,zoom:1};
  workflow=await api('/workflows/'+workflow.id,'PUT',{revision:workflow.revision,graph,providerBindings:{'demo-model':provider.id}});
  const plan=await api('/workflows/'+workflow.id+'/plan','POST',{});
  let run=await api('/workflows/'+workflow.id+'/runs','POST',{approved:true,planHash:plan.hash,maxCalls:plan.calls,sensitivity:'local'});
  for(let i=0;['queued','running'].includes(run.status) && i<100;i++) {
    await new Promise(r=>setTimeout(r,30));run=await api('/runs/'+run.id);
  }
  if(run.status!=='succeeded' || f.requests.length!==1) throw new Error('Fixture run failed');
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
  const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
  await page.goto(base);
  await page.locator('.viewer-scroll').waitFor();
  await page.getByLabel('Canvas zoom').getByText('100%').waitFor();
  await page.locator('.react-flow__node').filter({has:page.locator('.node-header strong',{hasText:'LLM Inference'})}).locator('.node-header').click();
  await page.screenshot({path:'docs/images/nodes-'+label+'.png'});
  console.log('Captured '+label+' at 1280×800 and 100% zoom with one local fixture call.');
} finally {
  await browser?.close();
  child.kill('SIGTERM');await exited;
  await f?.close();rmSync(directory,{recursive:true,force:true});
}
