/**
 * 地盤の層の上の帯状の基礎(04章「地盤の切り出しの範囲」)。平面ひずみ・4節点の四角形要素(2×2 の積分点)・線形弾性。
 *
 * 形: 厚さ H の地盤の層。左右対称なので右半分 x ∈ [0, L] だけを解く(y は上向き、地表 y = 0、底面 y = −H)。
 *  - x = 0 は対称の線: 横に動かない。
 *  - 底面 y = −H は硬い層: 動かない。
 *  - 右の側面 x = L は人工の境界: 'roller' = 横だけ止める / 'fixed' = 横も縦も止める。
 *  - 基礎: 地表の x ∈ [0, b] に一様な圧力 q(下向き)。
 * 要素は x 方向に L/nx、y 方向に H/ny の一様な格子(L を広げるときは nx を L に比例させ、基礎の近くの細かさを保つ)。
 * 単位は自由(長さ m・力 kN なら、圧力 kN/m²、沈下 m)。答えは奥行き 1 あたり。
 */

export interface StripOpt {
  H: number;
  L: number;
  b: number;
  q: number;
  E: number;
  nu: number;
  nx: number;
  ny: number;
  side: 'roller' | 'fixed';
}

const G = 1 / Math.sqrt(3);
const GP: [number, number][] = [
  [-G, -G],
  [G, -G],
  [G, G],
  [-G, G],
];

