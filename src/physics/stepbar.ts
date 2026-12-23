/**
 * 幅が急に変わる板(段付きの板)の引っ張り。平面応力・4節点の四角形要素(2×2 の積分点)で、上半分を解く。
 * x < 0 は半分の幅 D、x > 0 は半分の幅 d。段の隅は、半径 r の丸み(r = 0 なら直角)。単位は mm・N/mm²。
 * 右の端を応力 1 で引く。左の端は横に、下の端(真ん中の線)は縦に動かない。
 */
import { solveBandedSym } from './strip2d.ts';

export const STEP = { D: 200, d: 100, L: 200 };
const G = 1 / Math.sqrt(3);
const GP = [[-G, -G], [G, -G], [G, G], [-G, G]];
const CN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

function solve(xs: number[], n1: number, ys: (x: number, i: number) => number[], NU = 0.3) {
  const ny = ys(xs[0], 0).length;
  const id = (i: number, j: number) => i * ny + j;
  const cols = xs.map((x, i) => ys(x, i));
  const n = xs.length * ny * 2;
  const half = 2 * ny + 3;
  const w = half + 1;
  const K = new Float64Array(n * w);
  const F = new Float64Array(n);
  const c = 1 / (1 - NU * NU);
  const D = [[c, c * NU, 0], [c * NU, c, 0], [0, 0, (c * (1 - NU)) / 2]];
  const used = new Uint8Array(xs.length * ny);
  const B = (nd: number[][], xi: number, et: number) => {
    const dN = CN.map(([a, b]) => [(a * (1 + b * et)) / 4, (b * (1 + a * xi)) / 4]);
    const J = [0, 0, 0, 0];
    nd.forEach(([x, y], k) => {
      J[0] += dN[k][0] * x;
      J[1] += dN[k][0] * y;
      J[2] += dN[k][1] * x;
      J[3] += dN[k][1] * y;
    });
    const det = J[0] * J[3] - J[1] * J[2];
    const g = dN.map(([a, b]) => [(J[3] * a - J[1] * b) / det, (-J[2] * a + J[0] * b) / det]);
    return { det, g };
  };
  const els: number[][] = [];
  for (let i = 0; i + 1 < xs.length; i++)
    for (let j = 0; j + 1 < ny; j++) {
      if (xs[i] >= 0 && j >= n1) continue;
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      els.push(q.map(([a, b]) => id(a, b)));
      const nd = q.map(([a, b]) => [xs[a], cols[a][b]]);
      const dof = q.flatMap(([a, b]) => [2 * id(a, b), 2 * id(a, b) + 1]);
      q.forEach(([a, b]) => (used[id(a, b)] = 1));
      for (const [xi, et] of GP) {
        const { det, g } = B(nd, xi, et);
        const b3 = [g.flatMap(([a]) => [a, 0]), g.flatMap(([, b]) => [0, b]), g.flatMap(([a, b]) => [b, a])];
        for (let r = 0; r < 8; r++)
          for (let s = 0; s < 8; s++) {
            if (dof[s] < dof[r]) continue;
            let v = 0;
            for (let p = 0; p < 3; p++) for (let t = 0; t < 3; t++) v += b3[p][r] * D[p][t] * b3[t][s];
            K[dof[r] * w + dof[s] - dof[r]] += v * det;
          }
      }
    }
  const last = xs.length - 1;
  for (let j = 0; j < n1; j++) {
    const l = cols[last][j + 1] - cols[last][j];
    F[2 * id(last, j)] += l / 2;
    F[2 * id(last, j + 1)] += l / 2;
  }
  const fix: number[] = [];
  for (let k = 0; k < used.length; k++) if (!used[k]) fix.push(2 * k, 2 * k + 1);
  for (let j = 0; j < ny; j++) fix.push(2 * id(0, j));
  for (let i = 0; i < xs.length; i++) fix.push(2 * id(i, 0) + 1);
  for (const d of new Set(fix)) {
    for (let j = 1; j <= half; j++) {
      if (d + j < n) K[d * w + j] = 0;
      if (d - j >= 0) K[(d - j) * w + j] = 0;
    }
    K[d * w] = 1;
    F[d] = 0;
  }
  const u = solveBandedSym(K, F, n, half, w);
  /** 節点の、いちばん大きい引っ張りの応力(要素の角で出して平均) */
  const sum = new Float64Array(used.length * 3);
  const cnt = new Float64Array(used.length);
  const xy = (k: number) => [xs[Math.floor(k / ny)], cols[Math.floor(k / ny)][k % ny]];
  for (const e of els) {
    const nd = e.map(xy);
    // 積分点の応力を、角へ外挿
    const gs = GP.map(([xi, et]) => {
      const { g } = B(nd, xi, et);
      const ep = [0, 0, 0];
      e.forEach((k, m) => {
        ep[0] += g[m][0] * u[2 * k];
        ep[1] += g[m][1] * u[2 * k + 1];
        ep[2] += g[m][1] * u[2 * k] + g[m][0] * u[2 * k + 1];
      });
      return D.map((r) => r[0] * ep[0] + r[1] * ep[1] + r[2] * ep[2]);
    });
    e.forEach((k, m) => {
      const [a, b] = CN[m];
      GP.forEach((_, q) => {
        const N = ((1 + CN[q][0] * a * Math.sqrt(3)) * (1 + CN[q][1] * b * Math.sqrt(3))) / 4;
        for (let t = 0; t < 3; t++) sum[3 * k + t] += N * gs[q][t];
      });
      cnt[k]++;
    });
  }
  const s1 = (k: number) => {
    const [a, b, t] = [0, 1, 2].map((q) => sum[3 * k + q] / Math.max(1, cnt[k]));
    return (a + b) / 2 + Math.hypot((a - b) / 2, t);
  };
  let peak = 0;
  for (let k = 0; k < used.length; k++) if (used[k]) peak = Math.max(peak, s1(k));
  return { peak, s1, id, xs, cols, ny, n1, u, used };
}

