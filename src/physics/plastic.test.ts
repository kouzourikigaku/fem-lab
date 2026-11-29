import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHAPE } from './hbeam.ts';
import { beamCurve, beamDefl, newton, parallel, parallelU, steel } from './plastic.ts';

test('並んだバネ: 真ん中が P = 2 で降伏、P = 3 で全部が降伏(耐力)', () => {
  assert.deepEqual(parallel(0.25), { fm: 0.5, fs: 0.25, P: 1 });
  assert.equal(parallel(0.5).P, 2);
  assert.equal(parallel(0.5).fm, 1);
  assert.equal(parallel(1).P, 3);
  assert.equal(parallel(5).P, 3);
  assert.equal(parallelU(2), 0.5);
  assert.equal(parallelU(2.5), 0.75);
  assert.equal(parallelU(3), Infinity);
  // 力の釣り合い: 合計 = 真ん中 + 両側
  for (const P of [0.7, 1.9, 2.4, 2.99]) {
    const r = parallel(parallelU(P));
    assert.ok(Math.abs(r.P - P) < 1e-12);
  }
});

test('鋼: 降伏の後は力が増えず、力を抜くと伸びが残る', () => {
  assert.equal(steel(0.5).s, 0.5);
  assert.equal(steel(3).s, 1);
  const u = steel(3, 1);
  assert.equal(u.s, 0);
  assert.equal(u.e, 2);
  assert.equal(u.residual, 2);
});

test('梁: 弾性の間は線形と同じ、降伏を超えると弾塑性の方がたわむ、耐力は My の約 1.12 倍', () => {
  assert.ok(Math.abs(beamDefl(0.8, true) - 0.8) < 0.01);
  assert.ok(beamDefl(1.1, true) > 1.1 * 1.03);
  assert.ok(SHAPE > 1.11 && SHAPE < 1.13);
});

test('ニュートン法: どのステップも曲線の上に戻り、降伏の後は繰り返しが増える', () => {
  const tab = beamCurve();
  const { path, iters } = newton(tab, [0.5, 1.0, 1.08, 1.1]);
  const last = path[path.length - 1];
  assert.ok(Math.abs(last[1] - 1.1) < 1e-3);
  assert.ok(iters[0] <= 1);
  assert.ok(iters[3] >= iters[0]);
});

test('並んだばねの力の分担: 降伏の前は硬さに比例、降伏したばねは力が増えず、残りをほかが受ける', async () => {
  const { shareParallel } = await import('./plastic.ts');
  const a = shareParallel([2, 1], [1, 1], 0.9);
  assert.ok(Math.abs(a.f[0] - 0.6) < 1e-9 && Math.abs(a.f[1] - 0.3) < 1e-9, `${a.f}`);
  const b = shareParallel([2, 1], [1, 1], 1.8);
  assert.ok(Math.abs(b.f[0] - 1) < 1e-9 && Math.abs(b.f[1] - 0.8) < 1e-9, `${b.f}`);
  assert.deepEqual(b.yielded, [true, false]);
  assert.equal(b.ult, 2);
  assert.equal(shareParallel([2, 1], [1, 1], 2.5).u, Infinity);
});
