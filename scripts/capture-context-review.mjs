import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtempSync,rmSync,mkdirSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from '@playwright/test';
import {fixture} from '../tests/fixtures/provider.ts';
const label=process.argv[2];
if(!['before','after'].includes(label)) throw Error('Use before or after');
const dir=mkdtempSync(join(tmpdir(),'context-review-'));
const port=4496,base='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['dist/server.mjs'],{env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:dir},stdio:'ignore'});
const exited=new Promise(r=>child.once('exit',r));
let browser,f,errorServer;
async function api(path,method='GET',body) {
  const res=await fetch(base+'/api'+path,{method,headers:method==='GET'?{}:{origin:base,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  if(!res.ok) throw Error(path+' '+await res.text());return res.json();
}
try {
  for(let i=0;i<100;i++){try{await api('/health');break;}catch{await new Promise(r=>setTimeout(r,50));}}
  f=await fixture('stream',['# Exercise\n\nExplain your reasoning.','# Result\n\nA local fixture response.'],50);
  const provider=await api('/providers','POST',{alias:'review-fixture',endpoint:f.endpoint,model:'fixture',stream:true});
  async function create(example,providerId=provider.id) {
    const graph=await api('/examples/'+example);
    let r=await api('/workflows','POST',{graph});
    r=await api('/workflows/'+r.id,'PUT',{revision:r.revision,graph,providerBindings:Object.fromEntries(graph.bindings.filter(b=>b.kind==='provider').map(b=>[b.alias,providerId]))});
    return r;
  }
  const hello=await create('hello-intelligence');
  const graph=hello.definition;
  graph.nodes.find(n=>n.id==='llm').config.sampling={temperature:0.7};
  graph.nodes.find(n=>n.id==='llm').config.options={maxOutputTokens:2048};
  const configured=await api('/workflows/'+hello.id,'PUT',{revision:hello.revision,graph,providerBindings:{'demo-model':provider.id}});
  const brain=await create('brain-gym'),multi=await create('multichat'),community=await create('flip-flop-detector');
  errorServer=createServer((req,res)=>{req.resume();res.writeHead(400,{'content-type':'application/json'});res.end(JSON.stringify({error:{message:'Fixture rejected request'}}));});
  await new Promise(r=>errorServer.listen(0,'127.0.0.1',r));
  const badProvider=await api('/providers','POST',{alias:'error-fixture',endpoint:'http://127.0.0.1:'+errorServer.address().port+'/v1',model:'fixture',stream:false});
  const bad=await create('hello-intelligence',badProvider.id);
  const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
  for(const [width,height] of [[1280,800],[1440,900],[1920,1080]]) {
    const context=await browser.newContext({viewport:{width,height}});
    const page=await context.newPage();page.setDefaultTimeout(12000);
    await page.addInitScript(()=>{
      const id=new URL(location.href).searchParams.get('review');
      if(id) localStorage.setItem('thinking-circuits.workspace.v1',JSON.stringify({tabs:[id],active:id,docks:{[id]:{open:true,width:360,mode:'operate'}}}));
    });
    async function open(id) {
      await page.goto(base+'/?review='+id);
      await page.locator('[role=tab][data-workflow-id="'+id+'"][aria-selected=true]').waitFor();
      await page.locator('.document-editor.visible .react-flow__node').first().waitFor();
      if(!await page.locator('.document-editor.visible .operator-dock').isVisible())
        await page.locator('.document-editor.visible').getByRole('button',{name:'Operator dock',exact:true}).click();
    }
    const shot=async name=>{mkdirSync('docs/images/c00531',{recursive:true});await page.screenshot({path:'docs/images/c00531/'+name+'-'+label+'-'+width+'.png'});};
    const editor=()=>page.locator('.document-editor.visible');
    const select=async name=>{await editor().locator('.node-header strong').getByText(name,{exact:true}).click();};
    await open(configured.id);
    await shot('empty');
    const overviewToggle=editor().getByRole('button',{name:'Toggle node inspector'});
    await overviewToggle.click();await shot('overview');await overviewToggle.click();
    await select('LLM Inference');
    const toggle=editor().getByRole('button',{name:'Toggle node inspector'});
    if(label==='before') await toggle.click();
    else if(!await editor().locator('.context-inspector').isVisible()) await toggle.click();
    const controls=await editor().locator('.operator-content').locator('input:visible,select:visible,textarea:visible').count();
    process.stdout.write(label+' '+width+' visible form controls in inspection panel: '+controls+'\n');
    await shot('llm');
    await editor().locator('.node-header').filter({hasText:'LLM Inference'}).dblclick();
    const focus=page.getByRole('dialog',{name:/Node Focus/});await focus.waitFor();
    await shot('focus');
    if(label==='after') await focus.locator('summary').filter({hasText:'Sampling'}).first().click();
    else await focus.getByText('Sampling parameters',{exact:true}).first().scrollIntoViewIfNeeded();
    await shot('advanced');
    await focus.getByRole('button',{name:'Close expanded view'}).click();
    await open(brain.id);
    await editor().getByRole('button',{name:'Run workflow'}).click();
    await editor().getByRole('region',{name:'Human interaction'}).waitFor();
    await shot('human');
    await editor().getByRole('button',{name:'Stop',exact:true}).first().click();
    await open(multi.id);
    await editor().getByRole('button',{name:'Run workflow'}).click();
    await editor().getByRole('region',{name:'Human interaction'}).waitFor();
    await shot('narrow');
    await editor().getByRole('button',{name:'Stop',exact:true}).first().click();
    await open(community.id);
    await select('Position Comparator');
    if(label==='before') await editor().getByRole('button',{name:'Toggle node inspector'}).click();
    else if(!await editor().locator('.context-inspector').isVisible()) await editor().getByRole('button',{name:'Toggle node inspector'}).click();
    await shot('community');
    await open(bad.id);
    await editor().getByRole('button',{name:'Run workflow'}).click();
    await editor().getByText(/PROVIDER_RESPONSE|Provider returned HTTP 400|Execution failed/).first().waitFor();
    await shot('failure');
    await editor().getByRole('button',{name:'Locate failure on canvas'}).click();
    await editor().getByRole('button',{name:'Toggle node inspector'}).click();
    await shot('failure-inspect');

    await context.close();
  }
} finally {
  await browser?.close();child.kill();await exited;await f?.close();if(errorServer) await new Promise(r=>errorServer.close(r));rmSync(dir,{recursive:true,force:true});
}
