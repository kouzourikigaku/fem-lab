import assert from 'node:assert/strict';
import test from 'node:test';
import { stepCorner, stepFillet } from '../physics/stepbar.ts';
import { ARC, ARC_JUMP, ARC_TOP, CORNER, FACE, FILLET, HAND, PLANE, POWER, WOOD, arc, cant, corner, face, fillet, holeRaw, hourglass, iterate, react, section, turn, wood } from './calc-fem.ts';
import { PU } from './calc-real.ts';

const near = (a: number, b: number, rel = 0.01, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${m} ${a} ≠ ${b}`);

test('直角の隅: 表の値は、解き直した値と同じ。増え方は理論の割合に近づく', () => {
  for (const [h, v] of CORNER) near(stepCorner(h).corner, v, 0.005, `h=${h}`);
  const last = CORNER[3][1] / CORNER[2][1];
  near(last, 2 ** POWER, 0.03);
  near(corner(3.125), CORNER[3][1] * 2 ** POWER, 0.02);
});

test('丸い隅: 表の値は、解き直した値と 1% 以内。丸みが大きいほど小さい', () => {
  for (const [r, v] of FILLET) near(stepFillet(r, 20).peak, v, 0.01, `r=${r}`);
  FILLET.forEach(([, v], i) => i && assert.ok(v < FILLET[i - 1][1]));
  near(fillet(20), 2.493, 1e-6);
});

test('要素の癖: 硬く出て、細かくすると正しい値へ近づく', () => {
  const r = [1, 2, 5, 10, 20, 40].map((n) => cant(n).ratio);
  r.forEach((v, i) => assert.ok(v < 1 && (!i || v > r[i - 1]), `${v}`));
  assert.ok(cant(40, 4).ratio > 0.95);
  assert.equal(hourglass(0.05).one, 0);
  near(hourglass(0.05).four, 50.7, 0.01);
});

test('繰り返し: 耐力の手前ではつり合い、超えるとつり合わない', () => {
  for (const P of [450, 600, 690]) {
    const r = iterate(P);
    assert.ok(r.ok, `${P}`);
    assert.ok(Math.abs(r.left[r.left.length - 1]) < 1);
  }
  assert.ok(!iterate(PU + 10).ok);
});

test('浅いアーチ: 水平で 0、頂上の先で下り、反対側で同じ力に戻る', () => {
  near(arc(0), 0);
  assert.ok(Math.abs(arc(ARC.h)) < 1e-6);
  assert.ok(arc(0.3) < ARC_TOP[1] && arc(0.7) < 0);
  near(arc(ARC_JUMP / 1000), ARC_TOP[1], 0.005);
  // 頂上は、傾き 0
  const t = ARC_TOP[0] / 1000;
  assert.ok(Math.abs(arc(t + 0.01) - arc(t - 0.01)) < 0.6);
});

test('平均する前: 節点の値は、集まる要素の値の平均。細かくすると穴の縁は 3.2 に近づく', () => {
  const h = holeRaw(3);
  const s = Array.from(h.avg, () => [0, 0]);
  h.mesh.quads.forEach((v, i) => { s[v][0] += h.raw[i]; s[v][1]++; });
  s.forEach(([t, n], v) => near(h.avg[v], t / n, 1e-9));
  const p = [3, 4, 8].map((m) => holeRaw(m).peak);
  assert.ok(p[0] < p[1] && p[1] < p[2]);
  near(p[2], 3.2, 0.03);
});

test('面と向き: 主応力はずらす力 0、2つの向きの合計は一定', () => {
  assert.equal(face(1), -40);
  assert.equal(face(-1), FACE.mean + FACE.bend);
  const r = turn(22.5);
  assert.ok(Math.abs(r.t) < 1e-9);
  near(r.x, 60 + 40 * Math.SQRT2, 1e-9);
  for (const a of [0, 10, 33, 45]) near(turn(a).x + turn(a).y, PLANE.sx + PLANE.sy, 1e-9);
});

test('手計算: 反力の合計、切った面、断面の高さ', () => {
  for (const a of [0.4, 2, 5.6]) near(react(a).A + react(a).B, HAND.P, 1e-9);
  near(section(3).M, 675, 1e-9);
  near(section(5).M, react(3).A * 5 - HAND.P * 2, 1e-9);
  const [p, q] = [wood(WOOD.h0), wood(2 * WOOD.h0)];
  near(p.stress, 10, 1e-9);
  near(p.defl, 20, 1e-9);
  near(p.stress / q.stress, 4, 1e-9);
  near(p.defl / q.defl, 8, 1e-9);
});
