/**
 * ロッキング(06章)。平面応力の連続体で表した細長い梁を、4節点の四角形要素(2×2 の完全積分)で面内に曲げる。
 *
 * 形: 長さ L・高さ h・厚さ t の片持ち梁。x ∈ [0, L]、y ∈ [−h/2, h/2]。
 *  - 左端 x = 0 は横(x)を止め、真ん中の節点(y = 0)だけ縦(y)も止める(曲げの回転を拘束し、断面は自由に縦に伸び縮みできる)。
 *  - 右端 x = L に曲げモーメント M(断面に直線に分布する軸の応力 σ = −M y / I を、節点の力に置き換える)。
 *    荷重点の特異性を避けるための純曲げ。正解はせん断ひずみが 0、先端のたわみ M L² / (2 E I)。
 * この1次の完全積分の要素は、曲げの変形を表せずに本来ないせん断ひずみを出し、硬すぎる答えになる(要素が細長いほどひどい)。
 */
import { solveBandedSym } from './strip2d.ts';

export interface BendOpt {
  L: number;
  h: number;
  t: number;
  E: number;
  nu: number;
  nx: number;
  ny: number;
  /** 曲げモーメント(既定 1) */
  M?: number;
}

const G = 1 / Math.sqrt(3);
const GP: [number, number][] = [
  [-G, -G],
  [G, -G],
  [G, G],
  [-G, G],
];
const CORNER: [number, number][] = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

export function bendQ4(o: BendOpt) {
  const { L, h, t, E, nu, nx, ny } = o;
  const M = o.M ?? 1;
  const dx = L / nx;
  const dy = h / ny;
  const nyn = ny + 1;
  const id = (i: number, j: number) => i * nyn + j;
  const n = (nx + 1) * nyn * 2;
  const c = (E * t) / (1 - nu * nu);
  const D = [c, c * nu, 0, c * nu, c, 0, 0, 0, (c * (1 - nu)) / 2];
  // 要素の剛性(どれも同じ長方形)
  const Bs: Float64Array[] = [];
  const ke = new Float64Array(64);
  const detJ = (dx / 2) * (dy / 2);
  for (const [xi, eta] of GP) {
    const B = new Float64Array(24);
    CORNER.forEach(([cx, cy], k) => {
      const dNdx = ((cx * (1 + cy * eta)) / 4) * (2 / dx);
      const dNdy = ((cy * (1 + cx * xi)) / 4) * (2 / dy);
      B[2 * k] = dNdx;
      B[8 + 2 * k + 1] = dNdy;
      B[16 + 2 * k] = dNdy;
      B[16 + 2 * k + 1] = dNdx;
    });
    Bs.push(B);
    for (let r = 0; r < 8; r++)
      for (let s = 0; s < 8; s++) {
        let v = 0;
        for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) v += B[a * 8 + r] * D[a * 3 + b] * B[b * 8 + s];
        ke[r * 8 + s] += v * detJ;
      }
  }
  const half = 2 * (nyn + 1) + 1;
  const w = half + 1;
  const K = new Float64Array(n * w);
  const F = new Float64Array(n);
  const nodesOf = (i: number, j: number) => [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const nd = nodesOf(i, j);
      for (let r = 0; r < 8; r++) {
        const gr = 2 * nd[r >> 1] + (r & 1);
        for (let s = 0; s < 8; s++) {
          const gs = 2 * nd[s >> 1] + (s & 1);
          if (gs >= gr) K[gr * w + (gs - gr)] += ke[r * 8 + s];
        }
      }
    }
  // 右端の曲げ: 軸の応力 σ(y) = −M y / I(厚さ t をかけて単位長さの力)。辺ごとに一貫した節点の力へ
  const I = (t * h ** 3) / 12;
  const yAt = (j: number) => -h / 2 + j * dy;
  const tr = (y: number) => ((-M * y) / I) * t;
  for (let j = 0; j < ny; j++) {
    const t1 = tr(yAt(j));
    const t2 = tr(yAt(j + 1));
    F[2 * id(nx, j)] += (dy / 6) * (2 * t1 + t2);
    F[2 * id(nx, j + 1)] += (dy / 6) * (t1 + 2 * t2);
  }
  // 支え
  const jm = Math.round(ny / 2);
  const fixed = new Set<number>();
  for (let j = 0; j <= ny; j++) fixed.add(2 * id(0, j));
  fixed.add(2 * id(0, jm) + 1);
  for (const d of fixed) {
    for (let j = d; j <= Math.min(n - 1, d + half); j++) K[d * w + (j - d)] = 0;
    for (let i = Math.max(0, d - half); i < d; i++) K[i * w + (d - i)] = 0;
    K[d * w] = 1;
    F[d] = 0;
  }
  const u = solveBandedSym(K, F, n, half, w);
  // 先端の真ん中のたわみ(曲げで上がる向きを正)
  const tip = Math.abs(u[2 * id(nx, jm) + 1]);
  const exact = (M * L * L) / (2 * E * I);
  // 積分点のひずみ
  let gammaMax = 0;
  let epsMax = 0;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const nd = nodesOf(i, j);
      const ue = nd.flatMap((v) => [u[2 * v], u[2 * v + 1]]);
      for (const B of Bs) {
        let ex = 0;
        let g = 0;
        for (let k = 0; k < 8; k++) {
          ex += B[k] * ue[k];
          g += B[16 + k] * ue[k];
        }
        epsMax = Math.max(epsMax, Math.abs(ex));
        gammaMax = Math.max(gammaMax, Math.abs(g));
      }
    }
  return {
    tip,
    exact,
    ratio: tip / exact,
    gammaMax,
    epsMax,
    /** 節点の変位(絵に使う) */
    disp: (i: number, j: number) => [u[2 * id(i, j)], u[2 * id(i, j) + 1]] as [number, number],
    nx,
    ny,
    dx,
    dy,
    yAt,
  };
}
