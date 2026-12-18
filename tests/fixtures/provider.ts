import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FixtureMode = 'stream' | 'json' | 'malformed' | 'truncated' | 'error' | 'slow' | 'length' | 'no-usage';
export async function fixture(initial: FixtureMode = 'stream', responses?:string[], delayMs=35, detailedUsage=false) {
  let mode = initial;
  const requests: { body: Record<string,unknown>; authorization?: string; path?: string }[] = [];
  let closed = 0;
  const server = createServer((req,res)=>{
    const chunks: Buffer[] = [];
    req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      requests.push({body:JSON.parse(Buffer.concat(chunks).toString()),authorization:req.headers.authorization,path:req.url});
      res.on('close',()=>{closed++;});
      if(mode==='error') {res.writeHead(500);res.end('secret provider error');return;}
      const content=responses?.[requests.length-1] ?? '# Result\n\nExact text.';
      if(mode==='json') {
        res.writeHead(200,{'content-type':'application/json'});
        res.end(JSON.stringify({...(detailedUsage?{model:'fixture-revision'}:{}),choices:[{message:{content},finish_reason:'stop'}],usage:{prompt_tokens:4,completion_tokens:3,total_tokens:7,...(detailedUsage?{prompt_tokens_details:{cached_tokens:2},completion_tokens_details:{reasoning_tokens:1}}:{})}})); return;
      }
      res.writeHead(200,{'content-type':'text/event-stream'});
      if(mode==='malformed') {res.end('data: {bad}\n\n');return;}
      const frame = (v:unknown)=>'data: '+JSON.stringify(v)+'\r\n\r\n';
      const split=responses ? Math.ceil(content.length/2) : 10;
      const first=frame({choices:[{delta:{content:content.slice(0,split)}}]});
      // Split a frame across writes to exercise incremental parsing.
      res.write(first.slice(0,11)); res.write(first.slice(11));
      const timer=setTimeout(()=>{
        res.write(frame({choices:[{delta:{content:content.slice(split)}}]}));
        res.write(frame({choices:[{delta:{},finish_reason:mode==='length'?'length':'stop'}],usage:mode==='no-usage'?undefined:detailedUsage?{prompt_tokens:4,completion_tokens:3,total_tokens:7,prompt_tokens_details:{cached_tokens:2},completion_tokens_details:{reasoning_tokens:1}}:{total_tokens:7},...(detailedUsage?{model:'fixture-revision'}:{})}));
        if(mode!=='truncated') res.write('data: [DONE]\r\n\r\n');
        res.end();
      }, mode==='slow' ? 10000 : delayMs);
      res.on('close',()=>clearTimeout(timer));
    });
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  return { endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1', requests,
    get closed(){return closed;}, setMode(m:FixtureMode){mode=m;},
    close:()=>new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve())) };
}
