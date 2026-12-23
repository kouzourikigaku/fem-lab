/**
 * 同じ桁を、梁・シェル・ソリッドの3つの要素で解く。長さ mm・力 N・応力 N/mm²。
 * 桁は「はじめて」と同じ H-600×300×12×20、長さ 6 m、両端は断面ごと固定、真ん中の長さ 300 mm に合計 450 kN。
 * 左右と手前奥が対称なので 4 分の 1 だけを解く。x = 固定した端から(0〜3000)、y = 断面の真ん中から上、z = ウェブの真ん中から手前(0〜150)。
 */
export const GIRDER = { L: 6000, H: 600, B: 300, tw: 12, tf: 20, E: 205000, nu: 0.3, P: 450e3, patch: 300 };
const { L, H, B, tw, tf, E, nu, P, patch } = GIRDER;
const G = E / (2 * (1 + nu));
export const I_G = (B * H ** 3 - (B - tw) * (H - 2 * tf) ** 3) / 12;
export const AW = tw * (H - 2 * tf);

// ---------- 梁の要素(式がそのまま正解になる)
/** 固定した端から x の、曲げのたわみとせん断のたわみ(下が正)と曲げモーメント(下の縁が引っ張られる向きを正) */
export function beamAt(x: number) {
  const s = Math.min(x, L - x);
  const db = (P * s * s * (3 * L - 4 * s)) / (48 * E * I_G);
  const ds = (P * s) / (2 * G * AW);
  return { db, ds, M: (P * s) / 2 - (P * L) / 8 };
}
export const BEAM = { bend: beamAt(L / 2).db, shear: beamAt(L / 2).ds, sigma: ((P * L) / 8 / I_G) * (H / 2) };

// ---------- 帯の連立方程式(コレスキー分解)
class Band {
  a: Float64Array;
  n: number;
  b: number;
  constructor(n: number, b: number) {
    this.n = n;
    this.b = b;
    this.a = new Float64Array(n * (b + 1));
  }
  add(i: number, j: number, v: number) {
    if (j <= i) this.a[i * (this.b + 1) + j - i + this.b] += v;
  }
  factor() {
    const { a, n, b } = this;
    const w = b + 1;
    for (let i = 0; i < n; i++) {
      const ri = i * w + b - i;
      const lo = Math.max(0, i - b);
      for (let j = lo; j <= i; j++) {
        const rj = j * w + b - j;
        let s = a[ri + j];
        for (let k = Math.max(lo, j - b); k < j; k++) s -= a[ri + k] * a[rj + k];
        if (j < i) a[ri + j] = s / a[rj + j];
        else {
          if (s <= 0) throw new Error('支えが足りない');
          a[ri + i] = Math.sqrt(s);
        }
      }
    }
  }
  solve(f: Float64Array) {
    const { a, n, b } = this;
    const w = b + 1;
    const x = Float64Array.from(f);
    for (let i = 0; i < n; i++) {
      const ri = i * w + b - i;
      for (let k = Math.max(0, i - b); k < i; k++) x[i] -= a[ri + k] * x[k];
      x[i] /= a[ri + i];
    }
    for (let i = n - 1; i >= 0; i--) {
      const ri = i * w + b - i;
      x[i] /= a[ri + i];
      for (let k = Math.max(0, i - b); k < i; k++) x[k] -= a[ri + k] * x[i];
    }
    return x;
  }
}
/** 正方行列 K(n 個 + 内側 m 個)から、内側の分を消す */
function condense(K: number[][], n: number) {
  for (let p = K.length - 1; p >= n; p--)
    for (let i = 0; i < p; i++) {
      const f = K[i][p] / K[p][p];
      if (f) for (let j = 0; j < p; j++) K[i][j] -= f * K[p][j];
    }
  return K.slice(0, n).map((r) => r.slice(0, n));
}
const zeros = (n: number) => Array.from({ length: n }, () => new Array<number>(n).fill(0));
/** K += Bᵀ D B × w */
function addBDB(K: number[][], Bm: number[][], D: number[][], w: number) {
  const n = K.length;
  const DB = D.map((r) => Array.from({ length: n }, (_, j) => r.reduce((s, d, k) => s + d * Bm[k][j], 0)));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < D.length; k++) K[i][j] += Bm[k][i] * DB[k][j] * w;
}
const g = 1 / Math.sqrt(3);
const S4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
const ps = E / (1 - nu * nu);
const DM = [[ps, ps * nu, 0], [ps * nu, ps, 0], [0, 0, G]];

