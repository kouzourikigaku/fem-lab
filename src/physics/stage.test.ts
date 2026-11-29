import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fatigueLife, hSection, minerSum, propRemoval, stageShare } from './stage.ts';

const near = (a: number, b: number, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test('施工の順序: 補強を足した後の荷重が 0 なら、補強の力は 0', () => {
  const r = stageShare({ k1: 1, k2: 1, W: 100, P: 0 });
  assert.equal(r.F2, 0);
  assert.ok(near(r.F1, 100));
  assert.ok(near(r.u0, 100));
});

test('施工の順序: 力の合計は自重 + 荷重、最初から入れたモデルは補強の力を大きく見積もる', () => {
  const r = stageShare({ k1: 1, k2: 1, W: 100, P: 50 });
  assert.ok(near(r.F1 + r.F2, 150));
  assert.ok(near(r.F2, 25));
  assert.ok(near(r.F2all, 75));
  assert.ok(near(r.F1all + r.F2all, 150));
  assert.ok(r.F2all > r.F2);
});

test('施工の順序: 補強の硬さ 0 でも NaN にならない', () => {
  const r = stageShare({ k1: 2, k2: 0, W: 100, P: 50 });
  assert.equal(r.F2, 0);
  assert.equal(r.F2all, 0);
  assert.ok(near(r.F1, 150));
  assert.ok([r.u0, r.u, r.F1, r.F2, r.F1all, r.F2all].every(Number.isFinite));
});

test('施工の順序: 自重の一部(before)だけかけてから足すと、その分だけ補強の分担が変わる', () => {
  const all = stageShare({ k1: 1, k2: 1, W: 100, P: 50, before: 0 });
  const half = stageShare({ k1: 1, k2: 1, W: 100, P: 50, before: 0.5 });
  assert.ok(near(all.F2, all.F2all));
  assert.ok(near(half.F2, 0.5 * (100 * 0.5 + 50)));
});

test('支えを外す: 連続梁 + 外した支えの力を逆にかける = 単純梁', () => {
  const r = propRemoval({ w: 10, L: 4 });
  assert.ok(near(r.R, 1.25 * 10 * 4));
  assert.ok(near(r.Mmid_cont, (-10 * 16) / 8));
  assert.ok(near(r.Mmid_after, (10 * 64) / 8));
  assert.ok(near(r.Mmid_cont + (r.R * 8) / 4, r.Mmid_after));
});

test('断面の欠け: 元の板厚なら H-600×300×12×20 の断面係数、板厚が減ると下がる', () => {
  const a = hSection({ H: 600, B: 300, tw: 12, tf: 20 });
  const I = (300 * 600 ** 3 - 288 * 560 ** 3) / 12;
  assert.ok(near(a.I, I));
  assert.ok(near(a.Z, I / 300));
  const b = hSection({ H: 600, B: 300, tw: 12, tf: 16 });
  assert.ok(b.Z < a.Z && b.A < a.A);
});

test('疲労: 応力の幅が半分なら寿命は 8 倍(傾き 3)、マイナー則は回数の比の和', () => {
  const ref = { ds: 100, N: 2e6 };
  assert.ok(near(fatigueLife(50, ref), 1.6e7));
  assert.ok(near(fatigueLife(100, ref), 2e6));
  assert.ok(near(minerSum([{ ds: 100, n: 1e6 }, { ds: 50, n: 8e6 }], ref), 1));
});

test('画面の数字: 補強の力の見積もりは3倍、外から 4 mm 減ると断面係数は約 83%', () => {
  const r = stageShare({ k1: 1, k2: 1, W: 100, P: 50 });
  assert.ok(near(r.F2all / r.F2, 3));
  const z = hSection({ H: 592, B: 300, tw: 12, tf: 16 }).Z / hSection({ H: 600, B: 300, tw: 12, tf: 20 }).Z;
  assert.ok(Math.abs(z - 0.831) < 0.001, `${z}`);
});

test('施工の順序: before は 0〜1 に切る', () => {
  const hi = stageShare({ k1: 1, k2: 1, W: 100, P: 50, before: 1.5 });
  const lo = stageShare({ k1: 1, k2: 1, W: 100, P: 50, before: -0.5 });
  assert.ok(near(hi.F1 + hi.F2, 150) && near(hi.F2, 25));
  assert.ok(near(lo.F1 + lo.F2, 150) && near(lo.F2, 75));
});
