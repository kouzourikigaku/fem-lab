import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, FIELDS, visibleChapters } from './chapters.ts';

test('知識の15章 + レビュー演習の16章・6分野で、各章はちょうど1つの分野に入る', () => {
  assert.equal(CHAPTERS.length, 16);
  assert.deepEqual(CHAPTERS.map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.equal(FIELDS.length, 6);
  const byField = FIELDS.map((f) => CHAPTERS.filter((c) => c.field === f.no).map((c) => c.no));
  assert.deepEqual(byField, [[1, 2], [3, 4, 5, 6], [7, 8, 9, 12], [10, 11], [13, 14], [15, 16]]);
});

test('優先度は知識体系どおり', () => {
  assert.deepEqual(CHAPTERS.map((c) => c.prio), ['S', 'S', 'S', 'S', 'S', 'S/A', 'S/A', 'A', 'A', 'A', 'A', 'S〜B', 'S', 'S', 'S', 'S']);
  assert.deepEqual(CHAPTERS.filter((c) => c.hasS).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 12, 13, 14, 15, 16]);
  assert.deepEqual(CHAPTERS.filter((c) => c.weakS).map((c) => c.no), [11]);
});

test('S で絞っても、選んでいる章は消えない', () => {
  assert.deepEqual(visibleChapters(true, 1).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(visibleChapters(true, 9).map((c) => c.no), [1, 2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 14, 15, 16]);
  assert.equal(visibleChapters(false, 1).length, 16);
});

test('古い映像番号から章へ', async () => {
  const { chapterOfFilm } = await import('./chapters.ts');
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((f) => chapterOfFilm(f).ch), [2, 15, 7, 8, 3, 8, 11, 4, 6, 14]);
  // 8章は1本。座屈の映像へのリンクは、8章の座屈の場面(0 から数えて 6 = 7番目「綱引き」)から開く
  assert.equal(chapterOfFilm(4).part, 0);
  assert.equal(chapterOfFilm(6).part, 6);
  // 変な番号でも、ある章を返す
  assert.equal(chapterOfFilm(0).ch, 1);
  assert.equal(chapterOfFilm(99).ch, 1);
});
