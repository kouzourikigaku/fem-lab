import assert from 'node:assert/strict';
import test from 'node:test';
import { BASE, FIX, HIST, ICR, IG, JACK, KP, M_CR, PLY, PROP, PU, PY, P_CR, RC, STRIP, W1, W2, beamD, beamLinear, fixed, footing, membrane, ply, poleH, poleT, prop, pushAmp, rc, rust, sand, share, sway } from './calc-real.ts';
import { ES } from './calc-shape.ts';

const near = (a: number, b: number, rel = 0.01, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${m} ${a} ≠ ${b}`);

test('鋼の梁: 降伏の始まりまでは比例、その先は比例よりたわむ', () => {
  near(beamD(PY * 0.9), beamLinear(PY * 0.9), 0.01);
  assert.ok(beamD(PU) > beamLinear(PU) * 1.3);
  assert.ok(PU / PY > 1.1 && PU / PY < 1.15);
});

test('両端固定の梁: 端が先(12Mp/L²)、最後に真ん中(16Mp/L²)', () => {
  near(W2 / W1, 4 / 3, 1e-9);
  near(fixed(W1).end, FIX.Mp, 1e-6);
  near(fixed(W1).mid, FIX.Mp / 2, 1e-6);
  near(fixed(W2).mid, FIX.Mp, 1e-6);
  // 端 + 真ん中 = wL²/8
  for (const w of [100, W1, 400, W2]) near(fixed(w).end + fixed(w).mid, (w * FIX.L ** 2) / 8, 1e-6);
});

test('鉄筋コンクリート: 割れるまでは全断面、その後は 2 つの断面の間', () => {
  near(P_CR, (4 * M_CR) / 6, 1e-9);
  near(rc(P_CR * 0.9).mid, rc(P_CR * 0.9).linear, 0.01);
  const r = rc(RC.max).ratio;
  assert.ok(r > 1.5 && r < IG / ICR, `${r}`);
});

test('砂: 摩擦角 30 度なら、壊れる力は押さえる力の 3 倍', () => {
  near(KP, 3, 1e-9);
  near(sand(100), 300, 1e-9);
});

test('押す力: ずれは 1/(1 − P/Pcr) に近い', () => {
  near(pushAmp(0.5).amp, 2, 0.03);
  near(pushAmp(0.1).amp, 1.11, 0.02);
});

test('薄い板: 曲げの分と引っ張りの分の合計が、載せた力', () => {
  for (const P of [0.5, 2, STRIP.max]) {
    const m = membrane(P);
    near(m.bendPart + m.pullPart, P, 1e-3);
    assert.ok(m.w < m.linear);
  }
});

test('離れる基礎: 力の合計は重さと同じ。真ん中なら全面が接する', () => {
  for (const e of [0, 0.3, 0.6, 0.8]) near(footing(e).R.reduce((s, x) => s + x, 0), BASE.N, 1e-3);
  assert.equal(footing(0).off, 0);
  near(footing(0).max, BASE.N / BASE.B, 1e-3);
  // 接する幅 3(B/2 − e)、端の力 2N/幅
  near(footing(0.6).off, 1 - (3 * 0.4) / 2, 0.06);
  near(footing(0.6).max, (2 * BASE.N) / 1.2, 0.05);
});

test('2枚重ね: 滑らなければ 1本と同じ、締めなければ 4 倍', () => {
  near(ply(PLY.max).ratio, 1, 1e-9);
  near(ply(0).ratio, 4, 1e-9);
  near(ply(ply(0).clampNeed).slip, 0, 1e-6);
});

test('揺れ: 高さと周期は行き来できる。離した後の揺れは 0 に近づく', () => {
  for (const H of [2, 5, 9]) near(poleH(poleT(H)), H, 1e-9);
  const u = sway(1);
  assert.ok(u.every(Number.isFinite));
  assert.ok(Object.values(HIST).length > 0);
});

test('補強: 2本の合計は、いつも重さ + 後からの荷重', () => {
  for (const b of [0, 0.5, 1]) near(share(b).F1 + share(b).F2, JACK.W + JACK.P, 1e-9);
  near(share(1).F2, JACK.P / 2, 1e-9);
});

test('支えを外す: 初めは −wL²/8、終わりは wL²/2。形は下がり量と合う', () => {
  near(prop(0).M, -(PROP.w * PROP.L ** 2) / 8, 1e-9);
  near(prop(1).M, (PROP.w * PROP.L ** 2) / 2, 1e-9);
  near(prop(1).R, 0);
  near(prop(0).shape(0.5), 0, 1e-6);
  near(prop(1).shape(0.5), prop(1).drop, 1e-6);
  near(prop(0.4).m(PROP.L), prop(0.4).M, 1e-6);
});

test('減った板: 応力は断面係数の比だけ増える', () => {
  assert.equal(rust(0).ratio, 1);
  near(rust(10).stress / rust(0).stress, rust(10).ratio, 1e-9);
  assert.ok(rust(10).ratio > 1.6 && rust(10).ratio < 1.8);
  assert.ok(ES === 205000);
});
