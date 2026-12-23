import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute } from './route.ts';

test('URL の # から行き先を読む。範囲の外や読めない値は、開ける場所に直す', () => {
  assert.deepEqual(parseRoute(''), { page: 'top' });
  assert.deepEqual(parseRoute('#top'), { page: 'top' });
  assert.deepEqual(parseRoute('#start-3'), { page: 'start', scene: 3 });
  assert.deepEqual(parseRoute('#start-99'), { page: 'start', scene: 8 });
  assert.deepEqual(parseRoute('#start-x'), { page: 'start', scene: 1 });
  assert.deepEqual(parseRoute('#more-buckling-2'), { page: 'more', topic: 'buckling', fig: 2 });
  assert.deepEqual(parseRoute('#more-buckling'), { page: 'more', topic: 'buckling', fig: 1 });
  assert.deepEqual(parseRoute('#more-buckling-9'), { page: 'more', topic: 'buckling', fig: 3 });
  assert.deepEqual(parseRoute('#more-xxx-1'), { page: 'more', fig: 1 });
  assert.deepEqual(parseRoute('#pick-elem-3'), { page: 'pick', id: 'elem', step: 3 });
  assert.deepEqual(parseRoute('#pick-mesh-2'), { page: 'pick', id: 'mesh', step: 2 });
  assert.deepEqual(parseRoute('#pick-elem-9'), { page: 'pick', id: 'elem', step: 5 });
  assert.deepEqual(parseRoute('#ch-8-10'), { page: 'ch', ch: 8, scene: 10 });
  assert.deepEqual(parseRoute('#ch-40'), { page: 'ch', ch: 16, scene: 1 });
  assert.deepEqual(parseRoute('#doc-%E7%82%B9%E6%A4%9C%E8%A1%A8'), { page: 'doc', tab: '点検表' });
  assert.deepEqual(parseRoute('#doc-Q%26A-2'), { page: 'doc', tab: 'Q&A-2' });
  assert.deepEqual(parseRoute('#doc-%E7'), { page: 'doc', tab: '' });
  assert.deepEqual(parseRoute('#なにか'), { page: 'top' });
});
