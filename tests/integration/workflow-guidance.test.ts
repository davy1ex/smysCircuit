import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {workflowSchema} from '@circuits/contracts';
import {createApp} from '../../apps/server/src/app/server.ts';

test('portable guidance is optional and local readiness never calls a provider',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'circuits-guidance-'));
  const server=createApp({directory,devOrigin:'http://localhost:4317'});
  try {
    const headers={host:'localhost:4317',origin:'http://localhost:4317'};
    const catalog=await server.app.inject({headers,url:'/api/example-catalog'});
    assert.equal(catalog.statusCode,200);
    const entries=catalog.json() as {id:string;description?:unknown}[];
    for(const id of ['hello-intelligence','chat-reconstructed','multichat','intellectual-conference','brain-gym-v3','know-thyself','copium-detector','genesis-machine'])
      assert.ok(entries.find(e=>e.id===id)?.description);
    const records=(await server.app.inject({headers,url:'/api/workflows'})).json();
    const w=records[0];
    assert.ok(workflowSchema.safeParse(w.definition).success);
    const {description,...legacy}=w.definition;
    assert.ok(description && workflowSchema.safeParse(legacy).success);
    assert.equal(workflowSchema.safeParse({...legacy,description:{...description,version:2}}).success,false);
    const check=await server.app.inject({method:'POST',url:'/api/workflows/'+w.id+'/readiness',headers,payload:{revision:w.revision}});
    assert.equal(check.statusCode,200);
    assert.equal(check.json().ready,false);
    assert.equal(check.json().code,'PROVIDER');
    const stale=await server.app.inject({method:'POST',url:'/api/workflows/'+w.id+'/readiness',headers,payload:{revision:w.revision+1}});
    assert.equal(stale.statusCode,409);
    assert.equal((await server.app.inject({headers,url:'/api/workflows/'+w.id+'/runs'})).json().length,0);
  } finally {await server.app.close();rmSync(directory,{recursive:true,force:true});}
});
