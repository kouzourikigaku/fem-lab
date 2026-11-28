/**
 * 映像9「答えを疑う」の計算。
 * - 穴の縁: 本物の FEM(plate2d)で、要素を細かくすると値が落ち着く(収束)
 * - 入り隅の角(L字の板の内側の角、270°): 弾性の理論では、角の近くの応力は 距離^(λ−1) で大きくなる(λ ≒ 0.5445)。
 *   要素の大きさ h で読むと、最大値は h^(λ−1) ≒ h^(−0.456) に比例して増え、落ち着かない(特異点)
 * - 梁の支え方: 真ん中に集中荷重。両端ピンと両端固定で、たわみは 4 倍、真ん中の曲げは 2 倍違う
 */
import { meshPlate, solvePlate } from './plate2d.ts';

/** 入り隅(270°)の、角の近くの応力の指数(ウィリアムズの解の第1固有値) */
export const LAMBDA_CORNER = 0.5445;

/** 要素の細かさ m(穴の板と同じ数え方)で読む、角の最大の応力(m = 2 を 1 とした比) */
export function cornerPeak(m: number) {
  // 要素の大きさは 1/m に比例
  return (m / 2) ** (1 - LAMBDA_CORNER);
}

/** 穴の縁の倍率(本物の FEM) */
export function holePeak(m: number, d = 0.2) {
  return solvePlate(meshPlate(m, d)).peak;
}

/** 梁: 真ん中のたわみと、真ん中・端の曲げモーメント(PL³/(48EI)・PL/4 を 1 とした比) */
export function beam(support: 'pin' | 'fix') {
  return support === 'pin' ? { defl: 1, mMid: 1, mEnd: 0 } : { defl: 0.25, mMid: 0.5, mEnd: -0.5 };
}

/** 梁の形(0〜1 の位置 ξ で、真ん中を 1 とした下向きのたわみ) */
export function beamShape(support: 'pin' | 'fix', xi: number) {
  const x = xi <= 0.5 ? xi : 1 - xi;
  // 両端ピン: P x(3L² − 4x²)/(48EI)、真ん中で PL³/(48EI)
  if (support === 'pin') return x * (3 - 4 * x * x);
  // 両端固定: P x²(3L − 4x)/(48EI)、真ん中で PL³/(192EI)。両端ピンの真ん中に対する比にそろえる
  return x * x * (3 - 4 * x);
}

/** 曲げモーメントの分布(PL/4 を 1) */
export function beamMoment(support: 'pin' | 'fix', xi: number) {
  const x = xi <= 0.5 ? xi : 1 - xi;
  // 両端ピン: M = P x / 2 → 真ん中 PL/4。両端固定: M = P x/2 − PL/8
  return support === 'pin' ? 2 * x : 2 * x - 0.5;
}
