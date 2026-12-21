import { build as bundle } from 'esbuild';
import { build as viteBuild } from 'vite';
import { rm } from 'node:fs/promises';
import { resolve } from 'node:path';
await rm('dist', { recursive:true, force:true });
await bundle({ entryPoints:['apps/server/src/app/main.ts'], outfile:'dist/server.mjs', bundle:true, platform:'node', format:'esm', target:'node24', packages:'external', sourcemap:true,
  plugins:[{name:'workspace-source',setup(build) {
    build.onResolve({filter:/^@circuits\//}, args=>{
      const [,pkg,entry]=args.path.split('/');
      if(entry && !(pkg==='contracts' && entry==='conversation-graph')) throw new Error('Unknown workspace entry '+args.path);
      return {path:resolve('packages',pkg,'src',entry ? entry+'.ts' : 'index.ts')};
    });
  }}] });
await viteBuild({ configFile:'apps/web/vite.config.ts' });
await import('./collect-licenses.mjs');
