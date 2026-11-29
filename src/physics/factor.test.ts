import { test } from 'node:test';
import assert from 'node:assert/strict';
import { factorInputs, factorOutput, governing } from './factor.ts';

test('壊れ方が1つなら、強さを一律に割るのと耐力を割るのは同じ', () => {
  assert.equal(governing(factorInputs({ bend: 120 }, { bend: 1.5 })).value, factorOutput({ bend: 120 }, 1.5).value);
});

test('壊れ方が2つで、片方の強さだけを割ると、支配する壊れ方が入れ替わる', () => {
  const lim = { bend: 120, shear: 100 };
  assert.deepEqual(governing(lim), { mode: 'shear', value: 100 });
  assert.deepEqual(governing(factorInputs(lim, { bend: 1.5 })), { mode: 'bend', value: 80 });
  assert.ok(Math.abs(factorOutput(lim, 1.5).value - 66.67) < 0.01);
  assert.equal(factorOutput(lim, 1.5).mode, 'shear');
});