/** 直角の隅。要素はどこも h の正方形。隅の節点の応力(細い方の平均を 1) */
export function stepCorner(h: number) {
  const { D, d, L } = STEP;
  const xs: number[] = [];
  for (let x = -L; x <= L + 1e-9; x += h) xs.push(Math.abs(x) < 1e-9 ? 0 : x);
  const ys: number[] = [];
  for (let y = 0; y <= D + 1e-9; y += h) ys.push(y);
  const n1 = Math.round(d / h);
  const r = solve(xs, n1, () => ys);
  return { ...r, corner: r.s1(r.id(xs.indexOf(0), n1)) };
}
/** 半径 r の丸みのある隅。m = 丸みを分ける数 */
export function stepFillet(r: number, m = 14) {
  const { D, d, L } = STEP;
  // 横の区切り: 丸みは角度で等分、その外は少しずつ粗く
  const grow = (from: number, to: number, first: number) => {
    const out: number[] = [];
    let s = first;
    let x = from;
    while (x + s * 1.6 < to) out.push((x += s)), (s = Math.min(s * 1.35, 25));
    out.push(to);
    return out;
  };
  const step = (r * Math.PI) / 2 / m;
  const arc = Array.from({ length: m + 1 }, (_, i) => r * (1 - Math.cos((Math.PI / 2) * (i / m))));
  const xs = [...grow(0, L, step).map((x) => -x).reverse(), ...arc, ...grow(r, L, step)];
  const top = (x: number) => (x <= 0 ? d + r : x >= r ? d : d + r - Math.sqrt(Math.max(0, r * r - (x - r) ** 2)));
  // 縦の区切り: 隅に近いほど細かい
  const low = [0, ...grow(0, 1, step / d).map((t) => t)].map((t) => 1 - t).reverse();
  const up = [...grow(0, D - d - r, step * 1.2)];
  const n1 = low.length - 1;
  return solve(xs, n1, (x) => [...low.map((t) => t * top(x)), ...up.map((y) => top(Math.min(0, x)) + y)]);
}
