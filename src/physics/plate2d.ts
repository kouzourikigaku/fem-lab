/**
 * 穴のあいた板を引っ張る問題を、本物の FEM(平面応力・4節点の四角形要素)で解く。
 *
 * 形: 幅 W = 2H、長さ 2Lx の板の真ん中に、半径 a の丸い穴。上下・左右に対称なので、右上の 4分の1 だけを解く。
 *  - 4分の1 の左端(x = 0)は左右の対称の線: 横(x)に動かない。下端(y = 0)は上下の対称の線: 縦(y)に動かない。
 *  - 荷重のケース: 'x' = 右端(x = Lx)を一様な応力 σ で引く(映像の本題)、'y' = 上端(y = H)を一様な応力 σ で引く(足し合わせの例)。
 * 長さの単位は H = 1。応力は引く応力 σ を 1 とした比で返す(線形なので、何 N/mm² で引いても比は同じ)。
 *
 * 要素分割: 穴のまわり(正方形 [0,H]×[0,H])は、穴から放射状に伸びる線と同心の線でつくる(穴に近いほど細かい)。
 * その右(x = H〜Lx)は格子。m を大きくするほど細かい。
 */

export interface PlateMesh {
  m: number;
  H: number;
  Lx: number;
  a: number;
  x: Float64Array;
  y: Float64Array;
  /** 要素の4節点(反時計回り)。4つずつ並ぶ */
  quads: Int32Array;
  nNodes: number;
  nElems: number;
  /** 穴の縁の、引く向きと直角の点 (0, a): 応力がいちばん大きくなる所 */
  peakNode: number;
  /** 穴の縁の、引く向きの点 (a, 0) */
  sideNode: number;
  fixX: number[];
  fixY: number[];
  /** 右端(x = Lx)の辺、上端(y = H)の辺。[節点, 節点] */
  rightEdges: [number, number][];
  topEdges: [number, number][];
}

/** m: 細かさ(2〜)。dOverW: 穴の直径 ÷ 板の幅。lenOverW: 板の長さ ÷ 幅 */
export function meshPlate(m: number, dOverW = 0.2, lenOverW = 1.25): PlateMesh {
  const H = 1;
  const a = dOverW * H; // d/W = 2a / 2H
  const Lx = lenOverW * 2 * H;
  const nB = Math.max(1, Math.round(((m * (Lx - H)) / H) * 0.75));
  const xs: number[] = [];
  const ys: number[] = [];
  const idA: number[][] = [];
  const idB: number[][] = [];
  const add = (x: number, y: number) => {
    xs.push(x);
    ys.push(y);
    return xs.length - 1;
  };
  const ptA = (j: number, i: number): [number, number] => {
    const th = (j / (2 * m)) * (Math.PI / 2);
    const c = Math.cos(th);
    const s = Math.sin(th);
    // 放射状の線が正方形の外周と交わる点
    const [ox, oy] = th <= Math.PI / 4 + 1e-12 ? [H, H * Math.tan(th)] : [H / Math.tan(th), H];
    const t = (i / m) ** 1.45; // 穴に近いほど細かく
    return [a * c + (ox - a * c) * t, a * s + (oy - a * s) * t];
  };
  const xB = (c: number) => H + (Lx - H) * (c / nB) ** 1.3;
  // 節点の番号は「行」ごとに続けて振る(帯幅を小さくして速く解くため)。
  // 行 j(0〜m)= 穴のまわりの放射状の線 j と、その先の格子の行 j。行 j(m+1〜2m)= 穴のまわりだけ
  for (let j = 0; j <= 2 * m; j++) {
    idA[j] = [];
    for (let i = 0; i <= m; i++) idA[j][i] = add(...ptA(j, i));
    if (j <= m) {
      idB[j] = [idA[j][m]];
      const yj = ys[idA[j][m]];
      for (let c = 1; c <= nB; c++) idB[j][c] = add(xB(c), yj);
    }
  }
  const q: number[] = [];
  for (let j = 0; j < 2 * m; j++) for (let i = 0; i < m; i++) q.push(idA[j][i], idA[j][i + 1], idA[j + 1][i + 1], idA[j + 1][i]);
  for (let j = 0; j < m; j++) for (let c = 0; c < nB; c++) q.push(idB[j][c], idB[j][c + 1], idB[j + 1][c + 1], idB[j + 1][c]);
  const fixX = idA[2 * m].slice();
  const fixY = [...idA[0], ...idB[0].slice(1)];
  const rightEdges: [number, number][] = [];
  for (let j = 0; j < m; j++) rightEdges.push([idB[j][nB], idB[j + 1][nB]]);
  const topEdges: [number, number][] = [];
  for (let j = m; j < 2 * m; j++) topEdges.push([idA[j][m], idA[j + 1][m]]);
  for (let c = 0; c < nB; c++) topEdges.push([idB[m][c], idB[m][c + 1]]);
  return {
    m,
    H,
    Lx,
    a,
    x: Float64Array.from(xs),
    y: Float64Array.from(ys),
    quads: Int32Array.from(q),
    nNodes: xs.length,
    nElems: q.length / 4,
    peakNode: idA[2 * m][0],
    sideNode: idA[0][0],
    fixX,
    fixY,
    rightEdges,
    topEdges,
  };
}

