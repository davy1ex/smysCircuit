import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createServer} from 'node:net';

const baseline=process.argv.includes('--baseline');
const out=resolve(process.env.SMYS_AUDIT_OUTPUT ?? 'docs/images/c0061');
const port=await new Promise((resolve,reject)=>{
  const listener=createServer();listener.once('error',reject);
  listener.listen(0,'127.0.0.1',()=>{const {port}=listener.address();listener.close(()=>resolve(port));});
});
const dir=mkdtempSync(join(tmpdir(),'smys-library-measure-')),base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['dist/server.mjs'],{env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:dir},stdio:'ignore'});
let browser;
async function api(path,method='GET',body) {
  const r=await fetch(base+'/api'+path,{method,headers:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!r.ok) throw Error(path+' '+r.status);return r;
}
try {
  let ready=false;
  for(let i=0;i<100;i++) {if(child.exitCode!==null) break;try {if((await fetch(base+'/api/health')).ok) {ready=true;break;}} catch { /* Wait for the isolated server. */ } await new Promise(r=>setTimeout(r,50));}
  if(!ready) throw Error('Server did not start');
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH ?? chrome,headless:true});
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const nav=()=>page.getByRole('navigation',{name:'Workspace navigation'}).getByRole('button',{name:'Workflows'});
  const library=()=>page.getByRole('region',{name:'Workflow library'});
  const hello=JSON.parse(readFileSync('examples/workflows/01-hello-intelligence.json','utf8'));
  const brain=JSON.parse(readFileSync('examples/workflows/13-brain-gym-v3.json','utf8'));
  const helloVariant=(i)=>({...hello,description:{...hello.description,summary:['Explain a lunar eclipse.','Summarize a short article.'][i]}});
  for(let i=0;i<2;i++) await api('/workflows','POST',{graph:helloVariant(i)});
  await page.goto(base);await nav().waitFor();await nav().click();await library().waitFor();
  await page.getByLabel(baseline?'Find workflow':'Search workflows').fill('Hello');
  mkdirSync(out,{recursive:true});
  for(const [width,height] of [[1280,800],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.screenshot({path:join(out,(baseline?'before':'after')+'-search-'+width+'.png')});
  }
  await page.setViewportSize({width:1280,height:800});
  const existing=await (await api('/workflows')).json();
  for(const w of existing) await api('/workflows/'+w.id,'DELETE',{revision:w.revision});
  let n=0;
  for(const size of [0,6,30,100]) {
    while(n<size) {
      const graph=n<2?helloVariant(n):n===2?hello:n===3?brain:n===4?{...hello,nodes:[],edges:[],groups:[]}:hello;
      const name=n<3?'Hello Intelligence':n===3?'Brain Gym':n===5?'Long project name '.repeat(11).trim():'Audit project '+n;
      await api('/workflows','POST',{graph:{...graph,name}});n++;
    }
    const response=await api(baseline?'/workflows':'/workflow-library');
    const bytes=(await response.arrayBuffer()).byteLength,times=[];
    for(let i=0;i<5;i++) {
      let t=performance.now();await page.reload();await nav().waitFor();const load=performance.now()-t;
      t=performance.now();await nav().click();await library().waitFor();
      if(size) await library().locator('.workflow-row').nth(size-1).waitFor({state:'attached'});
      times.push([Math.round(load),Math.round(performance.now()-t)]);
      if(baseline) await page.getByRole('button',{name:'Close workflow library'}).click();
      else await page.getByRole('button',{name:'Return to editor'}).click();
    }
    console.log(JSON.stringify({mode:baseline?'before':'after',projects:size,bytes,reloadToRailAndClickToRowsMs:times}));
  }
} finally {
  if(browser) await browser.close();
  child.kill('SIGTERM');await new Promise(r=>child.exitCode!==null?r():child.once('exit',r));
  rmSync(dir,{recursive:true,force:true});
}
