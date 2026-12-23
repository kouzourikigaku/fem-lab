/**
 * くわしく「どのくらい細かく切るか」の計算。はじめて と同じ桁(H-600×300×12×20、6 m、両端固定、真ん中に 450 kN)を、
 * 横から見た面の要素で解く。上下の板は幅 300、立った板は厚さ 12 の面(平面応力)。左右対称なので半分だけ。
 * 座標は mm。x = 固定端から 0〜3000、y = 断面の真ん中から上。
 */
import { solveBandedSym } from '../physics/strip2d.ts';
import { GIRDER, I_G } from './calc-girder.ts';

/** 1次 = 角の4点、2次 = 辺の真ん中にも点(8点)、改良 = 1次に、中だけの曲がりを足したもの(非適合モード) */
export type Order = 'q4' | 'q8' | 'q6';
const { E, tf, tw, P } = GIRDER;
const [HALF, H, B] = [3000, GIRDER.H, 300];
const NU = 0.3;
const c = E / (1 - NU * NU);
const D = [[c, c * NU, 0], [c * NU, c, 0], [0, 0, (c * (1 - NU)) / 2]];
const S6 = Math.sqrt(0.6);
const GP: Record<Order, [number, number][]> = {
  q4: [[-1 / Math.sqrt(3), 1], [1 / Math.sqrt(3), 1]],
  q6: [[-1 / Math.sqrt(3), 1], [1 / Math.sqrt(3), 1]],
  q8: [[-S6, 5 / 9], [0, 8 / 9], [S6, 5 / 9]],
};
/** 節点の並び(要素の中の座標)。角の4つ、続けて辺の真ん中の4つ */
const NODE = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [0, 1], [-1, 0]];

/** 形の関数と、その傾き [N, dN/dξ, dN/dη] */
function shape(q8: boolean, r: number, s: number): [number, number, number][] {
  if (!q8) return NODE.slice(0, 4).map(([a, b]) => [((1 + a * r) * (1 + b * s)) / 4, (a * (1 + b * s)) / 4, (b * (1 + a * r)) / 4]);
  return NODE.map(([a, b]) => {
    if (a && b) return [((1 + a * r) * (1 + b * s) * (a * r + b * s - 1)) / 4, (a * (1 + b * s) * (2 * a * r + b * s)) / 4, (b * (1 + a * r) * (a * r + 2 * b * s)) / 4];
    if (!a) return [((1 - r * r) * (1 + b * s)) / 2, -r * (1 + b * s), (b * (1 - r * r)) / 2];
    return [((1 + a * r) * (1 - s * s)) / 2, (a * (1 - s * s)) / 2, -s * (1 + a * r)];
  });
}
/** 長方形の要素(幅 a、高さ b、厚さ t)の硬さ */
function stiff(o: Order, a: number, b: number, t: number) {
  const q8 = o === 'q8';
  const m = (q8 ? 16 : 8) + (o === 'q6' ? 4 : 0);
  const K = Array.from({ length: m }, () => new Float64Array(m));
  for (const [r, wr] of GP[o])
    for (const [s, ws] of GP[o]) {
      const g = shape(q8, r, s).map(([, x, y]) => [(2 * x) / a, (2 * y) / b]);
      if (o === 'q6') g.push([(-4 * r) / a, 0], [0, (-4 * s) / b]);
      const B3 = [g.flatMap(([x]) => [x, 0]), g.flatMap(([, y]) => [0, y]), g.flatMap(([x, y]) => [y, x])];
      const w = (wr * ws * a * b * t) / 4;
      for (let i = 0; i < m; i++)
        for (let j = 0; j < m; j++) {
          let v = 0;
          for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) v += B3[p][i] * D[p][q] * B3[q][j];
          K[i][j] += v * w;
        }
    }
  // 中だけの曲がりは、要素の中で消しておく
  for (let k = m - 1; k >= (q8 ? 16 : 8); k--) for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) K[i][j] -= (K[i][k] * K[k][j]) / K[k][k];
  return K;
}