export interface PlateResult {
  ux: Float64Array;
  uy: Float64Array;
  /** 節点の応力(まわりの要素から外挿して平均)。引く応力 σ を 1 とした比 */
  sx: Float64Array;
  sy: Float64Array;
  txy: Float64Array;
  /** 穴の縁 (0, a) の σx(= 応力集中の倍率。板の幅全体で割った平均の応力に対して) */
  peak: number;
  /** 未知数の数(節点 × 2) */
  dof: number;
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

/** 4節点の四角形要素の剛性(8×8)。D は平面応力の弾性の表 */
function quadStiffness(px: number[], py: number[], D: number[]): { k: Float64Array; B: Float64Array[] } {
  const k = new Float64Array(64);
  const Bs: Float64Array[] = [];
  for (const [xi, eta] of GP) {
    const dN = [
      [-(1 - eta) / 4, (1 - eta) / 4, (1 + eta) / 4, -(1 + eta) / 4],
      [-(1 - xi) / 4, -(1 + xi) / 4, (1 + xi) / 4, (1 - xi) / 4],
    ];
    let j11 = 0,
      j12 = 0,
      j21 = 0,
      j22 = 0;
    for (let n = 0; n < 4; n++) {
      j11 += dN[0][n] * px[n];
      j12 += dN[0][n] * py[n];
      j21 += dN[1][n] * px[n];
      j22 += dN[1][n] * py[n];
    }
    const det = j11 * j22 - j12 * j21;
    const B = new Float64Array(24); // 3 × 8
    for (let n = 0; n < 4; n++) {
      const dx = (j22 * dN[0][n] - j12 * dN[1][n]) / det;
      const dy = (-j21 * dN[0][n] + j11 * dN[1][n]) / det;
      B[0 * 8 + 2 * n] = dx;
      B[1 * 8 + 2 * n + 1] = dy;
      B[2 * 8 + 2 * n] = dy;
      B[2 * 8 + 2 * n + 1] = dx;
    }
    Bs.push(B);
    // k += Bᵀ D B × det(重みは 1)
    const DB = new Float64Array(24);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) DB[r * 8 + c] = D[r * 3] * B[c] + D[r * 3 + 1] * B[8 + c] + D[r * 3 + 2] * B[16 + c];
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) k[r * 8 + c] += (B[r] * DB[c] + B[8 + r] * DB[8 + c] + B[16 + r] * DB[16 + c]) * det;
  }
  return { k, B: Bs };
}

/** 帯行列のコレスキー分解で K u = F を解く(K は対称・正定値)。half = 半帯幅 */
function solveBanded(K: Float64Array, F: Float64Array, n: number, half: number): Float64Array {
  const w = half + 1;
  const at = (i: number, j: number) => i * w + (j - i);
  for (let i = 0; i < n; i++) {
    const jEnd = Math.min(n - 1, i + half);
    for (let j = i; j <= jEnd; j++) {
      let s = K[at(i, j)];
      for (let k = Math.max(0, j - half); k < i; k++) s -= K[at(k, i)] * K[at(k, j)];
      K[at(i, j)] = j === i ? Math.sqrt(s) : s / K[at(i, i)];
    }
  }
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = F[i];
    for (let k = Math.max(0, i - half); k < i; k++) s -= K[at(k, i)] * y[k];
    y[i] = s / K[at(i, i)];
  }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j <= Math.min(n - 1, i + half); j++) s -= K[at(i, j)] * x[j];
    x[i] = s / K[at(i, i)];
  }
  return x;
}

