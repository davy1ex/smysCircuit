import {randomBytes} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,existsSync,chmodSync} from 'node:fs';
import {resolve} from 'node:path';

const directory=resolve('.data/searxng');
mkdirSync(directory,{recursive:true,mode:0o700});
chmodSync(directory,0o700);
const target=resolve(directory,'settings.yml');
if(!existsSync(target)) {
  const template=readFileSync(resolve('local/searxng/settings.template.yml'),'utf8');
  // The host directory is private. The container needs to read the bind-mounted file.
  writeFileSync(target,template.replace('__GENERATED_SECRET__',randomBytes(32).toString('hex')),{flag:'wx',mode:0o644});
  console.log('Created private SearXNG configuration in .data/searxng.');
} else console.log('Existing SearXNG configuration retained.');
