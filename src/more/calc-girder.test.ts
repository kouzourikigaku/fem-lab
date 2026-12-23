import { test } from 'node:test';
import assert from 'node:assert/strict';
import { balance, maxStress } from '../start/model.ts';
import { AW, BEAM, GIRDER, I_G, NODES, SOLID_MID, beamAt, shell, slip, solid } from './calc-girder.ts';

const near = (a: number, b: number, r: number, m = '') => assert.ok(Math.abs(a - b) <= Math.abs(b) * r, `${m} ${a} と ${b}`);

test('梁の要素の答えは「はじめて」と同じ', () => {
  near(BEAM.bend, balance(0), 0.001);
  near(BEAM.sigma, maxStress(0), 0.001);
});
test('シェルとソリッド: 反力は荷重と合い、たわみは、ずれも入れた梁の式と 4% 以内', () => {
  const [a, b] = [shell(0), solid(0)];
  for (const s of [a, b]) {
    near(s.reaction, GIRDER.P / 4, 1e-6, '反力');
    near(s.mid, BEAM.bend + BEAM.shear, 0.04, 'たわみ');
  }
  near(a.mid, b.mid, 0.005);
  near(b.mid, SOLID_MID, 0.003);
  // 端と荷重から離れた所の応力は、梁の式と合う
  for (const x of [600, 2400]) for (const s of [a, b]) near(s.sx(x, -300, 75), (beamAt(x).M * 300) / I_G, 0.03, `x=${x}`);
});
test('脚を外へ置くと、板の付け根はシェルとソリッドで近く、桁のたわみは変わらない', () => {
  const [a, b] = [shell(100), solid(100)];
  near(a.mid, shell(0).mid, 0.01);
  near(a.sz(3000, 300, 6), b.sz(3000, 300, 6), 0.2);
  assert.ok(a.sz(3000, 300, 6) > 235 * 3);
  // 間の位置は、両どなりの答えの間に入る
  const m = shell(90).sz(3000, 300, 6);
  assert.ok(m > shell(75).sz(3000, 300, 6) && m < shell(112.5).sz(3000, 300, 6));
});
test('1切れのずれを5つ足すと、ずれのたわみになる', () => {
  const one = GIRDER.P / 2 / slip(1).ks;
  near(5 * one, BEAM.shear, 1e-9);
  near(slip(1).ks, ((GIRDER.E / 2.6) * AW) / 600, 1e-9);
  assert.ok(slip(0.1).beam / slip(0.1).real > 15);
});
test('節点の数は、解いた 4 分の 1 と合う', () => {
  assert.equal(NODES.shell, 81 * 25);
  assert.equal(shell(0).nodes, 41 * 17);
  assert.equal(solid(0).nodes, 41 * 50);
  assert.equal(NODES.solid, 81 * (6 * 11 + 7 * 3));
});