/** 組み立て: 帯の形の K(支えを入れた後)と荷重 F、応力を出すための表 */
export function assemblePlate(mesh: PlateMesh, dir: 'x' | 'y' = 'x', E = 205000, nu = 0.3) {
  const n = mesh.nNodes * 2;
  const c = E / (1 - nu * nu);
  const D = [c, c * nu, 0, c * nu, c, 0, 0, 0, (c * (1 - nu)) / 2];
  // 半帯幅
  let half = 0;
  for (let e = 0; e < mesh.nElems; e++) {
    let lo = Infinity,
      hi = -Infinity;
    for (let k = 0; k < 4; k++) {
      const v = mesh.quads[e * 4 + k];
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    half = Math.max(half, 2 * (hi - lo) + 1);
  }
  const w = half + 1;
  const K = new Float64Array(n * w);
  const Bs: Float64Array[][] = [];
  for (let e = 0; e < mesh.nElems; e++) {
    const nd = [0, 1, 2, 3].map((k) => mesh.quads[e * 4 + k]);
    const { k, B } = quadStiffness(
      nd.map((v) => mesh.x[v]),
      nd.map((v) => mesh.y[v]),
      D,
    );
    Bs.push(B);
    for (let r = 0; r < 8; r++) {
      const gr = 2 * nd[r >> 1] + (r & 1);
      for (let s = 0; s < 8; s++) {
        const gs = 2 * nd[s >> 1] + (s & 1);
        if (gs >= gr) K[gr * w + (gs - gr)] += k[r * 8 + s];
      }
    }
  }
  // 荷重: 辺に一様な応力 1(厚さ 1)。辺の長さの半分ずつを両端の節点へ
  const F = new Float64Array(n);
  const edges = dir === 'x' ? mesh.rightEdges : mesh.topEdges;
  for (const [p, q] of edges) {
    const len = Math.hypot(mesh.x[q] - mesh.x[p], mesh.y[q] - mesh.y[p]);
    const o = dir === 'x' ? 0 : 1;
    F[2 * p + o] += len / 2;
    F[2 * q + o] += len / 2;
  }
  // 支え(対称の線): その自由度の行と列を消して、対角を 1 に
  const fixed = [...mesh.fixX.map((v) => 2 * v), ...mesh.fixY.map((v) => 2 * v + 1)];
  for (const d of fixed) {
    for (let j = d; j <= Math.min(n - 1, d + half); j++) K[d * w + (j - d)] = 0;
    for (let i = Math.max(0, d - half); i < d; i++) K[i * w + (d - i)] = 0;
    K[d * w] = 1;
    F[d] = 0;
  }
  return { n, half, w, K, F, D, Bs };
}

type Assembled = ReturnType<typeof assemblePlate>;

/** 変位から、節点の応力(積分点で求め、要素の角へ外挿し、節点ごとに平均) */
export function stressOf(mesh: PlateMesh, A: Assembled, ux: Float64Array, uy: Float64Array) {
  const { D, Bs } = A;
  const sx = new Float64Array(mesh.nNodes);
  const sy = new Float64Array(mesh.nNodes);
  const txy = new Float64Array(mesh.nNodes);
  const cnt = new Float64Array(mesh.nNodes);
  const S3 = Math.sqrt(3);
  for (let e = 0; e < mesh.nElems; e++) {
    const nd = [0, 1, 2, 3].map((k) => mesh.quads[e * 4 + k]);
    const ue = nd.flatMap((v) => [ux[v], uy[v]]);
    const gs = Bs[e].map((B) => {
      const eps = [0, 1, 2].map((r) => {
        let s = 0;
        for (let k = 0; k < 8; k++) s += B[r * 8 + k] * ue[k];
        return s;
      });
      return [0, 1, 2].map((r) => D[r * 3] * eps[0] + D[r * 3 + 1] * eps[1] + D[r * 3 + 2] * eps[2]);
    });
    for (let k = 0; k < 4; k++) {
      const [cx, cy] = CORNER[k];
      const s = cx * S3;
      const t = cy * S3;
      let a0 = 0,
        a1 = 0,
        a2 = 0;
      for (let g = 0; g < 4; g++) {
        const [gx, gy] = CORNER[g];
        const N = ((1 + gx * s) * (1 + gy * t)) / 4;
        a0 += N * gs[g][0];
        a1 += N * gs[g][1];
        a2 += N * gs[g][2];
      }
      const v = nd[k];
      sx[v] += a0;
      sy[v] += a1;
      txy[v] += a2;
      cnt[v] += 1;
    }
  }
  for (let i = 0; i < mesh.nNodes; i++) {
    sx[i] /= cnt[i];
    sy[i] /= cnt[i];
    txy[i] /= cnt[i];
  }
  return { sx, sy, txy };
}

/**
 * 解く。dir: 引く向き('x' = 左右に引く、'y' = 上下に引く)。
 * E と ν は鋼(応力の比は E によらない。変位は 引く応力 1 N/mm²・H = 1 mm あたりの値)。
 */
export function solvePlate(mesh: PlateMesh, dir: 'x' | 'y' = 'x', E = 205000, nu = 0.3): PlateResult {
  const A = assemblePlate(mesh, dir, E, nu);
  const u = solveBanded(A.K.slice(), A.F, A.n, A.half);
  const ux = new Float64Array(mesh.nNodes);
  const uy = new Float64Array(mesh.nNodes);
  for (let i = 0; i < mesh.nNodes; i++) {
    ux[i] = u[2 * i];
    uy[i] = u[2 * i + 1];
  }
  const { sx, sy, txy } = stressOf(mesh, A, ux, uy);
  return { ux, uy, sx, sy, txy, peak: sx[mesh.peakNode], dof: A.n };
}

/**
 * 少しずつ釣り合わせる解き方(反復法。ガウス・ザイデル法に過緩和をかけたもの)。
 * 節点を1つずつ、まわりの節点を止めたまま、そこで釣り合う位置へ動かす。これを全部の節点で行うのが1巡。
 * 荷重のある右端から左へ順に回し、次の巡は逆向きに戻る(往復)。何巡もくり返すと、一度に解いた答えに行き着く。
 * 返すもの: 最初の数巡は節点 every 個ごと、その後は1巡ごとの変位の記録と、そのときの釣り合いの残り(荷重に対する割合)。
 */
export function relaxPlate(mesh: PlateMesh, opt: { omega?: number; detailSweeps?: number; every?: number; maxSweeps?: number; tol?: number } = {}) {
  const omega = opt.omega ?? 1.75;
  const detail = opt.detailSweeps ?? 2;
  const every = opt.every ?? 6;
  const maxS = opt.maxSweeps ?? 600;
  const tol = opt.tol ?? 2e-4;
  const A = assemblePlate(mesh, 'x');
  const { n, half, w, K, F } = A;
  const at = (i: number, j: number) => (j >= i ? K[i * w + (j - i)] : K[j * w + (i - j)]);
  // 右(荷重)から左へ並べた節点の順
  const order = [...Array(mesh.nNodes).keys()].sort((a, b) => mesh.x[b] - mesh.x[a] || mesh.y[a] - mesh.y[b]);
  const u = new Float64Array(n);
  const fNorm = Math.hypot(...F);
  const residual = () => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      let r = F[i];
      for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) r -= at(i, j) * u[j];
      s += r * r;
    }
    return Math.sqrt(s) / fNorm;
  };
  const frames: { u: Float64Array; sweep: number; node: number; res: number }[] = [];
  const snap = (sweep: number, node: number, res: number) => frames.push({ u: u.slice(), sweep, node, res });
  snap(0, -1, 1);
  const relaxDof = (i: number) => {
    let r = F[i];
    for (let j = Math.max(0, i - half); j <= Math.min(n - 1, i + half); j++) if (j !== i) r -= at(i, j) * u[j];
    const target = r / at(i, i);
    u[i] += omega * (target - u[i]);
  };
  let sweeps = 0;
  for (let s = 1; s <= maxS; s++) {
    const seq = s % 2 === 1 ? order : [...order].reverse();
    seq.forEach((v, k) => {
      relaxDof(2 * v);
      relaxDof(2 * v + 1);
      if (s <= detail && k % every === every - 1) snap(s, v, NaN);
    });
    const res = residual();
    sweeps = s;
    snap(s, -1, res);
    if (res < tol) break;
  }
  return { frames, sweeps, A, order };
}