/** 面の中の動き(4節点 + 曲がるための内側の動き)。a×b の長方形、厚さ t。並びは [u1, v1, u2, v2, …] */
function membrane(a: number, b: number, t: number) {
  const K = zeros(12);
  for (const x of [-g, g])
    for (const y of [-g, g]) {
      const Bm = [0, 1, 2].map(() => new Array<number>(12).fill(0));
      S4.forEach(([sx, sy], i) => {
        const dx = (sx * (1 + sy * y)) / (2 * a);
        const dy = (sy * (1 + sx * x)) / (2 * b);
        Bm[0][2 * i] = dx;
        Bm[1][2 * i + 1] = dy;
        Bm[2][2 * i] = dy;
        Bm[2][2 * i + 1] = dx;
      });
      const [px, py] = [(-4 * x) / a, (-4 * y) / b];
      Bm[0][8] = px; Bm[2][9] = px; Bm[2][10] = py; Bm[1][11] = py;
      addBDB(K, Bm, DM, (t * a * b) / 4);
    }
  return condense(K, 8);
}
/** 板の曲げ(4節点、せん断は辺の真ん中で測る)。並びは [v1, φx1, φz1, …]。φ = v の傾き */
function plate(a: number, b: number, t: number) {
  const K = zeros(12);
  const c = t ** 3 / 12;
  const Db = DM.map((r) => r.map((d) => d * c));
  const Ds = [[(5 / 6) * G * t, 0], [0, (5 / 6) * G * t]];
  for (const x of [-g, g])
    for (const y of [-g, g]) {
      const Bb = [0, 1, 2].map(() => new Array<number>(12).fill(0));
      const Bs = [0, 1].map(() => new Array<number>(12).fill(0));
      S4.forEach(([sx, sy], i) => {
        const dx = (sx * (1 + sy * y)) / (2 * a);
        const dy = (sy * (1 + sx * x)) / (2 * b);
        Bb[0][3 * i + 1] = dx;
        Bb[1][3 * i + 2] = dy;
        Bb[2][3 * i + 1] = dy;
        Bb[2][3 * i + 2] = dx;
        // γx は x の向きに一定、γz は z の向きに一定
        Bs[0][3 * i] = dx;
        Bs[0][3 * i + 1] = -(1 + sy * y) / 4;
        Bs[1][3 * i] = dy;
        Bs[1][3 * i + 2] = -(1 + sx * x) / 4;
      });
      addBDB(K, Bb, Db, (a * b) / 4);
      addBDB(K, Bs, Ds, (a * b) / 4);
    }
  return K;
}
const S8 = [-1, 1].flatMap((z) => S4.map(([x, y]) => [x, y, z] as const));
const D6 = (() => {
  const l = (E * nu) / ((1 + nu) * (1 - 2 * nu));
  const D = zeros(6);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) D[i][j] = l + (i === j ? 2 * G : 0);
    D[i + 3][i + 3] = G;
  }
  return D;
})();
const rowsB = (n: number, d: (i: number) => [number, number, number]) => {
  const Bm = Array.from({ length: 6 }, () => new Array<number>(3 * n).fill(0));
  for (let i = 0; i < n; i++) {
    const [x, y, z] = d(i);
    Bm[0][3 * i] = x; Bm[1][3 * i + 1] = y; Bm[2][3 * i + 2] = z;
    Bm[3][3 * i] = y; Bm[3][3 * i + 1] = x;
    Bm[4][3 * i + 1] = z; Bm[4][3 * i + 2] = y;
    Bm[5][3 * i] = z; Bm[5][3 * i + 2] = x;
  }
  return Bm;
};
const dN8 = (i: number, a: number, b: number, c: number, x: number, y: number, z: number): [number, number, number] => {
  const [sx, sy, sz] = S8[i];
  return [(sx * (1 + sy * y) * (1 + sz * z)) / (4 * a), (sy * (1 + sx * x) * (1 + sz * z)) / (4 * b), (sz * (1 + sx * x) * (1 + sy * y)) / (4 * c)];
};
/** 立体の要素(8節点 + 曲がるための内側の動き)。a×b×c の直方体 */
function brick(a: number, b: number, c: number) {
  const K = zeros(33);
  for (const x of [-g, g]) for (const y of [-g, g]) for (const z of [-g, g])
    addBDB(K, rowsB(11, (i) => (i < 8 ? dN8(i, a, b, c, x, y, z) : i === 8 ? [(-4 * x) / a, 0, 0] : i === 9 ? [0, (-4 * y) / b, 0] : [0, 0, (-4 * z) / c])), D6, (a * b * c) / 8);
  return condense(K, 24);
}

