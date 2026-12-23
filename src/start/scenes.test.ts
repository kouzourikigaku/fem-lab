import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ASKS, START } from './scenes.ts';

test('はじめて: 8場面。文は80字まで、要の言葉(「」)は1つ以上2つまで', () => {
  assert.equal(START.length, 8);
  for (const s of START)
    for (const t of [s.ask, s.got, ...(s.mid ? [s.mid] : [])]) {
      assert.ok(t.length <= 80, `${t.length}字: ${t}`);
      assert.ok((t.match(/「/g) ?? []).length <= 2, t);
    }
  for (const a of ASKS) assert.ok(a.saw.length <= 60, a.saw);
});
