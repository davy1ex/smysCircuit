import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';

export type ToolReply=string|{name:string;args:unknown}|{raw:string;name:string}|{error:true};
export async function toolProvider(replies:ToolReply[]) {
  const requests:Record<string,unknown>[]=[];
  const server=createServer((req,res)=>{
    const chunks:Buffer[]=[];
    req.on('data',c=>chunks.push(Buffer.from(c)));
    req.on('end',()=>{
      const body=JSON.parse(Buffer.concat(chunks).toString()) as Record<string,unknown>;
      requests.push(body);
      const reply=replies.shift() ?? {error:true};
      if(typeof reply!=='string' && 'error' in reply) {res.writeHead(500).end();return;}
      const args=typeof reply==='string'?'': 'raw' in reply?reply.raw:JSON.stringify(reply.args);
      if(body.stream) {
        res.writeHead(200,{'content-type':'text/event-stream'});
        const frame=(v:unknown)=>'data: '+JSON.stringify(v)+'\n\n';
        if(typeof reply==='string') res.write(frame({choices:[{delta:{content:reply}}]}));
        else res.write(frame({choices:[{delta:{tool_calls:[{index:0,id:'call-1',type:'function',function:{name:reply.name,arguments:args}}]}}]}));
        res.end(frame({choices:[{delta:{},finish_reason:typeof reply==='string'?'stop':'tool_calls'}]})+'data: [DONE]\n\n');
      } else {
        res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify({choices:[{message:
          typeof reply==='string'?{content:reply}:{content:null,tool_calls:[{id:'call-1',type:'function',function:{name:reply.name,arguments:args}}]},
          finish_reason:typeof reply==='string'?'stop':'tool_calls'}]}));
      }
    });
  });
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  return {endpoint:'http://127.0.0.1:'+(server.address() as AddressInfo).port+'/v1',requests,
    async close(){server.closeAllConnections();await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));}};
}
