import assert from 'node:assert/strict';
import test from 'node:test';
import { ES, H6, HEAT_FREE, I6, LEGS, MIRROR, PIPE, SQUEEZE, WALL, Z6, deflOf, endHold, flange, heatStress, mirror, pipe, read, settle, shearShare, spread, squeeze, twoSpan, wall2D, wallRatio } from './calc-shape.ts';

const near = (a: number, b: number, rel = 0.01, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${m} ${a} ≠ ${b}`);

test('曲げからたわみの形を出す計算は、梁の公式と合う', () => {
  // 真ん中に P: PL³/48、等分布: 5wL⁴/384(どちらも EI = 1、L = 1)
  near(read(deflOf((x) => Math.min(x, 1 - x) / 2), 0.5), 1 / 48, 0.002);
  near(read(deflOf((x) => (x * (1 - x)) / 2), 0.5), 5 / 384, 0.002);
});

test('長い壁: 荷重の幅を広げると 2D に近づき、2D は超えない', () => {
  near(wall2D(), (WALL.p * WALL.H ** 3 * 0.96) / (3 * WALL.E * (WALL.t ** 3 / 12)), 1e-9);
  const r = [1, 3, 5, 10, 20, 40].map((b) => wallRatio(b));
  r.forEach((v, i) => i && assert.ok(v > r[i - 1], `${v}`));
  assert.ok(r[4] > 0.9 && r[4] < 0.96, `20 m で ${r[4]}`);
  assert.ok(r[5] > 0.97 && r[5] < 1.01, `40 m で ${r[5]}`);
});

test('奥行きを止めると応力 νσ、放すと縮み νσ/E', () => {
  near(squeeze(0).sz, SQUEEZE.nu * SQUEEZE.s);
  assert.equal(squeeze(0).ez, 0);
  assert.equal(squeeze(1).sz, 0);
  near(squeeze(1).ey, SQUEEZE.s / ES);
  near(squeeze(0).ey, ((1 - SQUEEZE.nu ** 2) * SQUEEZE.s) / ES);
});

test('短い梁のせん断: 12 m では 4% ほど、2 m では半分を超える', () => {
  assert.ok(shearShare(12000).share < 0.05);
  assert.ok(shearShare(2000).share > 0.5);
  // 曲げの分は長さの3乗、せん断の分は長さに比例
  near(shearShare(6000).db / shearShare(3000).db, 8, 1e-9);
  near(shearShare(6000).ds / shearShare(3000).ds, 2, 1e-9);
});

test('板の付け根: 腕 × 力 ÷ (厚さ²/6)。脚が腹板の上なら 0', () => {
  assert.equal(flange(0).plate, 0);
  near(flange(130).plate, (60 * 124 * 6) / 400);
  near(flange(0).beam, (2 * LEGS.q * LEGS.L ** 2) / 8 / Z6);
  near(Z6 * (H6.H / 2), I6, 1e-12);
});

test('厚い管: 薄ければ平均と同じ、内と外の応力は力とつり合う', () => {
  assert.ok(pipe(PIPE.R - 5).ratio < 1.01);
  const a = 250;
  let s = 0;
  const n = 2000;
  for (let i = 0; i < n; i++) s += (pipe(a).at(a + ((i + 0.5) * (PIPE.R - a)) / n) * (PIPE.R - a)) / n;
  near(s, PIPE.p * a, 1e-5);
  near(pipe(a).ratio, 5 / 3, 1e-6);
});

test('端の曲げ + 真ん中の曲げ = PL/4。固定ならたわみは 4 分の 1。端のばねの計算とも合う', () => {
  for (const t of [0, 0.3, 0.7, 1]) near(endHold(t).end + endHold(t).mid, 675, 1e-9);
  near(endHold(1).defl / endHold(0).defl, 0.25, 1e-9);
  near(endHold(0.5).check.mid, 1 - 0.75 * 0.5, 0.01);
});

test('温度: 伸びを全部逃がせば 0、止めれば E α ΔT', () => {
  near(heatStress(0), 73.8, 1e-6);
  near(heatStress(HEAT_FREE), 0);
});

test('地盤: 切り口を遠ざけると沈下が一定に近づく', () => {
  assert.ok(Math.abs(settle(20) - settle(40)) / settle(40) < 0.02);
  assert.ok(Math.abs(settle(3) - settle(40)) / settle(40) > 0.1);
});

test('鏡に映した模型は、寄せた荷重の曲げを小さく見積もる', () => {
  const m = mirror(3);
  near(m.maxReal, m.maxHalf, 1e-9);
  const q = mirror(1.5);
  assert.ok(q.maxHalf < q.maxReal);
  near(q.RA + q.RB, MIRROR.P, 1e-9);
  near(q.real(1.5), q.maxReal, 1e-9);
});

test('荷重: 全長に広げると真ん中の曲げは半分', () => near(spread(6) / spread(0), 0.5, 1e-9));

test('2つの間の梁: 全部に載せたとき中の支え wL²/8、左だけのとき 0.0957wL² より少し下が真ん中', () => {
  near(-twoSpan(12).MB, (50 * 36) / 8, 1e-9);
  near(-twoSpan(6).MB, (50 * 36) / 16, 1e-9);
  near(twoSpan(12).mid, (50 * 36) / 16, 1e-9);
  near(twoSpan(6).mid, (3 * 50 * 36) / 32, 1e-9);
  near(twoSpan(6).m(12), 0, 1e-6, '右の端');
});
