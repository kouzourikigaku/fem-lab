import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, FIELDS, LEVEL, visibleChapters } from './chapters.ts';

test('15章・6分野で、各章はちょうど1つの分野に入る', () => {
  assert.equal(CHAPTERS.length, 15);
  assert.deepEqual(CHAPTERS.map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(FIELDS.length, 6);
  const byField = FIELDS.map((f) => CHAPTERS.filter((c) => c.field === f.no).map((c) => c.no));
  assert.deepEqual(byField, [[1, 2], [3, 4, 5, 6], [7, 8, 9, 12], [10, 11], [13, 14], [15]]);
});

test('優先度は知識体系どおり', () => {
  assert.deepEqual(CHAPTERS.map((c) => c.prio), ['S', 'S', 'S', 'S', 'S', 'S/A', 'S/A', 'A', 'A', 'A', 'A', 'S〜B', 'S', 'S', 'S']);
  assert.deepEqual(CHAPTERS.filter((c) => c.hasS).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15]);
  assert.deepEqual(CHAPTERS.filter((c) => c.weakS).map((c) => c.no), [11]);
});

test('S で絞っても、選んでいる章は消えない', () => {
  assert.deepEqual(visibleChapters(true, 1).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15]);
  assert.deepEqual(visibleChapters(true, 9).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15]);
  assert.equal(visibleChapters(false, 1).length, 15);
});

test('公開の文に、設備に寄せた語を使わない', () => {
  const text = JSON.stringify({ FIELDS, CHAPTERS, LEVEL });
  for (const w of ['ゲート', '扉体', '動水圧', '水圧鉄管', 'ダム', '取水', '水車', '発電']) assert.ok(!text.includes(w), w);
});

test('古い映像番号から章へ', async () => {
  const { chapterOfFilm } = await import('./chapters.ts');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(chapterOfFilm), [2, 15, 7, 8, 3, 8, 11, 4, 6, 14]);
});
