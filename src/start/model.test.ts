import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caseGeneral, caseResult } from '../physics/case.ts';
import { holeKtGross } from '../physics/plate2d.ts';
import { ALLOW, LOAD, P_ULT, P_YIELD, PLATE_M, R_NG, balance, deflAt, firstNode, maxStress, meshCount, moments, plasticShape, plateStep, pushBack, stepAt, stressAt } from './model.ts';

const near = (a: number, b: number, e: number) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('固定とピンの応力・たわみが、事例の梁の式と合う', () => {
  for (const [r, fixed] of [[0, true], [1, false]] as const) {
    const c = caseResult({ fixed, dead: false });
    near(maxStress(r), c.sigma, 1e-6);
    near(balance(r), c.defl, 1e-6);
  }
  near(maxStress(0), 85.4, 0.1);
  near(maxStress(1), 170.9, 0.1);
});

test('途中の回りやすさは、回転ばねの式と合う(α = 2(1 − r)/r)', () => {
  for (const r of [0.2, 0.5, 0.9]) near(maxStress(r), caseGeneral({ alpha: (2 * (1 - r)) / r, dead: false }).sigma, 1e-6);
});

test('許す値を超えるのは、回りやすさが約 0.83 から', () => {
  near(maxStress(R_NG), ALLOW, 1e-6);
  assert.ok(R_NG > 0.8 && R_NG < 0.85);
});

test('固定の桁: 端と真ん中の応力は同じ大きさで逆向き、4分の1 では 0', () => {
  near(stressAt(0, 0), -stressAt(0.5, 0), 1e-9);
  near(stressAt(0.25, 0), 0, 1e-9);
});

test('傾きは、たわみの差と合う。固定の端は傾かない', () => {
  for (const r of [0, 0.4, 1])
    for (const u of [0.1, 0.3, 0.7]) near(deflAt(u, r).dv, (deflAt(u + 1e-5, r).v - deflAt(u - 1e-5, r).v) / 2e-5, 1e-3);
  near(deflAt(0, 0).dv, 0, 1e-9);
});

test('押し返す力は、つり合う所で荷重と同じ', () => {
  near(pushBack(balance(0)), LOAD, 1e-9);
  near(balance(0), 2.08, 0.01);
});

test('曲げの合計(端 + 真ん中)は、いつも PL/4', () => {
  for (const r of [0, 0.3, 1]) near(moments(r).end + moments(r).mid, (LOAD * 6) / 4, 1e-9);
});

test('要素と節点の数', () => {
  assert.deepEqual(meshCount(1), { elems: 8, nodes: 18 });
  assert.deepEqual(meshCount(24), { elems: 192, nodes: 225 });
});

test('降伏の前は線形と同じ、持てなくなる荷重は約 690 kN', () => {
  near(plasticShape(450).v[60], balance(1), 0.01);
  near(P_YIELD, 619, 1);
  near(P_ULT, 692.6, 1);
  assert.equal(plasticShape(650).failed, false);
  assert.equal(plasticShape(700).failed, true);
  // 降伏が広がるとたわみが増え始め、持てなくなる手前で急になる
  assert.ok(plasticShape(660).v[60] > deflAt(0.5, 1, 660).v * 1.005);
  assert.ok(plasticShape(690).v[60] > deflAt(0.5, 1, 690).v * 1.1);
});

test('穴の縁の値は、細かくすると上がって落ち着く(近似式の 3% 以内)', () => {
  const v = PLATE_M.map((_, i) => plateStep(i).peak);
  for (let i = 1; i < v.length; i++) assert.ok(v[i] > v[i - 1]);
  near(v[0], 1.52, 0.01);
  assert.ok((v[v.length - 1] - v[v.length - 2]) / v[v.length - 1] < 0.01);
  assert.ok(Math.abs(v[v.length - 1] / holeKtGross(0.2) - 1) < 0.03);
});

test('要素の角を穴へ寄せると、その角がある細かさの段になる', () => {
  for (let i = 0; i < PLATE_M.length; i++) {
    assert.equal(stepAt(firstNode(i)), i);
    if (i) assert.ok(firstNode(i) < firstNode(i - 1));
  }
  assert.equal(stepAt(1), 0);
  assert.equal(stepAt(0.2), PLATE_M.length - 1);
});
