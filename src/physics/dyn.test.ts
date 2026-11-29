import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epHistory, jacobi, sdofMax, srssTop, tower, towerHistory } from './dyn.ts';

test('3階の塔: 固有値の比(0.198・1.555・3.247)と、1次の周期', () => {
  const { vals } = jacobi([
    [2, -1, 0],
    [-1, 2, -1],
    [0, -1, 1],
  ]);
  assert.ok(Math.abs(vals[0] - 0.19806) < 1e-4);
  assert.ok(Math.abs(vals[2] - 3.24698) < 1e-4);
  const tw = tower(0.5);
  assert.ok(Math.abs(tw.T[0] - 0.5) < 1e-9);
  assert.ok(tw.T[1] < tw.T[0] && tw.T[2] < tw.T[1]);
  // 刺激係数の和(上の階を 1 にそろえた形で Γφ_top の和)= 1(静的に上の階だけを見る)
  const s = tw.gamma.reduce((a, g, i) => a + g * tw.phi[i][2], 0);
  assert.ok(Math.abs(s - 1) < 1e-9);
});

test('付加質量で周期が長くなる', () => {
  assert.ok(tower(0.5, [0.5, 0.5, 0]).T[0] > 0.5 * 1.1);
});

test('応答スペクトル(SRSS)は、同じ揺れの時刻歴の最大に近い(±30%)が、同じではない', () => {
  const { srss } = srssTop(0.5);
  const th = towerHistory(0.5);
  const mx = Math.max(...th.u.map((r) => Math.abs(r[2])));
  assert.ok(Math.abs(srss - mx) / mx < 0.3, `${srss} ${mx}`);
  assert.ok(Math.abs(srss - mx) > 1e-9);
});

test('降伏する1質点: 力は降伏の力を超えず、揺れの後に変位が残る', () => {
  const r = epHistory(0.5, 0.05, 0.6);
  assert.ok(Math.max(...r.fs.map(Math.abs)) <= r.fy * 1.0001);
  // 入力の後、静止するまで解いている(力も速さもほぼ 0)
  assert.ok(r.us.length - 1 > r.nIn);
  assert.ok(Math.abs(r.fs[r.fs.length - 1]) < 1e-3 * r.fy);
  assert.ok(Math.abs(r.residual) > 0.05 * sdofMax(0.5, 0.05));
});

test('レイリー減衰: 合わせた2つの振動数で決めた値、その間は小さく、外は大きい', async () => {
  const { rayleigh } = await import('./dyn.ts');
  const r = rayleigh(2, 8, 0.05);
  assert.ok(Math.abs(r.h(2) - 0.05) < 1e-12 && Math.abs(r.h(8) - 0.05) < 1e-12);
  assert.ok(r.h(4) < 0.05 && r.h(16) > 0.05 && r.h(0.5) > 0.05);
});
