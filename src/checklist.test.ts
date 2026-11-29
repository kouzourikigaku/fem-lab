import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHECK_KEY, EMPTY_CHECKS, parseChecks, saveChecks, serializeChecks } from './checklist.ts';

test('点検表の保存: 名前は前の版の保存とぶつからない', () => {
  assert.equal(CHECK_KEY, 'fem-lab-check-v1');
  assert.ok(!CHECK_KEY.startsWith('fem-lab-progress'));
});

test('点検表の保存: 空・壊れた値は既定に戻る', () => {
  assert.deepEqual(parseChecks(null), EMPTY_CHECKS);
  assert.deepEqual(parseChecks(''), EMPTY_CHECKS);
  assert.deepEqual(parseChecks('{壊れた'), EMPTY_CHECKS);
  assert.deepEqual(parseChecks('[1,2]'), EMPTY_CHECKS);
  assert.deepEqual(parseChecks('"文字"'), EMPTY_CHECKS);
});

test('点検表の保存: 型の違う中身は捨て、正しい所だけ残す', () => {
  const s = parseChecks(JSON.stringify({ checked: { p1: true, p2: 'yes', p3: false }, verdict: 99, memo: 'メモ' }));
  assert.deepEqual(s.checked, { p1: true });
  assert.equal(s.verdict, '');
  assert.equal(s.memo, 'メモ');
  const t = parseChecks(JSON.stringify({ checked: [true], verdict: '妥当と判断' }));
  assert.deepEqual(t.checked, {});
  assert.equal(t.verdict, '妥当と判断');
  assert.equal(t.memo, '');
});

test('点検表の保存: 知らない結論の文は捨てる', () => {
  assert.equal(parseChecks(JSON.stringify({ verdict: '適当' })).verdict, '');
});

test('点検表の保存: 書き出して読み直すと同じ', () => {
  const s = { checked: { p1: true as const, m3: true as const }, verdict: '条件付きで採用', memo: '支えの根拠を追加で確認' };
  assert.deepEqual(parseChecks(serializeChecks(s)), s);
});

test('点検表の保存: 保存できたかを返す(できない端末では false)', () => {
  const g = globalThis as { localStorage?: unknown };
  const old = g.localStorage;
  const box: Record<string, string> = {};
  g.localStorage = { setItem: (k: string, v: string) => void (box[k] = v), getItem: (k: string) => box[k] ?? null };
  assert.equal(saveChecks(EMPTY_CHECKS), true);
  assert.ok(CHECK_KEY in box);
  g.localStorage = { setItem: () => { throw new Error('満杯'); }, getItem: () => null };
  assert.equal(saveChecks(EMPTY_CHECKS), false);
  g.localStorage = old;
});
