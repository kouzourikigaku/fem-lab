import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beam, beamMoment, beamShape, cornerPeak, holePeak } from './check.ts';

test('穴の縁は落ち着き、入り隅の角は増え続ける', () => {
  const h = [4, 8, 16].map((m) => holePeak(m));
  assert.ok(Math.abs(h[2] - h[1]) < Math.abs(h[1] - h[0]));
  const c = [4, 8, 16].map(cornerPeak);
  assert.ok(c[2] / c[1] > 1.3 && Math.abs(c[2] / c[1] - c[1] / c[0]) < 1e-9);
});

test('梁: 両端固定のたわみは 1/4、真ん中の曲げは 1/2、端に同じ大きさの逆向きの曲げ', () => {
  assert.equal(beam('fix').defl, 0.25);
  assert.ok(Math.abs(beamShape('pin', 0.5) - 1) < 1e-12);
  assert.ok(Math.abs(beamShape('fix', 0.5) - 0.25) < 1e-12);
  assert.ok(Math.abs(beamMoment('pin', 0.5) - 1) < 1e-12);
  assert.ok(Math.abs(beamMoment('fix', 0.5) - 0.5) < 1e-12);
  assert.ok(Math.abs(beamMoment('fix', 0) + 0.5) < 1e-12);
});
