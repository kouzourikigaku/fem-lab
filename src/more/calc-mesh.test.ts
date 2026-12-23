import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepFillet } from '../physics/stepbar.ts';
import { GIRDER, shell } from './calc-girder.ts';
import { BENT, FINE, NXS, ROUND, ROUND_32, ROUND_64, TRUE_MID, bent, enough, girder } from './calc-mesh.ts';

const near = (a: number, b: number, r: number, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * r, `${m} ${a} と ${b}`);

test('どの要素も、細かくすると同じたわみに集まる。シェルで解いた答えとも合う', () => {
  near(girder(24, 'q8', 6).mid, TRUE_MID, 0.001);
  near(TRUE_MID, shell(0).mid, 0.01);
  near(girder(80, 'q4').mid, TRUE_MID, 0.003);
  near(girder(40, 'q6').mid, TRUE_MID, 0.003);
  for (const o of ['q4', 'q6', 'q8'] as const) for (const n of [2, 16]) near(girder(n, o).reaction, GIRDER.P / 2, 1e-6, '反力');
});
test('細かくするほど、たわみは下から近づく。同じ切り方なら 1次 < 改良 < 2次', () => {
  let old = 0;
  for (const n of NXS) {
    const [a, b, c] = (['q4', 'q6', 'q8'] as const).map((o) => girder(n, o).mid);
    assert.ok(old < a && a < b && b < c && c < TRUE_MID, `${n}: ${a} ${b} ${c}`);
    old = a;
  }
  assert.ok(enough('q8').nx < enough('q6').nx && enough('q6').nx < enough('q4').nx);
});
test('1切れを曲げる力: 2次は手計算と合い、1次は2倍を超え、切るほど近づく', () => {
  near(bent(1, 'q8').reaction, BENT, 0.02);
  near(bent(1, 'q6').reaction, BENT, 0.02);
  const r = [1, 2, 4, 8].map((n) => bent(n, 'q4').reaction / BENT);
  assert.ok(r[0] > 2, `${r}`);
  for (let i = 1; i < 4; i++) assert.ok(r[i] < r[i - 1] && r[i] > 0.99);
});
test('丸みのある隅の表は、解き直した値と合う', () => {
  ROUND.forEach(([m, v]) => near(stepFillet(20, m).peak, v, 0.001));
  near(stepFillet(20, 32).peak, ROUND_32, 0.001);
  near(stepFillet(20, 64).peak, ROUND_64, 0.001);
  assert.ok(FINE > 5000);
});
