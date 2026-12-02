import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COURSE_STEPS } from './course.ts';
import { CHAPTERS } from './chapters.ts';

// 場面の数(各章の映像の場面。実験室は除く)。章の場面を足したり減らしたりしたら、ここも直す
const SCENES: Record<number, number> = { 0: 5, 1: 5, 2: 10, 3: 8, 4: 7, 5: 5, 6: 6, 7: 8, 10: 6, 13: 4, 14: 6, 15: 4, 16: 6 };

test('要点コース: 30 場面前後で、場面の番号は章の場面の中', () => {
  assert.ok(COURSE_STEPS.length >= 25 && COURSE_STEPS.length <= 35);
  for (const s of COURSE_STEPS) {
    assert.ok(SCENES[s.ch] !== undefined, `${s.ch}章`);
    assert.ok(s.at >= 0 && s.at < SCENES[s.ch], `${s.ch}章 ${s.at}`);
    assert.ok(s.take.length > 5);
  }
});

test('要点コース: S を含む章(と 0章・16章)だけで、同じ場面は2度出ない', () => {
  const seen = new Set<string>();
  for (const s of COURSE_STEPS) {
    if (s.ch > 0) assert.ok(CHAPTERS[s.ch - 1].hasS, `${s.ch}章は S を含まない`);
    const k = `${s.ch}-${s.at}`;
    assert.ok(!seen.has(k), k);
    seen.add(k);
  }
});
