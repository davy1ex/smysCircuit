import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detailLevel} from '../../apps/web/src/shared/semantic-zoom/index.ts';

test('overview uses separate enter and exit thresholds',()=>{
  assert.equal(detailLevel(0.49,false),true);
  assert.equal(detailLevel(0.55,true),true);
  assert.equal(detailLevel(0.55,false),false);
  assert.equal(detailLevel(0.62,true),false);
});