// ---------- 分け方
const range = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
/** 長さの向き: 75 mm ごと。図に描く要素の線と同じ */
export const DX = 75;
export const XS = range(0, L / 2, L / 2 / DX);
const NX = XS.length;
/** 真ん中の 300 mm(半分は 150 mm)に載せる力を、節点に分ける。合計 1 */
const share = XS.map((x, i) => {
  const lo = L / 2 - patch / 2;
  const w = (i > 0 && XS[i - 1] >= lo - 1e-6 ? x - XS[i - 1] : 0) + (i < NX - 1 && x >= lo - 1e-6 ? XS[i + 1] - x : 0);
  return w / patch;
});

/** 解いた形。disp・sx は、解いた 4 分の 1 の中の点で読む */
export interface Solved {
  /** 動き [u, v, w](mm、上が正) */
  disp: (x: number, y: number, z: number) => [number, number, number];
  /** 桁の長さの向きの応力(引張が正) */
  sx: (x: number, y: number, z: number) => number;
  /** 板の幅の向きの応力(引張が正) */
  sz: (x: number, y: number, z: number) => number;
  /** 桁の真ん中の下がり(ウェブの真ん中の高さ、mm) */
  mid: number;
  /** 4 分の 1 の、要素と節点の数 */
  elems: number;
  nodes: number;
  /** 固定した端の反力の合計(4 分の 1、N) */
  reaction: number;
}
const cell = (a: readonly number[], x: number) => {
  let i = 0;
  while (i < a.length - 2 && x > a[i + 1]) i++;
  return [i, Math.max(0, Math.min(1, (x - a[i]) / (a[i + 1] - a[i])))] as const;
};
const mix = (a: Solved, b: Solved, t: number): Solved => {
  const m = (p: number, q: number) => p + (q - p) * t;
  return {
    ...a,
    disp: (x, y, z) => {
      const [p, q] = [a.disp(x, y, z), b.disp(x, y, z)];
      return [m(p[0], q[0]), m(p[1], q[1]), m(p[2], q[2])];
    },
    sx: (x, y, z) => m(a.sx(x, y, z), b.sx(x, y, z)),
    sz: (x, y, z) => m(a.sz(x, y, z), b.sz(x, y, z)),
    mid: m(a.mid, b.mid),
    reaction: m(a.reaction, b.reaction),
  };
};
/** 荷重の列の位置 e(ウェブの真ん中から mm)ごとに解いて、間は比例で読む(要素の形の決め方と同じなので、正確) */
function byLine(zs: number[], solve: (k: number) => Solved) {
  const memo = new Map<number, Solved>();
  const one = (k: number) => {
    let s = memo.get(k);
    if (!s) memo.set(k, (s = solve(k)));
    return s;
  };
  return (e: number): Solved => {
    const [k, t] = cell(zs, e);
    return t < 1e-6 ? one(k) : t > 1 - 1e-6 ? one(k + 1) : mix(one(k), one(k + 1), t);
  };
}