export function solveStrip(o: StripOpt) {
  const { H, L, b, q, E, nu, nx, ny } = o;
  const dx = L / nx;
  const dy = H / ny;
  const nyn = ny + 1;
  // 節点の番号: 列ごと(x の順)に、下から上へ。帯の幅を小さくするため
  const id = (i: number, j: number) => i * nyn + j;
  const nNodes = (nx + 1) * nyn;
  const n = nNodes * 2;
  const xAt = (i: number) => i * dx;
  const yAt = (j: number) => -H + j * dy;
  const c = E / ((1 + nu) * (1 - 2 * nu));
  const D = [c * (1 - nu), c * nu, 0, c * nu, c * (1 - nu), 0, 0, 0, (c * (1 - 2 * nu)) / 2];
  // 長方形の要素の剛性(どの要素も同じ形)と、積分点の B
  const Bs: Float64Array[] = [];
  const ke = new Float64Array(64);
  const corners: [number, number][] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const detJ = (dx / 2) * (dy / 2);
  for (const [xi, eta] of GP) {
    const B = new Float64Array(24);
    corners.forEach(([cx, cy], k) => {
      const dNdx = ((cx * (1 + cy * eta)) / 4) * (2 / dx);
      const dNdy = ((cy * (1 + cx * xi)) / 4) * (2 / dy);
      B[0 * 8 + 2 * k] = dNdx;
      B[1 * 8 + 2 * k + 1] = dNdy;
      B[2 * 8 + 2 * k] = dNdy;
      B[2 * 8 + 2 * k + 1] = dNdx;
    });
    Bs.push(B);
    for (let r = 0; r < 8; r++)
      for (let s = 0; s < 8; s++) {
        let v = 0;
        for (let a = 0; a < 3; a++) for (let bb = 0; bb < 3; bb++) v += B[a * 8 + r] * D[a * 3 + bb] * B[bb * 8 + s];
        ke[r * 8 + s] += v * detJ;
      }
  }
  const half = 2 * (nyn + 1) + 1;
  const w = half + 1;
  const K = new Float64Array(n * w);
  const F = new Float64Array(n);
  const elemNodes = (i: number, j: number) => [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const nd = elemNodes(i, j);
      for (let r = 0; r < 8; r++) {
        const gr = 2 * nd[r >> 1] + (r & 1);
        for (let s = 0; s < 8; s++) {
          const gs = 2 * nd[s >> 1] + (s & 1);
          if (gs >= gr) K[gr * w + (gs - gr)] += ke[r * 8 + s];
        }
      }
    }
  // 荷重: 地表の [0, b] に下向きの圧力 q。要素の辺の長さの半分ずつを両端の節点へ
  for (let i = 0; i < nx; i++) {
    const x0 = xAt(i);
    const x1 = xAt(i + 1);
    const len = Math.max(0, Math.min(x1, b) - x0);
    if (len <= 0) continue;
    // 辺の一部だけに載る場合も、線形の形関数で分ける
    const xa = x0;
    const xb = x0 + len;
    const f0 = (q * (xb - xa) * (1 - ((xa + xb) / 2 - x0) / dx));
    const f1 = q * (xb - xa) - f0;
    F[2 * id(i, ny) + 1] -= f0;
    F[2 * id(i + 1, ny) + 1] -= f1;
  }
  // 支え
  const fixed = new Set<number>();
  for (let j = 0; j <= ny; j++) {
    fixed.add(2 * id(0, j));
    fixed.add(2 * id(nx, j));
    if (o.side === 'fixed') fixed.add(2 * id(nx, j) + 1);
  }
  for (let i = 0; i <= nx; i++) {
    fixed.add(2 * id(i, 0));
    fixed.add(2 * id(i, 0) + 1);
  }
  for (const d of fixed) {
    for (let j = d; j <= Math.min(n - 1, d + half); j++) K[d * w + (j - d)] = 0;
    for (let i = Math.max(0, d - half); i < d; i++) K[i * w + (d - i)] = 0;
    K[d * w] = 1;
    F[d] = 0;
  }
  const u = solveBandedSym(K, F, n, half, w);
  const uy = (i: number, j: number) => u[2 * id(i, j) + 1];
  const ib = Math.round(b / dx);
  /** 深さ depth の、x の所の σy(圧縮が負)。その点を含む要素の積分点の平均 */
  const sigmaYAt = (x: number, depth: number) => {
    const i = Math.min(nx - 1, Math.max(0, Math.floor(x / dx)));
    const j = Math.min(ny - 1, Math.max(0, Math.floor((H - depth) / dy)));
    const nd = elemNodes(i, j);
    const ue = nd.flatMap((v) => [u[2 * v], u[2 * v + 1]]);
    let sy = 0;
    for (const B of Bs) {
      const e = [0, 1, 2].map((r) => {
        let s = 0;
        for (let k = 0; k < 8; k++) s += B[r * 8 + k] * ue[k];
        return s;
      });
      sy += D[3] * e[0] + D[4] * e[1] + D[5] * e[2];
    }
    return sy / 4;
  };
  return {
    /** 基礎の真ん中の沈下(下向きを正) */
    settleCenter: -uy(0, ny),
    /** 基礎の端の沈下 */
    settleEdge: -uy(Math.min(nx, ib), ny),
    /** 地表の沈下の分布 [x, 沈下] */
    surface: Array.from({ length: nx + 1 }, (_, i) => [xAt(i), -uy(i, ny)] as [number, number]),
    sigmaYAt,
    nx,
    ny,
    dx,
    dy,
    /** 節点の変位(絵に使う) */
    disp: (i: number, j: number) => [u[2 * id(i, j)], u[2 * id(i, j) + 1]] as [number, number],
    yAt,
  };
}

/** 帯の形の対称な行列の連立一次方程式(上三角の帯を行ごとに持つ)。ガウスの消去 */
export function solveBandedSym(K: Float64Array, F: Float64Array, n: number, half: number, w: number) {
  const at = (i: number, j: number) => i * w + (j - i);
  const x = Float64Array.from(F);
  for (let k = 0; k < n; k++) {
    const p = K[at(k, k)];
    for (let i = k + 1; i <= Math.min(n - 1, k + half); i++) {
      const f = K[at(k, i)] / p;
      if (f === 0) continue;
      for (let j = i; j <= Math.min(n - 1, k + half); j++) K[at(i, j)] -= f * K[at(k, j)];
      x[i] -= f * x[k];
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = x[i];
    for (let j = i + 1; j <= Math.min(n - 1, i + half); j++) s -= K[at(i, j)] * x[j];
    x[i] = s / K[at(i, i)];
  }
  return x;
}
