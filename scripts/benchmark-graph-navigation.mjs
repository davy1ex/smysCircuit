// Run against an isolated local SMYS Circuits instance. No inference is performed.
import {chromium} from 'playwright';
import {existsSync} from 'node:fs';
const base=process.argv[2] ?? 'http://127.0.0.1:4401';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Use an isolated loopback instance');
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{});
try {
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const graph=await (await context.request.get(base+'/api/examples/brain-gym-v3')).json();
  const response=await context.request.post(base+'/api/workflows',{headers:{origin:base},data:{graph}});
  if(!response.ok()) throw Error(await response.text());
  const w=await response.json();
  await context.addInitScript(id=>localStorage.setItem('thinking-circuits.workspace.v1',JSON.stringify({tabs:[id],active:id})),w.id);
  const page=await context.newPage();await page.goto(base);await page.locator('.circuit-card').first().waitFor();
  await page.waitForTimeout(1000);
  const measurements=[];
  for(let trial=0;trial<3;trial++) {
    await page.evaluate(()=>{
      window.graphFrameSamples=[];
      window.graphFrameRecording=true;
      let last;
      const sample=t=>{if(last!==undefined) window.graphFrameSamples.push(t-last);last=t;if(window.graphFrameRecording) requestAnimationFrame(sample);};
      requestAnimationFrame(sample);
    });
    for(let i=0;i<4;i++) {
      await page.mouse.move(700,500);await page.mouse.down();
      await page.mouse.move(i%2?700:850,i%2?500:550,{steps:12});await page.mouse.up();
      await page.mouse.wheel(0,i%2?180:-180);await page.waitForTimeout(180);
    }
    await page.waitForTimeout(500);
    const samples=await page.evaluate(()=>{window.graphFrameRecording=false;return window.graphFrameSamples;});
    const sorted=[...samples].sort((a,b)=>a-b);
    measurements.push({frames:samples.length,meanMs:+(samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(2),p95Ms:+sorted[Math.floor(sorted.length*.95)].toFixed(2),maxMs:+Math.max(...samples).toFixed(2)});
  }
  console.log(JSON.stringify({base,nodes:graph.nodes.length,edges:graph.edges.length,viewport:'1440x900',measurements},null,2));
} finally {await browser.close();}
