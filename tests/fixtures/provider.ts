import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

export type FixtureMode = 'stream' | 'json' | 'malformed' | 'truncated' | 'error' | 'slow' | 'length' | 'no-usage';
// Synthetic fixture tokenizer with an explicit, deterministic definition.
// These counts describe the fixture only and are not model token counts.
export function fixtureTokenCount(text:string) {
  return (text.match(/[\p{L}\p{M}]+|\p{N}+|[^\s\p{L}\p{M}\p{N}]/gu) ?? []).length;
}
export function fixtureUsage(body:Record<string,unknown>,output:string) {
  const messages=body.messages as {role:string;content:string}[];
  const prompt_tokens=3+messages.reduce((n,m)=>n+3+fixtureTokenCount(m.role)+fixtureTokenCount(m.content),0);
  const completion_tokens=fixtureTokenCount(output);
  return {prompt_tokens,completion_tokens,total_tokens:prompt_tokens+completion_tokens};
}
export async function fixture(initial: FixtureMode = 'stream', responses?:string[], delayMs=35, detailedUsage=false,
  countUsage?:(body:Record<string,unknown>,output:string)=>Record<string,number>,initialReasoning?:string) {
  let mode = initial;
  let reasoning=initialReasoning;
  const requests: { body: Record<string,unknown>; authorization?: string; path?: string }[] = [];
  let closed = 0;
  const server = createServer((req,res)=>{
    const chunks: Buffer[] = [];
    req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      const body=JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>;
      requests.push({body,authorization:req.headers.authorization,path:req.url});
      res.on('close',()=>{closed++;});
      if(mode==='error') {res.writeHead(500);res.end('secret provider error');return;}
      const content=responses?.[requests.length-1] ?? '# Result\n\nExact text.';
      if(mode==='json') {
        res.writeHead(200,{'content-type':'application/json'});
        res.end(JSON.stringify({...(detailedUsage?{model:'fixture-revision'}:{}),choices:[{message:{content},finish_reason:'stop'}],usage:countUsage?countUsage(body,content):{prompt_tokens:4,completion_tokens:3,total_tokens:7,...(detailedUsage?{prompt_tokens_details:{cached_tokens:2},completion_tokens_details:{reasoning_tokens:1}}:{})}})); return;
      }
      res.writeHead(200,{'content-type':'text/event-stream'});
      if(mode==='malformed') {res.end('data: {bad}\n\n');return;}
      const frame = (v:unknown)=>'data: '+JSON.stringify(v)+'\r\n\r\n';
      const split=responses ? Math.ceil(content.length/2) : 10;
      const first=frame({choices:[{delta:{content:content.slice(0,split)}}]});
      // Split a frame across writes to exercise incremental parsing.
      const writeFirst=()=>{res.write(first.slice(0,11));res.write(first.slice(11));};
      let firstTimer:ReturnType<typeof setTimeout>|undefined;
      if(reasoning) {
        res.write(frame({choices:[{delta:{reasoning_content:reasoning}}]}));
        firstTimer=setTimeout(writeFirst,600);
      } else writeFirst();
      const timer=setTimeout(()=>{
        res.write(frame({choices:[{delta:{content:content.slice(split)}}]}));
        res.write(frame({choices:[{delta:{},finish_reason:mode==='length'?'length':'stop'}],usage:mode==='no-usage'?undefined:countUsage?countUsage(body,content):detailedUsage?{prompt_tokens:4,completion_tokens:3,total_tokens:7,prompt_tokens_details:{cached_tokens:2},completion_tokens_details:{reasoning_tokens:1}}:{total_tokens:7},...(detailedUsage?{model:'fixture-revision'}:{})}));
        if(mode!=='truncated') res.write('data: [DONE]\r\n\r\n');
        res.end();
      }, (reasoning?600:0)+(mode==='slow' ? 10000 : delayMs));
      res.on('close',()=>{clearTimeout(timer);if(firstTimer) clearTimeout(firstTimer);});
    });
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  return { endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1', requests,
    get closed(){return closed;}, setMode(m:FixtureMode){mode=m;},setReasoning(value?:string){reasoning=value;},
    close:()=>new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve())) };
}