export interface MeshAns {
  order: Order;
  nx: number;
  /** 立った板の高さの分け方 */
  ny: number;
  /** 桁の横の切れ目(mm)と、縦の切れ目 */
  xs: number[];
  ys: number[];
  /** 真ん中の下がり(mm) */
  mid: number;
  /** 桁の全長での節点の数 */
  nodes: number;
  reaction: number;
  /** 点の動き [u, v]。要素の中は、その要素の決めつけた形でつなぐ */
  disp: (x: number, y: number) => [number, number];
}
/** 立った板の高さの分け方: 要素が細長くなりすぎないように */
const rows = (nx: number) => Math.max(1, Math.round((560 * nx) / HALF));
const memo = new Map<string, MeshAns>();
const keep = (key: string, f: () => MeshAns) => memo.get(key) ?? (memo.set(key, f()), memo.get(key)!);
/** 桁の片側(3 m)を nx 個に切って解く */
export const girder = (nx: number, order: Order, ny = rows(nx)) => keep(`${order}-${nx}-${ny}`, () => solve(nx, order, ny, HALF, 0));
/** 長さ PIECE の1切れを nx 個に切り、両端を平らなまま TILT ずつ傾けて曲げる。reaction は、要る曲げの力(N·mm) */
export const PIECE = 1500;
export const TILT = 1e-3;
export const bent = (nx: number, order: Order) => keep(`b${order}-${nx}`, () => solve(nx, order, 1, PIECE, TILT));
/** 同じ1切れを、手計算(曲がる式)で曲げるのに要る力(N·mm) */
export const BENT = (E * I_G * 2 * TILT) / PIECE;

