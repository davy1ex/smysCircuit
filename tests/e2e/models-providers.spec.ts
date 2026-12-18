import {test,expect} from '@playwright/test';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdirSync} from 'node:fs';
import {openWorkflowGuide,useTemplate} from './helpers/library.ts';

test('connect models, recover, use default and override a node',async({page,request,baseURL})=>{
  test.setTimeout(60000);
  let status=401;
  const calls:string[]=[];
  const server=createServer((req,res)=>{
    if(req.url==='/v1/models') {
      res.writeHead(status,{'content-type':'application/json'});
      res.end(JSON.stringify({data:[{id:'local-one'},{id:'local-two'}]}));return;
    }
    if(req.url==='/manual/v1/models') {res.writeHead(404);res.end();return;}
    if(req.url==='/v1/chat/completions' || req.url==='/manual/v1/chat/completions') {
      let body='';req.on('data',c=>body+=c);req.on('end',()=>{
        const model=JSON.parse(body).model as string;calls.push(model);
        res.writeHead(200,{'content-type':'text/event-stream'});
        res.end('data: '+JSON.stringify({choices:[{delta:{content:'Fixture '+model},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');
      });return;
    }
    res.writeHead(404);res.end();
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+(server.address() as AddressInfo).port;
  try {
    await page.goto('/');
    await page.getByRole('button',{name:'Templates',exact:true}).click();
    await useTemplate(page,'Hello Intelligence');
    await openWorkflowGuide(page);
    const guide=page.locator('.document-editor.visible').getByRole('region',{name:'Workflow guide'});
    await guide.getByRole('button',{name:'Configure providers'}).click();
    const settings=page.getByRole('dialog',{name:'Provider settings'});
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Connection preset').selectOption('lm');
    const unavailable=createServer();
    await new Promise<void>(r=>unavailable.listen(0,'127.0.0.1',r));
    const closedPort=(unavailable.address() as AddressInfo).port;
    await new Promise<void>(r=>unavailable.close(()=>r()));
    await settings.getByLabel('Endpoint base URL').fill('http://127.0.0.1:'+closedPort+'/v1');
    await settings.getByRole('button',{name:'Discover models'}).click();
    await expect(settings.getByRole('status')).toContainText('server is running');
    await settings.getByLabel('Endpoint base URL').fill(base+'/v1');
    await settings.getByRole('button',{name:'Discover models'}).click();
    await expect(settings.getByRole('status')).toContainText('API key');
    await settings.getByText('Technical diagnostics').click();
    await expect(settings).toContainText('HTTP 401');
    status=200;
    await settings.getByRole('button',{name:'Discover models'}).click();
    await settings.getByLabel('Discovered models').selectOption('local-one');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByRole('status')).toHaveText('Provider saved.');
    await settings.getByRole('button',{name:'Set as default'}).click();
    await expect(settings.getByRole('button',{name:'Clear default'})).toBeVisible();
    if(process.env.CAPTURE_C0064) {
      mkdirSync('.data/c0064',{recursive:true});
      await settings.getByRole('button',{name:/LM Studio local-one/}).click();
      await page.locator('.settings-content').evaluate(el=>{el.scrollTop=0;});
      for(const [width,height] of [[1280,800],[1920,1080]]) {
        await page.setViewportSize({width:width!,height:height!});
        await page.screenshot({path:'.data/c0064/models-'+width+'.png'});
      }
      await page.setViewportSize({width:1280,height:800});
    }
    await settings.getByRole('button',{name:'Test connection'}).click();
    await settings.getByRole('button',{name:'Authorize test'}).click();
    await expect(settings.getByRole('status')).toHaveText('Connection verified with one request.');
    await settings.getByText('Connection test history',{exact:true}).click();
    await settings.getByText('Call metrics',{exact:true}).click();
    await expect(settings.getByText('Client throughput',{exact:true})).toBeVisible();
    await settings.getByRole('button',{name:/New profile/}).click();
    await settings.getByLabel('Connection preset').selectOption('custom');
    await settings.getByLabel('Alias',{exact:true}).fill('Manual server');
    await settings.getByLabel('Endpoint base URL').fill(base+'/manual/v1');
    await settings.getByRole('button',{name:'Discover models'}).click();
    await expect(settings.getByRole('status')).toContainText('Enter a model ID manually');
    await settings.getByLabel('Model ID').fill('manual-model');
    await settings.getByRole('button',{name:'Save profile'}).click();
    await expect(settings.getByRole('status')).toHaveText('Provider saved.');
    await settings.getByRole('button',{name:'Close settings'}).click();
    await expect(guide).toContainText('Ready to run');
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>calls.slice()).toEqual(['local-one','local-one']);
    await expect(guide).toContainText('Ready to run');
    await page.locator('.document-editor.visible .react-flow__node').getByLabel('LLM Inference provider').selectOption({label:'Manual server · manual-model'});
    await page.getByRole('button',{name:'Run',exact:true}).click();
    await expect.poll(()=>calls.slice()).toEqual(['local-one','local-one','manual-model']);
    await page.reload();
    await page.getByRole('button',{name:'Providers',exact:true}).click();
    await expect(page.getByRole('dialog',{name:'Provider settings'}).getByRole('button',{name:/LM Studio local-one · Default/})).toBeVisible();
  } finally {
    const profiles=await (await request.get('/api/providers')).json() as {id:string;alias:string;revision:number;isDefault:boolean}[];
    const preferred=profiles.find(p=>p.alias==='LM Studio' && p.isDefault);
    if(preferred) await request.delete('/api/providers/'+preferred.id+'/default',{headers:{origin:baseURL!},data:{revision:preferred.revision}});
    server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));
  }
});
