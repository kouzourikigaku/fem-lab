import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARCH, archP, solveArcLength, solveDispControl, solveLoadControl } from './arch.ts';

// 釣り合いの線を細かくなぞった頂上(限界点)
const peak = (() => {
  let best = { v: 0, P: 0 };
  for (let i = 0; i <= 20000; i++) {
    const v = (i / 20000) * ARCH.h;
    const P = archP(v);
    if (P > best.P) best = { v, P };
  }
  return best;
})();

test('釣り合いの式: 元の形と、ちょうど平らになる所と、裏返った形(v = 2h)で荷重が 0', () => {
  assert.ok(Math.abs(archP(0)) < 1e-12);
  assert.ok(Math.abs(archP(ARCH.h)) < 1e-12);
  assert.ok(Math.abs(archP(2 * ARCH.h)) < 1e-12);
  assert.ok(peak.P > 0 && peak.v < ARCH.h);
});

test('荷重制御: 頂上を越える荷重では、同じ枝の上で収束しない(裏返った先へ飛ぶか、収束しない)', () => {
  const steps = solveLoadControl([0.5, 0.9, 1.1].map((f) => f * peak.P));
  assert.ok(steps[0].converged && steps[1].converged);
  const s = steps[2];
  assert.ok(!s.converged || s.v > 2 * ARCH.h, `${s.converged} ${s.v}`);
});

test('変位制御: 頂上の先の下り坂も追える(この1自由度の模型では)', () => {
  const steps = solveDispControl([0.5, 1, 1.5].map((f) => f * ARCH.h));
  assert.ok(steps.every((s) => s.converged));
  assert.ok(steps[1].P < peak.P && Math.abs(steps[1].P) < 1e-9);
});

test('弧長法: 頂上・下り坂・裏返った先まで、収束しながら一続きにたどる', () => {
  const steps = solveArcLength(0.02, 400);
  assert.ok(steps.every((s) => s.converged), 'どのステップも収束');
  assert.ok(steps.every((s) => s.residual < 1e-8));
  // 頂上は、平らになる前(v < h)の区間の最大。裏返った先の枝では荷重がまた増えるので分けて見る
  const maxP = Math.max(...steps.filter((s) => s.v < ARCH.h).map((s) => s.P));
  assert.ok(Math.abs(maxP - peak.P) / peak.P < 0.02, `${maxP} ${peak.P}`);
  assert.ok(steps.some((s) => s.P < 0), '荷重が負になる(下り坂を越える)');
  assert.ok(steps[steps.length - 1].v > 2 * ARCH.h, '裏返った先まで');
});
