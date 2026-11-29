import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beamBC, thermalStress } from './support.ts';

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('両端ピン・両端固定・片方固定のたわみと曲げ(教科書の値)', () => {
  const pp = beamBC(0, 0);
  near(pp.mid, 1);
  near(pp.mMid, 0.25);
  const ff = beamBC(Infinity, Infinity);
  near(ff.mid, 0.25); // PL³/192EI
  near(ff.mL, 0.125); // PL/8
  near(ff.mMid, 0.125);
  const fp = beamBC(Infinity, 0);
  near(fp.mid, 7 / 16); // 7PL³/768EI
  near(fp.mL, 3 / 16); // 3PL/16
  near(fp.rL, 11 / 16);
  near(fp.rL + fp.rR, 1);
});

test('回転ばね: 硬さで両端ピンと両端固定の間を動く', () => {
  near(beamBC(2, 2).mid, 1 - (3 * 2) / (4 * 4)); // 1 − 3α/(4(α+2))
  assert.ok(beamBC(1e6, 1e6).mid < 0.2501);
  near(thermalStress(30), 73.8, 1e-9);
});

test('分布荷重のたわみ: 一様なら真ん中は 5/384、片側ほど大きいと山が重い側へ寄る', async () => {
  const { simpleDistDefl } = await import('./support.ts');
  const u = simpleDistDefl(() => 1);
  assert.ok(Math.abs(u(0.5) - 5 / 384) < 1e-6);
  assert.ok(Math.abs(u(0.25) - u(0.75)) < 1e-9);
  const t = simpleDistDefl((x) => 0.15 + 0.75 * x);
  assert.ok(t(0.75) > t(0.25));
});

test('単純梁の反力: 入れた荷重の合計とモーメントに釣り合う。荷重を入れ忘れても、入れた分とは釣り合う', async () => {
  const { simpleReactions } = await import('./support.ts');
  const all = simpleReactions([
    { x: 0.3, P: 100 },
    { x: 0.7, P: 60 },
  ]);
  near(all.rL + all.rR, 160);
  near(all.rR * 1 - (0.3 * 100 + 0.7 * 60), 0);
  const forgot = simpleReactions([{ x: 0.3, P: 100 }]);
  near(forgot.rL + forgot.rR, 100);
  near(forgot.rR - 0.3 * 100, 0);
});
