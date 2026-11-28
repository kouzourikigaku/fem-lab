import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amp, baseMoment, iterate, sideStiffness } from './geom.ts';

test('押す力 0 なら線形と同じ、座屈荷重に近づくとずれは際限なく増える', () => {
  assert.equal(amp(0), 1);
  assert.ok(Math.abs(amp(1e-4) - 1) < 1e-3);
  assert.ok(amp(0.99) > 50);
  assert.equal(amp(1), Infinity);
});

test('倍率は近似式 1/(1 − P/Pcr) に近い(5% 以内)', () => {
  for (const p of [0.2, 0.5, 0.8]) {
    const a = amp(p);
    const b = 1 / (1 - p);
    assert.ok(Math.abs(a - b) / b < 0.05, `${p}: ${a} ${b}`);
  }
});

test('根元の曲げは HL + PΔ。押す力の半分で約 1.8 倍', () => {
  assert.equal(baseMoment(0.5, false), 1);
  const m = baseMoment(0.5);
  assert.ok(m > 1.75 && m < 1.85, `${m}`);
});

test('横の硬さは押す力で下がる。繰り返しは 1/(1 − p) に近づく', () => {
  assert.ok(sideStiffness(0.5) < 0.55 && sideStiffness(0.5) > 0.45);
  const it = iterate(0.5, 30);
  assert.ok(Math.abs(it[29] - 2) < 1e-6);
  const run = iterate(1.1, 10);
  assert.ok(run[9] > run[8] + 1);
});
