import { spawn } from 'node:child_process';
const children = [
  spawn(process.execPath,['--import','tsx','--watch','apps/server/src/app/main.ts'],{stdio:'inherit',env:{...process.env,CIRCUITS_DEV:'1'}}),
  spawn(process.execPath,['node_modules/vite/bin/vite.js','--config','apps/web/vite.config.ts'],{stdio:'inherit'})
];
let stopping = false;
function stop(code) { if (stopping) return; stopping = true; for (const child of children) child.kill('SIGTERM'); process.exitCode = code; }
for (const child of children) child.on('exit',code => stop(code ?? 0));
for (const sig of ['SIGINT','SIGTERM']) process.on(sig,() => stop(0));
