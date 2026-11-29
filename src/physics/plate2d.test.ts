import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flowLines, holeKtGross, meshPlate, relaxPlate, solvePlate } from './plate2d.ts';

test('細かくすると穴の縁の倍率が収束し、近似式(Roark)と 2% 以内で合う', () => {
  for (const d of [0.2, 0.3, 0.4]) {
    const a = solvePlate(meshPlate(16, d)).peak;
    const b = solvePlate(meshPlate(24, d)).peak;
    assert.ok(Math.abs(a - b) / b < 0.01, `収束 d/W=${d}: ${a} ${b}`);
    assert.ok(Math.abs(b - holeKtGross(d)) / holeKtGross(d) < 0.02, `近似式 d/W=${d}: ${b} ${holeKtGross(d)}`);
  }
});

test('粗い分割では穴の縁の値を小さく見積もる', () => {
  const p = [2, 4, 8].map((m) => solvePlate(meshPlate(m, 0.2)).peak);
  assert.ok(p[0] < p[1] && p[1] < p[2]);
});

test('力の釣り合い: 穴を通る断面の σx を足し合わせると、引いた力(幅 H × 1)に戻る', () => {
  const me = meshPlate(16, 0.2);
  const r = solvePlate(me);
  const ids = me.fixX.slice().sort((i, j) => me.y[i] - me.y[j]);
  let f = 0;
  for (let k = 0; k + 1 < ids.length; k++) f += ((r.sx[ids[k]] + r.sx[ids[k + 1]]) / 2) * (me.y[ids[k + 1]] - me.y[ids[k]]);
  assert.ok(Math.abs(f - me.H) < 0.01 * me.H, `断面の力 ${f}`);
});

test('引く向きの穴の縁は、逆に押される(無限に広い板の理論では −1 倍。幅が限られるので少し大きい)', () => {
  const me = meshPlate(16, 0.2);
  const rx = solvePlate(me, 'x');
  const ry = solvePlate(me, 'y');
  assert.ok(rx.sy[me.sideNode] < -0.9 && rx.sy[me.sideNode] > -1.3);
  assert.ok(ry.sx[me.peakNode] < -0.9 && ry.sx[me.peakNode] > -1.3);
  assert.ok(ry.sy[me.sideNode] > 3);
});

test('力の通り道: 穴をよけて通り、穴の縁で混み合う', () => {
  const me = meshPlate(8, 0.2);
  const ls = flowLines(me, solvePlate(me, 'x'), 10);
  const ends = ls.map((l) => l.y[l.y.length - 1]);
  // どの線も左(x = 0)まで届き、穴(半径 a)の外を通る
  for (const l of ls) assert.ok(l.x[l.x.length - 1] <= 1e-9);
  for (const y of ends) assert.ok(y >= me.a - 1e-9);
  // 遠くの間隔は 0.1。穴の真上(x = 0)のいちばん下の2本の間隔は、それより狭い
  assert.ok(ends[1] - ends[0] < 0.1 * 0.9, `間隔 ${ends[1] - ends[0]}`);
});

test('1つずつ釣り合わせる解き方(反復法)は、一度に解いた答えに行き着く', () => {
  const me = meshPlate(8, 0.2);
  const d = solvePlate(me);
  const r = relaxPlate(me, { omega: 1.6, maxSweeps: 340, tol: 0 });
  const last = r.frames[r.frames.length - 1].u;
  let um = 0;
  let diff = 0;
  for (let i = 0; i < me.nNodes; i++) um = Math.max(um, Math.hypot(d.ux[i], d.uy[i]));
  for (let i = 0; i < me.nNodes; i++) diff = Math.max(diff, Math.hypot(last[2 * i] - d.ux[i], last[2 * i + 1] - d.uy[i]) / um);
  assert.ok(diff < 0.02, `差 ${diff}`);
  // 1巡目のはじめは、荷重の端の近くしか動いていない
  const first = r.frames.find((f) => f.sweep === 1 && f.node >= 0)!.u;
  let near = 0;
  for (let i = 0; i < me.nNodes; i++) if (me.x[i] < 0.3) near = Math.max(near, Math.abs(first[2 * i]));
  assert.equal(near, 0);
});

test('積分点の応力: 要素の中の点なので、穴の縁の節点の値(外挿して平均)より小さく出る。細かくすると近づく', async () => {
  const { gaussPoints } = await import('./plate2d.ts');
  const coarse = meshPlate(4, 0.2);
  const rc = solvePlate(coarse);
  const gc = gaussPoints(coarse, rc);
  assert.equal(gc.x.length, coarse.nElems * 4);
  const maxC = Math.max(...gc.sx);
  assert.ok(maxC < rc.peak, `粗い: 積分点の最大 ${maxC} < 節点 ${rc.peak}`);
  const fine = meshPlate(16, 0.2);
  const rf = solvePlate(fine);
  const maxF = Math.max(...gaussPoints(fine, rf).sx);
  assert.ok((rf.peak - maxF) / rf.peak < (rc.peak - maxC) / rc.peak, '細かいほど差が小さい');
});
