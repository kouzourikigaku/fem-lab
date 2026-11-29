import { test } from 'node:test';
import assert from 'node:assert/strict';
import { footingContact } from './footing.ts';

const base = { B: 2, k: 1000, N: 100 };

test('偏心が B/6 より小さければ全部のばねが接触し、反力は台形(釣り合う)', () => {
  const r = footingContact({ ...base, n: 40, M: 100 * (2 / 6) * 0.9 });
  assert.ok(r.ok);
  assert.ok(r.contact.every((c) => c));
  const sumR = r.R.reduce((s, v) => s + v, 0);
  const sumM = r.R.reduce((s, v, i) => s + v * r.x[i], 0);
  assert.ok(Math.abs(sumR - 100) < 1e-6 && Math.abs(sumM - 100 * (2 / 6) * 0.9) < 1e-6);
});

test('偏心が B/6 を少し超えると、片側が浮き上がる', () => {
  const r = footingContact({ ...base, n: 40, M: 100 * (2 / 6) * 1.15 });
  assert.ok(r.ok);
  assert.ok(r.contact.some((c) => !c));
  const sumR = r.R.reduce((s, v) => s + v, 0);
  const sumM = r.R.reduce((s, v, i) => s + v * r.x[i], 0);
  assert.ok(Math.abs(sumR - 100) < 1e-6 && Math.abs(sumM - 100 * (2 / 6) * 1.15) < 1e-6, `${sumR} ${sumM}`);
});

test('ばねの本数を増やしても、全体の硬さ(沈下)はほとんど変わらない', () => {
  const a = footingContact({ ...base, n: 20, M: 0 });
  const b = footingContact({ ...base, n: 80, M: 0 });
  assert.ok(Math.abs(a.w - b.w) / b.w < 0.01, `${a.w} ${b.w}`);
});

test('合力が底面の外なら、圧縮の反力だけでは釣り合えない', () => {
  const r = footingContact({ ...base, n: 40, M: 100 * 2 * 0.6 });
  assert.equal(r.ok, false);
});
