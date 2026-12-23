import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ORDER, TOPICS } from './topics.ts';

test('くわしくの文: 図の文は80字まで・印は1〜2個。答えは80字まで。題は18', () => {
  assert.equal(ORDER.length, 18);
  assert.equal(new Set(ORDER).size, 18);
  for (const id of ORDER) {
    const t = TOPICS[id];
    assert.ok(t.a.length <= 80, `${id} の答え ${t.a.length} 字`);
    assert.ok(t.q.length <= 30, `${id} の問い ${t.q.length} 字`);
    assert.ok(t.figs.length >= 1 && t.figs.length <= 3);
    for (const x of t.figs) {
      assert.ok(x.tab.length <= 6 && x.head.length <= 22, `${id} ${x.tab} の見出し ${x.head.length} 字`);
      assert.ok(x.cond.length <= 50, `${id} ${x.tab} の条件 ${x.cond.length} 字`);
      for (const s of [x.ask, x.got]) {
        assert.ok(s.length <= 80, `${id} ${x.tab}: ${s.length} 字`);
        const n = (s.match(/「[^」]+」/g) ?? []).length;
        assert.ok(n >= 1 && n <= 2, `${id} ${x.tab}: 印 ${n} 個`);
      }
    }
  }
});