// ---------- シェル(板の真ん中の面)
export const WEB_Y = range(-(H - tf) / 2, (H - tf) / 2, 8);
export const FL_Z = range(0, B / 2, 4);
function makeShell() {
  const ny = WEB_Y.length;
  const nz = FL_Z.length;
  // 1つの断面の並び: 下フランジ(z の順に u, v, w, φx, φz)→ ウェブの内側(u, v)→ 上フランジ
  const per = 2 * nz * 5 + (ny - 2) * 2;
  const n = per * NX;
  const fl = (i: number, top: number, k: number, d: number) => i * per + (top ? nz * 5 + (ny - 2) * 2 : 0) + k * 5 + d;
  const web = (i: number, j: number, d: number) => (j === 0 ? fl(i, 0, 0, d) : j === ny - 1 ? fl(i, 1, 0, d) : i * per + nz * 5 + (j - 1) * 2 + d);
  const K = new Band(n, 2 * per);
  const raw: [number[], number[][]][] = [];
  const put = (id: number[], k: number[][]) => {
    raw.push([id, k]);
    id.forEach((p, i) => id.forEach((q, j) => K.add(p, q, k[i][j])));
  };
  for (let i = 0; i < NX - 1; i++) {
    const a = XS[i + 1] - XS[i];
    const kw = membrane(a, WEB_Y[1] - WEB_Y[0], tw / 2);
    for (let j = 0; j < ny - 1; j++) put([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].flatMap(([p, q]) => [web(p, q, 0), web(p, q, 1)]), kw);
    const b = FL_Z[1] - FL_Z[0];
    const [km, kb] = [membrane(a, b, tf), plate(a, b, tf)];
    for (const top of [0, 1])
      for (let k = 0; k < nz - 1; k++) {
        const c = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]];
        put(c.flatMap(([p, q]) => [fl(p, top, q, 0), fl(p, top, q, 2)]), km);
        put(c.flatMap(([p, q]) => [fl(p, top, q, 1), fl(p, top, q, 3), fl(p, top, q, 4)]), kb);
      }
  }
  const fix = new Set<number>();
  for (let d = 0; d < per; d++) fix.add(d);
  for (const top of [0, 1]) {
    for (let k = 0; k < nz; k++) for (const d of [0, 3]) fix.add(fl(NX - 1, top, k, d)); // 真ん中: x の向きに動かず、傾かない
    for (let i = 0; i < NX; i++) for (const d of [2, 4]) fix.add(fl(i, top, 0, d)); // ウェブの真上: 幅の向きに動かず、傾かない
  }
  for (let j = 0; j < ny; j++) fix.add(web(NX - 1, j, 0));
  for (const d of fix) K.a[d * (K.b + 1) + K.b] += 1e18;
  K.factor();
  return byLine(FL_Z, (line) => {
    const f = new Float64Array(n);
    // 4 分の 1 が受け持つ力は P/4
    XS.forEach((_, i) => (f[fl(i, 1, line, 1)] -= (P / 4) * share[i]));
    const u = K.solve(f);
    let reaction = 0;
    for (const [id, k] of raw) id.forEach((p, i) => {
      if (p < per && (p === web(0, 0, 1) || p === web(0, ny - 1, 1) || isV(p))) reaction += k[i].reduce((s, q, j) => s + q * u[id[j]], 0);
    });
    function isV(p: number) {
      if (p >= nz * 5 && p < nz * 5 + (ny - 2) * 2) return (p - nz * 5) % 2 === 1;
      return (p < nz * 5 ? p : p - nz * 5 - (ny - 2) * 2) % 5 === 1;
    }
    const at = (y: number, z: number) => (z > tw / 2 + 1e-6 || Math.abs(y) > H / 2 - tf ? ('fl' as const) : ('web' as const));
    const bi = (id: (i: number, k: number) => number, i: number, s: number, k: number, t: number) => (u[id(i, k)] * (1 - s) + u[id(i + 1, k)] * s) * (1 - t) + (u[id(i, k + 1)] * (1 - s) + u[id(i + 1, k + 1)] * s) * t;
    const disp = (x: number, y: number, z: number): [number, number, number] => {
      const [i, s] = cell(XS, x);
      if (at(y, z) === 'web') {
        const [j, t] = cell(WEB_Y, y);
        return [bi((p, q) => web(p, q, 0), i, s, j, t), bi((p, q) => web(p, q, 1), i, s, j, t), 0];
      }
      const top = y > 0 ? 1 : 0;
      const [k, t] = cell(FL_Z, z);
      const r = [0, 1, 2, 3, 4].map((d) => bi((p, q) => fl(p, top, q, d), i, s, k, t));
      const h = y - (top ? 1 : -1) * ((H - tf) / 2);
      return [r[0] - h * r[3], r[1], r[2] - h * r[4]];
    };
    // 応力は、隣り合う要素の伸びの平均から(節点の間は、動きの差で出す)
    const strain = (x: number, y: number, z: number): [number, number] => {
      const dx = (q: number) => {
        const [i] = cell(XS, x);
        const near = (k: number) => {
          const k0 = Math.max(0, Math.min(NX - 2, k));
          return (disp(XS[k0 + 1], y, z)[q] - disp(XS[k0], y, z)[q]) / (XS[k0 + 1] - XS[k0]);
        };
        const mid = (XS[i] + XS[i + 1]) / 2;
        const o = x < mid ? i - 1 : i + 1;
        if (o < 0 || o > NX - 2) {
          // 端: 中へ向かう変わり方を、そのまま延ばす
          const o2 = o < 0 ? i + 1 : i - 1;
          const m2 = (XS[o2] + XS[o2 + 1]) / 2;
          return o < 0 ? near(i) + ((near(o2) - near(i)) * (x - mid)) / (m2 - mid) : near(i);
        }
        const mo = (XS[o] + XS[o + 1]) / 2;
        return near(i) + ((near(o) - near(i)) * (x - mid)) / (mo - mid);
      };
      const ex = dx(0);
      if (at(y, z) === 'web') {
        const y1 = Math.min(WEB_Y[ny - 1], y + 30);
        const y0 = Math.max(WEB_Y[0], y - 30);
        return [ex, (disp(x, y1, 0)[1] - disp(x, y0, 0)[1]) / (y1 - y0)];
      }
      // 幅の向き: 要素の真ん中の値を、つないで読む
      const dz = FL_Z[1];
      const cz = (k: number) => (disp(x, y, FL_Z[k + 1])[2] - disp(x, y, FL_Z[k])[2]) / dz;
      const q = Math.max(0, z) / dz - 0.5;
      const k = Math.max(0, Math.min(nz - 3, Math.floor(q)));
      return [ex, cz(k) + (cz(k + 1) - cz(k)) * (q - k)];
    };
    return {
      disp,
      sx: (x, y, z) => { const [a, b] = strain(x, y, z); return ps * (a + nu * b); },
      sz: (x, y, z) => { const [a, b] = strain(x, y, z); return ps * (b + nu * a); },
      mid: -disp(L / 2, 0, 0)[1],
      elems: (NX - 1) * (ny - 1 + 2 * (nz - 1)),
      nodes: NX * (ny + 2 * (nz - 1)),
      reaction,
    };
  });
}

