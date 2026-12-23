import { test } from 'node:test';
import assert from 'node:assert/strict';
import { R, columnState, elasticW, gmniaCurve, gmniaP, lengthOf, peOf, perry, sectionM } from './buckle.ts';

test('断面: 断面二次半径は約 76 mm、λ̄ = 1 の長さは約 7 m', () => {
  assert.ok(R > 74 && R < 78, `${R}`);
  const L = lengthOf(1);
  assert.ok(L > 6800 && L < 7300, `${L}`);
});

test('断面の釣り合い: 曲げなしなら曲げ 0、曲率が大きいと押す力に応じた全塑性の曲げに近づく', () => {
  assert.ok(Math.abs(sectionM(0.5, 0).M) < 1e-3);
  const a = sectionM(0.3, 1e-4).M;
  const b = sectionM(0.6, 1e-4).M;
  assert.ok(a > b && b > 0);
});

test('弾性のゆがみ: 座屈の力の半分で、ずれは初期の 2 倍(増え分 = e0)', () => {
  assert.ok(Math.abs(elasticW(1, 0.001, 0.5) - 0.001) < 1e-12);
  assert.equal(elasticW(1, 0.001, 1), Infinity);
});

test('弾塑性 + ゆがみ: 耐力は Pe と Py より小さく、縁の初降伏(ペリー)より少し大きい。頂上の先は下がる', () => {
  const { pts, peak, wPeak } = gmniaCurve(1, 0.001);
  const pr = perry(1, 0.001);
  assert.ok(peak < Math.min(peOf(1), 1));
  assert.ok(peak > pr && peak < pr * 1.25, `${peak} ${pr}`);
  const last = pts[pts.length - 1][1];
  assert.ok(last < peak * 0.95, `${last}`);
  assert.ok(wPeak > 0);
  // ゆがみが大きいほど耐力は下がる
  assert.ok(gmniaCurve(1, 0.004).peak < peak);
  // 小さいずれでは弾性の答えに近い
  const w = elasticW(1, 0.001, 0.3);
  assert.ok(Math.abs(gmniaP(1, 0.001, w) - 0.3) < 0.01);
});

test('残留応力: 力の合計 0、入れると耐力が下がる', () => {
  // 押す力 0・曲げ 0 なら、残留応力があっても断面の曲げは 0(つり合っている)
  assert.ok(Math.abs(sectionM(0, 0, 0.3).M) < 1e-3);
  const a = gmniaCurve(1, 0.001, 60, 0.02).peak;
  const b = gmniaCurve(1, 0.001, 60, 0.02, 0.3).peak;
  assert.ok(b < a - 0.05, `${a} ${b}`);
});

test('速い解き方は、もとの解き方と同じ答え', () => {
  for (const lam of [0.6, 1, 1.5]) for (const e0 of [0.0003, 0.001, 0.004]) for (const w of [0.0005, 0.003, 0.01]) for (const rs of [0, 0.3]) assert.ok(Math.abs(columnState(lam, e0, w, rs).P - gmniaP(lam, e0, w, rs)) < 1e-4, `${lam} ${e0} ${w} ${rs}`);
});
