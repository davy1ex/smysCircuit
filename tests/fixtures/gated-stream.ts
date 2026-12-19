import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';

// Each stage is released by the test after the browser has observed the previous one.
export async function gatedStream(withReasoning=true,samples?:{reasoning:string;continuation?:string;begin:string;end:string}[]) {
  const calls:{body:Record<string,unknown>;advance:()=>void;closed:boolean;stage:number}[]=[];
  const server=createServer((req,res)=>{
    const chunks:Buffer[]=[];
    req.on('data',chunk=>chunks.push(Buffer.from(chunk)));
    req.on('end',()=>{
      const body=JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>;
      const number=calls.length+1;
      const sample=samples?.[number-1];
      const frame=(value:unknown)=>res.write('data: '+JSON.stringify(value)+'\n\n');
      const call={body,stage:0,closed:false,advance:()=>{
        if(res.destroyed) return;
        call.stage++;
        if(call.stage===1) frame({choices:[{delta:withReasoning?{reasoning_content:sample?(sample.continuation ?? ' Consider the next step.'):'Reasoning '+number+' continued'}:{content:' continues'}}]});
        if(call.stage===2) frame({choices:[{delta:{content:sample?.begin ?? (withReasoning?'Answer '+number+' begins':' more')}}]});
        if(call.stage===3) frame({choices:[{delta:{content:sample?.end ?? ' ends'}}]});
        if(call.stage===4) {
          frame({choices:[{delta:{},finish_reason:'stop'}]});
          res.end('data: [DONE]\n\n');
        }
      }};
      calls.push(call);
      res.on('close',()=>{call.closed=true;});
      res.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-cache'});
      frame({choices:[{delta:withReasoning?{reasoning_content:sample?.reasoning ?? 'Reasoning '+number}:{content:sample?.begin ?? 'Answer '+number+' begins'}}]});
    });
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  return {endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1',calls,
    async close(){server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));}};
}
