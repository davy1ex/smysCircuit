import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

function files(dir:string):string[] {
  return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(join(dir,e.name)):/\.[cm]?[jt]sx?$/.test(e.name)?[join(dir,e.name)]:[]);
}
const root=resolve('.');
const layers=['shared','entities','features','widgets','pages','app'];
function violation(from:string,spec:string):boolean {
  if(spec.startsWith('@circuits/')) return (from.startsWith('apps/web/') && !['@circuits/contracts','@circuits/contracts/conversation-graph'].includes(spec)) || (from.startsWith('packages/contracts/') || (from.startsWith('packages/component-sdk/') && spec!=='@circuits/contracts'));
  if(!spec.startsWith('.')) return false;
  const target=relative(root,resolve(root,dirname(from),spec));
  if(from.startsWith('apps/web/')) {
    if(target.startsWith('apps/server/') || target.startsWith('packages/') ) return true;
    const a=from.split('/'), b=target.split('/');
    const i=layers.indexOf(a[3]!), j=layers.indexOf(b[3]!);
    if(i<0 || j<0) return false;
    if(j>i) return true;
    if(i===j && i>0 && i<5 && a[4]!==b[4]) return true;
    if(i!==j && j>0 && b.length>5 && b[5]!=='index.tsx' && b[5]!=='index.ts') return true;
  }
  if(from.startsWith('packages/') && !target.startsWith('packages/')) return true;
  if(from.includes('/shared/') && from.startsWith('apps/server/') && target.includes('/modules/')) return true;
  return false;
}
test('dependency boundaries reject deliberate violations',()=>{
  assert.equal(violation('apps/web/src/features/x/index.tsx','../../../../server/src/shared/store.ts'),true);
  assert.equal(violation('apps/web/src/entities/x/index.tsx','../../features/y/index.tsx'),true);
  assert.equal(violation('packages/component-sdk/src/index.ts','@circuits/components'),true);
  assert.equal(violation('apps/web/src/pages/workbench/index.tsx','../../features/circuit-node/index.tsx'),false);
});
test('source respects dependency boundaries and engine uses registry dispatch',()=>{
  for(const file of [...files('apps/web/src'),...files('apps/server/src'),...files('packages')]) {
    const source=readFileSync(file,'utf8');
    for(const match of source.matchAll(/(?:from\s*|import\s*)['"]([^'"]+)['"]/g)) {
      assert.equal(violation(file,match[1]!),false,file+' -> '+match[1]);
    }
  }
  const engine=readFileSync('apps/server/src/modules/execution/application/engine.ts','utf8');
  assert.doesNotMatch(engine,/node:sqlite|shared\/store|\.db\b/);
  assert.doesNotMatch(engine,/core\.(text|llm|markdown)|switch\s*\(/);
  assert.doesNotMatch(engine,/from ['"].*components/);
});
