import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUIZ } from './quiz.ts';
import { CHAPTERS, INTRO } from './chapters.ts';

test('確認問題: 0〜16章のすべてに 3 問ずつ', () => {
  for (const c of [INTRO, ...CHAPTERS]) assert.equal(QUIZ[c.no]?.length, 3, `${c.no}章`);
});

test('確認問題: 番号は重ならず、正解は選択肢の中、選択肢は 3 つ以上で重ならない', () => {
  const ids = new Set<string>();
  for (const qs of Object.values(QUIZ))
    for (const q of qs) {
      assert.ok(!ids.has(q.id), q.id);
      ids.add(q.id);
      assert.ok(q.choices.length >= 3, q.id);
      assert.equal(new Set(q.choices).size, q.choices.length, q.id);
      assert.ok(q.ok >= 0 && q.ok < q.choices.length, q.id);
      assert.ok(q.why.length > 20, q.id);
    }
});

test('確認問題: 正解の位置が偏らない(どの位置も 1 割以上)', () => {
  const pos = [0, 0, 0];
  for (const qs of Object.values(QUIZ)) for (const q of qs) pos[q.ok]++;
  const n = pos.reduce((a, b) => a + b, 0);
  for (const p of pos) assert.ok(p / n > 0.1, JSON.stringify(pos));
});
