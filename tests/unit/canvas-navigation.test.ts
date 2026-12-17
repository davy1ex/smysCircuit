import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comfortablyVisible,navigationDuration} from '../../apps/web/src/shared/canvas-navigation/index.ts';

test('canvas visibility uses the available area after a dock resize',()=>{
  const node={x:500,y:100,width:250,height:210}, view={x:0,y:0,zoom:1};
  assert.equal(comfortablyVisible(node,view,900,700),true);
  assert.equal(comfortablyVisible(node,view,700,700),false);
  assert.equal(comfortablyVisible(node,{x:-200,y:0,zoom:1},700,700),true);
  assert.equal(comfortablyVisible(node,{x:0,y:0,zoom:.5},400,300),true);
});
test('navigation respects reduced motion',()=>{
  const original=globalThis.window;
  try {
    globalThis.window={matchMedia:()=>({matches:true})} as unknown as Window & typeof globalThis;
    assert.equal(navigationDuration(),0);
    globalThis.window={matchMedia:()=>({matches:false})} as unknown as Window & typeof globalThis;
    assert.equal(navigationDuration(),280);
  } finally {globalThis.window=original;}
});
