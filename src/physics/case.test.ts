import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASE, caseResult } from './case.ts';

test('通しの事例: 断面の値(H-600×300×12×20)', () => {
  const r = caseResult({ fixed: true, dead: false });
  assert.ok(Math.abs(r.I - 1.1853e9) / 1.1853e9 < 1e-3);
  assert.ok(Math.abs(r.Z - 3.951e6) / 3.951e6 < 1e-3);
});

test('通しの事例: 報告書の条件(両端固定・機器だけ)は 85 N/mm² で許容値の内', () => {
  const r = caseResult({ fixed: true, dead: false });
  assert.ok(Math.abs(r.Mmax - 337.5) < 0.1); // PL/8
  assert.ok(Math.abs(r.sigma - 85.4) < 0.2);
  assert.ok(r.ok);
  assert.ok(Math.abs(r.react - CASE.P / 2) < 1e-9); // 反力の片側 = P/2
});

test('通しの事例: ピンに近い接合 + 既設の重さでは許容値を超える', () => {
  const r = caseResult({ fixed: false, dead: true });
  assert.ok(Math.abs(r.Mmax - (675 + 54)) < 0.1); // PL/4 + wL²/8
  assert.ok(Math.abs(r.sigma - 184.5) < 0.3);
  assert.ok(!r.ok);
});

test('通しの事例: 条件ごとの真ん中の曲げ(ピンだけ、固定 + 既設の重さ)', () => {
  assert.ok(Math.abs(caseResult({ fixed: false, dead: false }).Mmax - 675) < 0.1);
  // 両端固定・一様な荷重: 端の曲げ wL²/12 = 36、真ん中 wL²/24 = 18。集中荷重は端と真ん中とも PL/8。端が最大: 337.5 + 36
  assert.ok(Math.abs(caseResult({ fixed: true, dead: true }).Mmax - (337.5 + 36)) < 0.1);
});

test('通しの事例: たわみ(ピン + 既設の重さ)は 9 mm 前後でスパンの 1/600 より小さい', () => {
  const r = caseResult({ fixed: false, dead: true });
  assert.ok(r.defl > 8.9 && r.defl < 9.4);
  assert.ok(r.defl < CASE.L / 600);
});

import { caseGeneral } from './case.ts';
test('通しの事例: 回転の硬さ α の両端(0 と ∞)は、ピンと固定の答えに一致する', () => {
  for (const dead of [false, true]) {
    assert.ok(Math.abs(caseGeneral({ alpha: 0, dead }).Mmax - caseResult({ fixed: false, dead }).Mmax) < 1e-9);
    assert.ok(Math.abs(caseGeneral({ alpha: Infinity, dead }).Mmax - caseResult({ fixed: true, dead }).Mmax) < 1e-9);
  }
  // 途中の硬さでは、真ん中の曲げはピンと固定の間
  const m = caseGeneral({ alpha: 2, dead: false });
  assert.ok(m.Mmid < 675 && m.Mmid > 337.5);
  // α = 2 なら端の曲げは固定の半分
  assert.ok(Math.abs(m.Mend - 337.5 / 2) < 1e-9);
});

import { caseDefl } from './case.ts';
test('通しの事例: たわみの式は、ピン・固定の真ん中の値に一致する', () => {
  for (const dead of [false, true]) {
    assert.ok(Math.abs(caseDefl(0.5, { alpha: 0, dead }) - caseResult({ fixed: false, dead }).defl) < 1e-6);
    assert.ok(Math.abs(caseDefl(0.5, { alpha: Infinity, dead }) - caseResult({ fixed: true, dead }).defl) < 1e-6);
  }
  assert.ok(Math.abs(caseDefl(0, { alpha: 3, dead: true })) < 1e-9);
});
