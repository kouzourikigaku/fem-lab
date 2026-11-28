import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assemble, solveChain } from './springs.ts';

test('全体の剛性は要素の剛性の足し合わせ(つなぎ目は2本分)', () => {
  assert.deepEqual(assemble([2, 3]), [
    [2, -2, 0],
    [-2, 5, -3],
    [0, -3, 3],
  ]);
});

test('直列のバネ: 先端の変位 = 荷重 × Σ(1/k)、どの要素も同じ力', () => {
  const k = [100, 50, 200];
  const P = 10;
  const { u, force } = solveChain(k, [0, 0, 0, P]);
  const want = P * k.reduce((a, ki) => a + 1 / ki, 0);
  assert.ok(Math.abs(u[3] - want) < 1e-12);
  for (const fi of force) assert.ok(Math.abs(fi - P) < 1e-12);
});

test('線形: 荷重 2 倍なら変位も 2 倍', () => {
  const k = [3, 7, 5, 2];
  const a = solveChain(k, [0, 1, 0, 2, 1]).u;
  const b = solveChain(k, [0, 2, 0, 4, 2]).u;
  a.forEach((ai, i) => assert.ok(Math.abs(b[i] - 2 * ai) < 1e-12));
});