/**
 * 答え合わせ用: 幅の限られた長い板の円孔の応力集中の近似式(Roark の式。板の幅全体で割った平均の応力に対する倍率に直したもの)。
 * もとの式は穴の位置の正味の断面の平均応力に対する倍率 Kn = 3.00 − 3.13r + 3.66r² − 1.53r³(r = d/W)。
 */
export function holeKtGross(dOverW: number): number {
  const r = dOverW;
  return (3 - 3.13 * r + 3.66 * r * r - 1.53 * r ** 3) / (1 - r);
}

/**
 * 力の通り道(いちばん引っ張られる向き = 第1主応力の向きをたどった線)。4分の1 の座標で返す。
 * 右端(遠く、一様に引かれている所)から等間隔に n 本出発し、左(対称の線 x = 0)まで、主応力の向きに沿って進む。
 * 遠くで等間隔の線は、同じ量の力を運ぶ目安になるので、線が混み合う所ほど応力が大きい(目で見るための近似)。
 * 節点の値は近い4節点の逆距離の重みで補間する。各点の変位 (ux, uy) も返す(変形した板に重ねるため)。
 */
export function flowLines(mesh: PlateMesh, res: PlateResult, n = 10, step = 0.01) {
  const N = mesh.nNodes;
  const near = (px: number, py: number) => {
    const best: [number, number][] = [];
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(mesh.x[i] - px, mesh.y[i] - py);
      if (best.length < 4 || d < best[best.length - 1][0]) {
        best.push([d, i]);
        best.sort((a, b) => a[0] - b[0]);
        if (best.length > 4) best.pop();
      }
    }
    let w = 0;
    const v = [0, 0, 0, 0, 0];
    for (const [d, i] of best) {
      const ww = 1 / (d * d + 1e-6);
      w += ww;
      v[0] += ww * res.sx[i];
      v[1] += ww * res.sy[i];
      v[2] += ww * res.txy[i];
      v[3] += ww * res.ux[i];
      v[4] += ww * res.uy[i];
    }
    return v.map((x) => x / w);
  };
  const lines: { x: number[]; y: number[]; ux: number[]; uy: number[] }[] = [];
  for (let k = 0; k < n; k++) {
    let x = mesh.Lx;
    let y = ((k + 0.5) / n) * mesh.H;
    let dx = -1;
    let dy = 0;
    const L = { x: [] as number[], y: [] as number[], ux: [] as number[], uy: [] as number[] };
    for (let s = 0; s < 2000; s++) {
      const [a, b, c, ux, uy] = near(x, y);
      L.x.push(x);
      L.y.push(y);
      L.ux.push(ux);
      L.uy.push(uy);
      if (x <= 0) break;
      const th = 0.5 * Math.atan2(2 * c, a - b);
      let ex = Math.cos(th);
      let ey = Math.sin(th);
      if (ex * dx + ey * dy < 0) {
        ex = -ex;
        ey = -ey;
      }
      dx = ex;
      dy = ey;
      x = Math.max(0, x + step * ex);
      y = Math.min(mesh.H, Math.max(0, y + step * ey));
      // 穴の中に入ったら、縁へ押し戻す
      const r = Math.hypot(x, y);
      if (r < mesh.a) {
        x = (x / r) * mesh.a;
        y = (y / r) * mesh.a;
      }
    }
    lines.push(L);
  }
  return lines;
}

