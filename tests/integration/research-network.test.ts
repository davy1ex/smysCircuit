import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import type {AddressInfo} from 'node:net';
import {BraveResearchGateway,pinnedIPv4Options} from '../../apps/server/src/modules/research/gateway.ts';
import type {Store} from '../../apps/server/src/shared/store.ts';

test('pinned IPv4 lookup works with Node automatic family selection defaults',async()=>{
  const server=createServer((_req,res)=>res.end('local fixture'));
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const port=(server.address() as AddressInfo).port;
    const body=await new Promise<string>((resolve,reject)=>{
      const req=request({hostname:'fixture.invalid',port,...pinnedIPv4Options('127.0.0.1')},res=>{
        let text='';res.setEncoding('utf8');res.on('data',chunk=>{text+=chunk;});res.on('end',()=>resolve(text));
      });
      req.on('error',reject);req.end();
    });
    assert.equal(body,'local fixture');
  } finally {await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});

test('public page reader rejects private destinations and unsafe URLs',async()=>{
  const gateway=new BraveResearchGateway({} as Store);
  for(const url of ['https://127.0.0.1/','https://localhost/','https://169.254.169.254/',
    'http://example.com/','https://user:password@example.com/']) {
    await assert.rejects(()=>gateway.read(url,AbortSignal.timeout(3000)));
  }
});