// ---------- ソリッド(立体のまま)
export const SOL_Y = [-H / 2, -H / 2 + tf / 2, -H / 2 + tf, ...range(-H / 2 + tf, H / 2 - tf, 8).slice(1), H / 2 - tf / 2, H / 2];
export const SOL_Z = [0, tw / 2, ...range(tw / 2, B / 2, 4).slice(1)];
function makeSolid() {
  const [ny, nz] = [SOL_Y.length, SOL_Z.length];
  const inF = (j: number) => j < 2 || j >= ny - 3; // 要素 j がフランジか
  const has = (j: number, k: number) => k <= 1 || j <= 2 || j >= ny - 3;
  const id = new Map<number, number>();
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) if (has(j, k)) id.set(j * nz + k, id.size);
  const m = id.size;
  const per = m * 3;
  const at = (i: number, j: number, k: number, d: number) => i * per + id.get(j * nz + k)! * 3 + d;
  const K = new Band(per * NX, 2 * per - 1);
  const memo = new Map<string, number[][]>();
  const list: [number, number, number][] = [];
  const raw: [number[], number[][]][] = [];
  for (let i = 0; i < NX - 1; i++)
    for (let j = 0; j < ny - 1; j++)
      for (let k = 0; k < nz - 1; k++) {
        if (k > 0 && !inF(j)) continue;
        const d = [XS[i + 1] - XS[i], SOL_Y[j + 1] - SOL_Y[j], SOL_Z[k + 1] - SOL_Z[k]];
        const key = d.map((q) => q.toFixed(3)).join();
        let ke = memo.get(key);
        if (!ke) memo.set(key, (ke = brick(d[0], d[1], d[2])));
        const ids = S8.flatMap(([x, y, z]) => [0, 1, 2].map((q) => at(i + (x > 0 ? 1 : 0), j + (y > 0 ? 1 : 0), k + (z > 0 ? 1 : 0), q)));
        ids.forEach((p, a) => ids.forEach((q, b) => K.add(p, q, ke[a][b])));
        list.push([i, j, k]);
        if (i === 0) raw.push([ids, ke]);
      }
  const hold = (d: number) => (K.a[d * (K.b + 1) + K.b] += 1e18);
  for (let d = 0; d < per; d++) hold(d);
  for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) if (has(j, k)) hold(at(NX - 1, j, k, 0));
  for (let i = 1; i < NX; i++) for (let j = 0; j < ny; j++) hold(at(i, j, 0, 2));
  K.factor();
  return byLine(SOL_Z, (line) => {
    const f = new Float64Array(per * NX);
    XS.forEach((_, i) => (f[at(i, ny - 1, line, 1)] -= (P / 4) * share[i]));
    const u = K.solve(f);
    let reaction = 0;
    for (const [ids, ke] of raw) ids.forEach((p, a) => { if (p < per && p % 3 === 1) reaction += ke[a].reduce((s, q, b) => s + q * u[ids[b]], 0); });
    // 節点の応力: まわりの要素の角の値の平均
    const acc = new Float64Array(m * NX * 3);
    for (const [i, j, k] of list) {
      const [a, b, c] = [XS[i + 1] - XS[i], SOL_Y[j + 1] - SOL_Y[j], SOL_Z[k + 1] - SOL_Z[k]];
      const nod = S8.map(([x, y, z]) => [i + (x > 0 ? 1 : 0), j + (y > 0 ? 1 : 0), k + (z > 0 ? 1 : 0)] as const);
      const e = [0, 0, 0];
      // 要素の真ん中の伸び + 角までの変わり方(向きごとに)
      const grad = (x: number, y: number, z: number) => {
        e.fill(0);
        nod.forEach(([p, q, r], n) => {
          const dN = dN8(n, a, b, c, x, y, z);
          for (let d = 0; d < 3; d++) e[d] += dN[d] * u[at(p, q, r, d)];
        });
        return e;
      };
      S8.forEach(([x, y, z], n) => {
        const [ex] = grad(0, y, z);
        const [, ey] = grad(x, 0, z);
        const [, , ez] = grad(x, y, 0);
        const o = (nod[n][0] * m + id.get(nod[n][1] * nz + nod[n][2])!) * 3;
        acc[o] += D6[0][0] * ex + D6[0][1] * (ey + ez);
        acc[o + 1] += D6[0][0] * ez + D6[0][1] * (ex + ey);
        acc[o + 2]++;
      });
    }
    const tri = (x: number, y: number, z: number, v: (i: number, j: number, k: number) => number) => {
      const [i, s] = cell(XS, x);
      const [j, t] = cell(SOL_Y, y);
      let [k, r] = cell(SOL_Z, z);
      if (!inF(j) && k > 0) [k, r] = [0, 1];
      let o = 0;
      for (const [p, a] of [[0, 1 - s], [1, s]]) for (const [q, b] of [[0, 1 - t], [1, t]]) for (const [w, c] of [[0, 1 - r], [1, r]]) if (a * b * c > 0) o += a * b * c * v(i + p, j + q, k + w);
      return o;
    };
    const st = (q: number) => (x: number, y: number, z: number) => tri(x, y, z, (i, j, k) => { const o = (i * m + id.get(j * nz + k)!) * 3; return acc[o + q] / acc[o + 2]; });
    const disp = (x: number, y: number, z: number) => [0, 1, 2].map((d) => tri(x, y, z, (i, j, k) => u[at(i, j, k, d)])) as [number, number, number];
    return { disp, sx: st(0), sz: st(1), mid: -disp(L / 2, 0, 0)[1], elems: list.length, nodes: m * NX, reaction };
  });
}