/**
 * 積分点(要素の中の 2×2 の点)の位置と σx。FEM が応力を「直接」計算するのはこの点で、
 * 節点の値は、ここから要素の角へ外挿して、まわりの要素で平均したもの。
 */
export function gaussPoints(mesh: PlateMesh, res: PlateResult, E = 205000, nu = 0.3) {
  const A = assemblePlate(mesh, 'x', E, nu);
  const n = mesh.nElems * 4;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const sx = new Float64Array(n);
  for (let e = 0; e < mesh.nElems; e++) {
    const nd = [0, 1, 2, 3].map((k) => mesh.quads[e * 4 + k]);
    const ue = nd.flatMap((v) => [res.ux[v], res.uy[v]]);
    A.Bs[e].forEach((B, g) => {
      const eps = [0, 1, 2].map((r) => {
        let s = 0;
        for (let k = 0; k < 8; k++) s += B[r * 8 + k] * ue[k];
        return s;
      });
      const [xi, eta] = GP[g];
      let px = 0,
        py = 0;
      nd.forEach((v, k) => {
        const [cx, cy] = CORNER[k];
        const N = ((1 + cx * xi) * (1 + cy * eta)) / 4;
        px += N * mesh.x[v];
        py += N * mesh.y[v];
      });
      const i = e * 4 + g;
      x[i] = px;
      y[i] = py;
      sx[i] = A.D[0] * eps[0] + A.D[1] * eps[1] + A.D[2] * eps[2];
    });
  }
  return { x, y, sx };
}
