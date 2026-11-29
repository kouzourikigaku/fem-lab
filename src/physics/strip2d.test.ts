import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveStrip } from './strip2d.ts';

const base = { H: 10, q: 100, E: 30000, nu: 0.3, ny: 20 };

test('全幅に一様な圧力: 1次元の圧縮の答えと合う', () => {
  // b = L のとき、横に動けない柱の圧縮: 沈下 = q H (1+ν)(1−2ν) / (E (1−ν))
  const r = solveStrip({ ...base, L: 5, b: 5, nx: 10, side: 'roller' });
  const exact = (100 * 10 * 1.3 * 0.4) / (30000 * 0.7);
  assert.ok(Math.abs(r.settleCenter - exact) / exact < 1e-6, `${r.settleCenter} ${exact}`);
});

test('側方の境界を遠ざけると、有限の厚さの層では沈下が落ち着く', () => {
  const s = [4, 8, 16, 32].map((L) => solveStrip({ ...base, L, b: 2, nx: 4 * L, side: 'roller' }).settleCenter);
  assert.ok(Math.abs(s[3] - s[2]) / s[3] < 0.01, s.join(' '));
  assert.ok(Math.abs(s[1] - s[0]) > Math.abs(s[3] - s[2]), s.join(' '));
});

test('境界が近いと、側面の拘束の仕方で答えが変わる', () => {
  const a = solveStrip({ ...base, L: 4, b: 2, nx: 16, side: 'roller' }).settleCenter;
  const c = solveStrip({ ...base, L: 4, b: 2, nx: 16, side: 'fixed' }).settleCenter;
  assert.ok(Math.abs(a - c) / a > 0.01, `${a} ${c}`);
});

test('基礎の下の応力: 浅い所は圧力に近く、深い所は広がって小さい', () => {
  const r = solveStrip({ ...base, L: 16, b: 2, nx: 64, side: 'roller' });
  const top = -r.sigmaYAt(0.1, 0.25);
  const deep = -r.sigmaYAt(0.1, 6);
  assert.ok(top > 0.8 * 100 && top < 1.1 * 100, `${top}`);
  assert.ok(deep < 0.6 * top, `${deep}`);
});