const lazy = <T,>(f: () => T) => {
  let v: T | undefined;
  return () => (v ??= f());
};
const shellAll = lazy(makeShell);
const solidAll = lazy(makeSolid);
/** 脚の列をウェブの真ん中から e mm の所に置いたときの答え。e = 0 は、ウェブの真上 */
export const shell = (e = 0) => shellAll()(e);
export const solid = (e = 0) => solidAll()(e);

// ---------- 1切れの桁(長さ a mm)の片方の端を、傾けずに d mm ずらす
export const PIECE = 600;
/** 要る力(N)。beam = 断面は軸に直角のまま(曲げだけ)、real = ずれることもできる */
export function slip(d: number, a = PIECE) {
  const kb = (12 * E * I_G) / a ** 3;
  const ks = (G * AW) / a;
  return { beam: kb * d, real: d / (1 / kb + 1 / ks), kb, ks };
}

/** 桁の全体を解くときの節点の数(4 分の 1 ではなく、左右・手前奥の全部) */
export const NODES = (() => {
  const nx = 2 * (NX - 1) + 1;
  const [web, fl] = [WEB_Y.length, 2 * (FL_Z.length - 1) + 1];
  const [sy, sz] = [SOL_Y.length, 2 * (SOL_Z.length - 1) + 1];
  return { beam: 11, shell: nx * (web + 2 * (fl - 1)), solid: nx * (6 * sz + (sy - 6) * 3) };
})();
/** ソリッドで解いた真ん中の下がり(mm)。表に出すだけのときに解かずに済むよう、書いておく(テストで解き直して合わせる) */
export const SOLID_MID = 3.26;
