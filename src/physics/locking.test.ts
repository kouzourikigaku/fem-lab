import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bendQ4 } from './locking.ts';

const base = { L: 10, h: 1, t: 1, E: 1, nu: 0.3 };

test('長さ方向に粗い(要素が長い)ほど硬すぎる。高さ方向を細かくしても直らない', () => {
  const coarse = bendQ4({ ...base, nx: 10, ny: 4 }); // 要素の長さ 1、高さ 0.25
  const fine = bendQ4({ ...base, nx: 40, ny: 4 }); // 要素の長さ 0.25
  const tall = bendQ4({ ...base, nx: 10, ny: 8 }); // 高さだけ細かく
  assert.ok(coarse.ratio < 0.75, `${coarse.ratio}`);
  assert.ok(fine.ratio > 0.95 && fine.ratio < 1, `${fine.ratio}`);
  assert.ok(Math.abs(tall.ratio - coarse.ratio) < 0.05, `${tall.ratio}`);
});

test('純曲げなのに、本来ないせん断ひずみが出る', () => {
  const r = bendQ4({ ...base, nx: 10, ny: 4 });
  assert.ok(r.gammaMax / r.epsMax > 0.1, `${r.gammaMax} ${r.epsMax}`);
});

test('理論のたわみ: M L² / (2 E I)', () => {
  const r = bendQ4({ ...base, nx: 10, ny: 4 });
  const I = (1 * 1 ** 3) / 12;
  assert.ok(Math.abs(r.exact - (1 * 10 * 10) / (2 * 1 * I)) < 1e-9);
});
