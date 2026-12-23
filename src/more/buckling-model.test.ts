import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALPHA, ALPHA_Y, E0, FALL_TO, PE, SIDE0, bendAt, checkPeak, curve, designCurve, eigFem, loadAt, real, sideDefl, sideShape, stiff, strainAt } from './buckling-model.ts';
import { TEXT } from './buckling-text.ts';

const near = (a: number, b: number, e: number, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} ≠ ${b}`);

test('画面の数字: 倍率は 2.0、全部降伏するのも 2.0、7 mm の頂上は 1.2、14 mm は 1.0', () => {
  assert.equal(ALPHA.toFixed(1), '2.0');
  assert.equal(ALPHA_Y.toFixed(1), '2.0');
  assert.equal(curve(7).peak.toFixed(1), '1.2');
  assert.equal(curve(14).peak.toFixed(1), '1.0');
  near(PE, 2786, 1);
});

test('横の硬さ: 押すほど減り、座屈の荷重で 0。直線との差は 2% 以内', () => {
  near(stiff(0), 1, 1e-9);
  assert.equal(stiff(ALPHA), 0);
  let max = 0;
  for (let i = 0; i <= 100; i++) max = Math.max(max, Math.abs(stiff((ALPHA * i) / 100) - (1 - i / 100)));
  assert.ok(max < 0.02, `${max}`);
  near(SIDE0, 5.2, 0.1);
  assert.ok(sideDefl(ALPHA / 2) / SIDE0 > 1.9);
  for (const P of [0, 1, 1.8]) {
    near(sideShape(0.5, P), 1, 1e-6);
    near(sideShape(0, P), 0, 1e-9);
    assert.ok(sideShape(0.25, P) > 0.6 && sideShape(0.25, P) < 0.75);
  }
});

test('曲がった柱: はじめの曲がりが大きいほど頂上は低い。頂上の先は下がる', () => {
  let last = curve(0).peak;
  for (const e of [0.5, 3, 7, 14, 28]) {
    const c = curve(e);
    assert.ok(c.peak < last, `${e}`);
    assert.ok(c.pts[c.pts.length - 1][1] < c.peak * 0.97);
    last = c.peak;
  }
  near(bendAt(0), E0, 1e-6);
  near(loadAt(E0, bendAt(1)), 1, 0.01);
  near(real(9, 0).P, curve(E0).peak, 1e-9);
  near(real(9, 1).bend, FALL_TO, 1e-9);
});

test('色: 頂上では、真ん中のへこむ側の縁が降伏し、反対の縁は降伏していない', () => {
  const { peak, at } = curve(E0);
  const mid = strainAt(peak, at)(0.5);
  assert.ok(mid(150).yielded && !mid(-150).yielded);
  assert.ok(!strainAt(0.5, bendAt(0.5))(0.5)(150).yielded);
});

test('計算の確かめ: はり要素の固有値は、細かくするとオイラーの式に近づく', () => {
  near(eigFem(1), 12 / Math.PI ** 2, 1e-6);
  near(eigFem(2), 1.0075, 0.0005);
  near(eigFem(4), 1.0005, 0.0002);
  const c = checkPeak();
  assert.ok(c.peak > c.hand && c.peak < c.hand * 1.05, `${c.peak} ${c.hand}`);
});

test('計算の確かめ: 頂上は、設計の式より少し大きい', () => {
  const p = curve(E0).peak / ALPHA_Y;
  assert.ok(p > designCurve.jp && p < designCurve.jp * 1.1, `${p} ${designCurve.jp}`);
  assert.ok(p > designCurve.ec && p < designCurve.ec * 1.15, `${p} ${designCurve.ec}`);
});

test('文: 各 80 字まで、印は1〜2個', () => {
  for (const s of TEXT)
    for (const t of [s.ask, s.got]) {
      const n = t.replace(/[「」]/g, '').length;
      assert.ok(n <= 80, `${s.head}: ${n}字`);
      const k = (t.match(/「/g) ?? []).length;
      assert.ok(k >= 1 && k <= 2, `${s.head}: 印 ${k}`);
    }
});
