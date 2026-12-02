import { test } from 'node:test';
import assert from 'node:assert/strict';
import { I, SHAPE, counts, curvatureOf, deflection, fibers, momentOf } from './hbeam.ts';

test('断面の性質: I = 118,500 cm⁴ ほど、形状係数は 1.1 ほど(強軸の H形)', () => {
  assert.ok(Math.abs(I / 1e4 - 118520) < 50, `${I / 1e4}`);
  assert.ok(SHAPE > 1.1 && SHAPE < 1.14, `${SHAPE}`);
});

test('ファイバー: 降伏までは M = EIκ(比で 1:1)、曲率を大きくすると全塑性モーメントに近づく', () => {
  assert.ok(Math.abs(momentOf(0.5) - 0.5) < 0.01);
  assert.ok(Math.abs(momentOf(1) - 1) < 0.01);
  assert.ok(Math.abs(momentOf(200) - SHAPE) < 0.01);
  // 粗い繊維でもおおよそ同じ
  assert.ok(Math.abs(momentOf(1, fibers()) - 1) < 0.03);
});

test('曲率と曲げモーメントの逆算が合う', () => {
  for (const m of [0.3, 1, 1.05, 1.1]) assert.ok(Math.abs(momentOf(curvatureOf(m)) - m) < 1e-4);
});

test('たわみ: 弾性で真ん中が 1、荷重に比例。降伏を超えるとファイバーの方が大きい', () => {
  const a = deflection(1, false);
  assert.ok(Math.abs(a[60] - 1) < 0.01, `${a[60]}`);
  assert.ok(Math.abs(a[0]) < 1e-9 && Math.abs(a[120]) < 1e-9);
  assert.ok(Math.abs(deflection(0.5, false)[60] - 0.5) < 0.01);
  assert.ok(Math.abs(deflection(0.8, true)[60] - 0.8) < 0.01);
  assert.ok(deflection(1.08, true)[60] > 1.08 * 1.01);
  assert.ok(deflection(1.115, true)[60] > 1.115 * 1.12);
});

test('未知数の数: ビーム 78、シェル(50 mm)は 1 万台、ソリッドは 10 万台', () => {
  assert.equal(counts('beam').dof, 78);
  const sh = counts('shell', 50).dof;
  const so = counts('solid', 25, 2).dof;
  assert.ok(sh > 10000 && sh < 30000, `${sh}`);
  assert.ok(so > 80000 && so < 200000, `${so}`);
});

test('絶対値の併記: σy = 235 で My ≒ 929 kN·m、真ん中の荷重で ≒ 619 kN', async () => {
  const { MY_KNM, P_MY_KN } = await import('./hbeam.ts');
  assert.ok(Math.abs(MY_KNM - 928.6) < 2, `${MY_KNM}`);
  assert.ok(Math.abs(P_MY_KN - 619) < 2, `${P_MY_KN}`);
});
