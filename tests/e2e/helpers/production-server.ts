import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

export async function productionServer(researchFixture=false) {
  const directory=mkdtempSync(join(tmpdir(),'cw1-browser-'));
  const socket=createServer();
  await new Promise<void>(r=>socket.listen(0,'127.0.0.1',r));
  const address=socket.address();
  if(!address || typeof address==='string') throw new Error('No local port');
  const port=address.port;
  await new Promise<void>(r=>socket.close(()=>r()));
  const origin='http://127.0.0.1:'+port;
  let child:ReturnType<typeof spawn>|undefined;
  async function stop() {
    if(!child || child.exitCode!==null) return;
    const exited=once(child,'exit');child.kill('SIGTERM');await exited;child=undefined;
  }
  async function start() {
    child=spawn(process.execPath,researchFixture?['--import','tsx','tests/fixtures/research-server.ts']:['dist/server.mjs'],{env:{...process.env,PORT:String(port),CIRCUITS_DATA_DIR:directory},stdio:['ignore','pipe','pipe']});
    for(let i=0;i<200;i++) {
      try {if((await fetch(origin+'/api/health')).ok) return;} catch {/* Waiting for server. */}
      if(child.exitCode!==null) throw new Error('Production server exited');
      await new Promise(r=>setTimeout(r,50));
    }
    throw new Error('Production server did not start');
  }
  await start();
  return {origin,start,stop,async close(){await stop();rmSync(directory,{recursive:true,force:true});}};
}