/** tilt = 0: 固定端と真ん中の間を荷重で押す。tilt > 0: 両端を傾ける */
function solve(nx: number, order: Order, ny: number, HALF: number, tilt: number): MeshAns {
  const q8 = order === 'q8';
  const xs = Array.from({ length: nx + 1 }, (_, i) => (i * HALF) / nx);
  const w = H / 2 - tf;
  const ys = [-H / 2, ...Array.from({ length: ny + 1 }, (_, j) => -w + (2 * w * j) / ny), H / 2];
  const my = ys.length - 1;
  // 番号は、辺の真ん中も入れた格子で付ける(1次では使わない所を止めておく)
  const step = q8 ? 2 : 1;
  const [GX, GY] = [nx * step + 1, my * step + 1];
  const id = (i: number, j: number) => i * GY + j;
  const n = 2 * GX * GY;
  const half = 2 * (step * GY + step) + 1;
  const W = half + 1;
  const K = new Float64Array(n * W);
  const F = new Float64Array(n);
  const used = new Uint8Array(GX * GY);
  const nodesOf = (i: number, j: number) => NODE.slice(0, q8 ? 8 : 4).map(([a, b]) => id(step * i + ((a + 1) * step) / 2, step * j + ((b + 1) * step) / 2));
  for (let j = 0; j < my; j++) {
    const web = j > 0 && j < my - 1;
    const [a, b] = [xs[1], ys[j + 1] - ys[j]];
    const Ke = stiff(order, a, b, web ? tw : B);
    for (let i = 0; i < nx; i++) {
      const nd = nodesOf(i, j);
      nd.forEach((k) => (used[k] = 1));
      const dof = nd.flatMap((k) => [2 * k, 2 * k + 1]);
      dof.forEach((r, p) => dof.forEach((s, q) => s >= r && (K[r * W + s - r] += Ke[p][q])));
      // 荷重: 真ん中の長さ 300 mm(片側 150)に、立った板の高さで一様に
      const from = Math.max(xs[i], HALF - 150);
      if (web && !tilt && from < xs[i + 1])
        for (const [r, wr] of GP.q8)
          for (const [s, ws] of GP.q8) {
            const x = from + ((xs[i + 1] - from) * (1 + r)) / 2;
            const N = shape(q8, (2 * (x - xs[i])) / a - 1, s);
            const f = (((P / 2) * (xs[i + 1] - from)) / 150) * (b / (2 * w)) * ((wr * ws) / 4);
            nd.forEach((k, m) => (F[2 * k + 1] -= f * N[m][0]));
          }
    }
  }
  const K0 = K.slice();
  const fix: number[] = [];
  used.forEach((u, k) => !u && fix.push(2 * k, 2 * k + 1));
  const F0 = F.slice();
  const given = new Map<number, number>();
  const yOf = (j: number) => (q8 ? (ys[Math.floor(j / 2)] + ys[Math.ceil(j / 2)]) / 2 : ys[j]);
  for (let j = 0; j < GY; j++) {
    fix.push(2 * id(0, j), 2 * id(GX - 1, j));
    if (tilt) {
      given.set(2 * id(0, j), tilt * yOf(j));
      given.set(2 * id(GX - 1, j), -tilt * yOf(j));
    } else fix.push(2 * id(0, j) + 1);
  }
  if (tilt) fix.push(1); // 縦は、左下の1点だけを止める
  for (const [d, v] of given)
    for (let k = Math.max(0, d - half); k <= Math.min(n - 1, d + half); k++) F[k] -= (k < d ? K0[k * W + d - k] : K0[d * W + k - d]) * v;
  for (const d of new Set(fix)) {
    for (let j = 1; j <= half; j++) {
      if (d + j < n) K[d * W + j] = 0;
      if (d >= j) K[(d - j) * W + j] = 0;
    }
    K[d * W] = 1;
    F[d] = given.get(d) ?? 0;
  }
  const u = solveBandedSym(K, F, n, half, W);
  let reaction = 0;
  for (let j = 0; j < GY; j++) {
    if (!used[id(0, j)]) continue;
    const d = 2 * id(0, j) + (tilt ? 0 : 1);
    let s = -F0[d];
    for (let k = Math.max(0, d - half); k <= Math.min(n - 1, d + half); k++) s += (k < d ? K0[k * W + d - k] : K0[d * W + k - d]) * u[k];
    reaction += tilt ? s * yOf(j) : s;
  }
  const disp = (x: number, y: number): [number, number] => {
    const i = Math.max(0, Math.min(nx - 1, Math.floor((x / HALF) * nx)));
    let j = 0;
    while (j < my - 1 && y > ys[j + 1]) j++;
    const N = shape(q8, (2 * (x - xs[i])) / xs[1] - 1, (2 * (y - ys[j])) / (ys[j + 1] - ys[j]) - 1);
    const out: [number, number] = [0, 0];
    nodesOf(i, j).forEach((k, m) => {
      out[0] += N[m][0] * u[2 * k];
      out[1] += N[m][0] * u[2 * k + 1];
    });
    return out;
  };
  // 全長の節点の数: 真ん中の列は両側で共有
  let [all, mid] = [0, 0];
  used.forEach((v, k) => v && (all++, k >= id(GX - 1, 0) && mid++));
  return { order, nx, ny, xs, ys, mid: -disp(HALF, 0)[1], nodes: 2 * all - mid, reaction, disp };
}

/** 切る数の段(片側) */
export const NXS = [2, 4, 8, 16] as const;
/** 細かく切った答え(mm)。2次の要素で、片側 24 個・高さ 6 個に切ったとき */
export const TRUE_MID = 3.246;
/** たわみが細かい答えの 3% 以内に入る、いちばん少ない切り方 */
export function enough(o: Order) {
  let n = 1;
  while (n < 40 && girder(n, o).mid < TRUE_MID * 0.97) n++;
  return girder(n, o);
}
/** 半径 20 の丸みのある隅の応力(細い方の平均の何倍か)。[丸みを分ける数, 値]。要素は毎回およそ半分 */
export const ROUND: [number, number][] = [[2, 1.976], [4, 2.272], [8, 2.433], [16, 2.493]];
/** 段のある板(上半分)を、どこも 2.5 mm に切ったときの節点の数 */
export const FINE = 81 * 81 + 80 * 41;
/** 丸みを 32 個・64 個に分けたとき */
export const [ROUND_32, ROUND_64] = [2.486, 2.474];
