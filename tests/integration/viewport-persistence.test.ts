import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {AddressInfo} from 'node:net';
import type {WorkflowRecord} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('viewport saves preserve execution revisions and reject stale edits',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-viewport-'));
  const server=createApp({directory});
  try {
    await server.app.listen({host:'127.0.0.1',port:0});
    const base='http://127.0.0.1:'+(server.app.server.address() as AddressInfo).port;
    async function put(path:string,body:unknown) {
      return fetch(base+'/api'+path,{method:'PUT',headers:{origin:base,'content-type':'application/json'},body:JSON.stringify(body)});
    }
    const records=await (await fetch(base+'/api/workflows')).json() as WorkflowRecord[];
    const w=records[0]!;
    const viewport={x:-140,y:220,zoom:0.1};
    const saved=await put('/workflows/'+w.id+'/viewport',{revision:w.revision,viewport});
    assert.equal(saved.status,200);
    const result=await saved.json() as WorkflowRecord;
    assert.equal(result.revision,w.revision);assert.deepEqual(result.definition.viewport,viewport);
    assert.deepEqual(result.definition.nodes,w.definition.nodes);
    const edited=await put('/workflows/'+w.id,{revision:w.revision,graph:{...result.definition,name:'Changed'}});
    assert.equal(edited.status,200);
    assert.equal((await put('/workflows/'+w.id+'/viewport',{revision:w.revision,viewport})).status,409);
    assert.equal((await put('/workflows/'+w.id+'/viewport',{revision:w.revision+1,viewport:{...viewport,zoom:0}})).status,400);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
