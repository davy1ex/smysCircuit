import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const directory=mkdtempSync(join(tmpdir(),'circuits-e2e-'));
const child=spawn(process.execPath,['dist/server.mjs'],{stdio:'inherit',env:{...process.env,PORT:'4399',CIRCUITS_DATA_DIR:directory}});
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>child.kill(sig));
child.on('exit',code=>{rmSync(directory,{recursive:true,force:true});process.exit(code ?? 0);});
