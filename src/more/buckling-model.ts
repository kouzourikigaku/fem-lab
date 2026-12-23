/**
 * くわしく「座屈」の計算。両端ピンの鋼の柱(溶接 H-300×300×10×15、長さ 7 m、弱い向きに曲がる)。
 * 荷重は、かかる荷重 PREF = 1,400 kN を 1 とした倍率、曲がりは mm。
 *  - 図1: まっすぐで降伏しない柱を、横から 10 kN で押したまま上から押す(はり柱の式)
 *  - 図2・3: はじめの曲がり + 残留応力 + 降伏 + 形の変化(buckle.ts の簡略計算)
 */
import { AREA, I_WEAK, PY, columnState, lengthOf, perry, residual, sectionM } from '../physics/buckle.ts';

const E = 205000;
const SY = 235;
export const LEN = 7000;
export const PREF = 1400;
export const SIDE = 10;
export const RS = 0.3;
export const E0 = 7;
export const E0_MAX = 28;
export const LAM = LEN / lengthOf(1);
/** 座屈の荷重(kN)と、その倍率 */
export const PE = (Math.PI ** 2 * E * I_WEAK) / LEN ** 2 / 1000;
export const ALPHA = PE / PREF;
/** 断面の全部が降伏する荷重(kN)と、その倍率 */
export const PYK = PY / 1000;
export const ALPHA_Y = PYK / PREF;
export { AREA, I_WEAK, SY, E };

// ---- 図1: 横の硬さ
/** 上から押していないとき、横の 10 kN でずれる量(mm) */
export const SIDE0 = (SIDE * 1000 * LEN ** 3) / (48 * E * I_WEAK);
const uOf = (P: number) => (Math.PI / 2) * Math.sqrt(Math.max(0, P) / ALPHA);
/** 横の硬さ(押していないときを 1)。座屈の荷重で 0 */
export function stiff(P: number) {
  if (P >= ALPHA) return 0;
  const u = uOf(P);
  return u < 0.02 ? 1 : u ** 3 / (3 * (Math.tan(u) - u));
}
/** 横の 10 kN でずれる量(mm)。座屈の荷重では、どこまでも大きくなる */
export const sideDefl = (P: number) => (stiff(P) > 0 ? SIDE0 / stiff(P) : Infinity);
/** 図1 の曲がりの形(x = 端からの位置 0〜1、真ん中で 1) */
export function sideShape(x: number, P: number) {
  const s = Math.min(x, 1 - x);
  const u = uOf(Math.min(P, ALPHA * 0.999));
  if (u < 0.02) return s * (3 - 4 * s * s);
  return (Math.sin(2 * u * s) / Math.cos(u) - 2 * u * s) / (Math.tan(u) - u);
}

// ---- 図2・3: 曲がりと降伏を入れた柱
/** 曲がり(はじめの曲がりを含む、mm)を増やしたときに、支えられる荷重(倍)。pts は [曲がり, 荷重] */
export interface Curve {
  pts: [number, number][];
  peak: number;
  /** 頂上の曲がり(mm) */
  at: number;
}
/** 曲線を計算する曲がりの範囲と、図2 で折れ曲がって止まる曲がり(mm) */
export const BEND_MAX = 100;
export const FALL_TO = 64;
const cache = new Map<number, Curve>();
export function curve(e0: number): Curve {
  const key = Math.round(e0 * 2) / 2;
  let c = cache.get(key);
  if (c) return c;
  if (key === 0) {
    // まっすぐのまま: 曲がるきっかけがなく、断面の全部が降伏するまで進む
    c = { pts: [[0, 0], [0, ALPHA_Y]], peak: ALPHA_Y, at: 0 };
  } else {
    const n = 140;
    c = { pts: [[key, 0]], peak: 0, at: key };
    for (let i = 1; i <= n; i++) {
      const w = (BEND_MAX - key) * (i / n) ** 1.7;
      const P = loadAt(key, key + w);
      c.pts.push([key + w, P]);
      if (P > c.peak) Object.assign(c, { peak: P, at: key + w });
    }
    // 頂上の位置を、前後の点のあいだで詰める(曲がりを変えたときに、頂上の跡がなめらかにつながる)
    const j = c.pts.findIndex(([, P]) => P === c!.peak);
    let lo = c.pts[j - 1][0];
    let hi = c.pts[Math.min(n, j + 1)][0];
    for (let i = 0; i < 24; i++) {
      const [a, b] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
      if (loadAt(key, a) < loadAt(key, b)) lo = a;
      else hi = b;
    }
    c.at = (lo + hi) / 2;
    c.peak = Math.max(c.peak, loadAt(key, c.at));
  }
  cache.set(key, c);
  return c;
}
/** はじめの曲がり e0 の柱が、曲がり bend(mm)のときに支えられる荷重(倍) */
export const loadAt = (e0: number, bend: number) => (columnState(LAM, e0 / LEN, (bend - e0) / LEN, RS).P * PYK) / PREF;
/** 図2: 頂上までの、荷重(倍)→ 曲がり(mm) */
export function bendAt(P: number, e0 = E0) {
  const { pts, peak, at } = curve(e0);
  if (P >= peak) return at;
  for (let i = 1; i < pts.length; i++) {
    const [b1, p1] = pts[i];
    const [b0, p0] = pts[i - 1];
    if (p1 >= P) return b0 + ((b1 - b0) * (P - p0)) / Math.max(1e-9, p1 - p0);
  }
  return at;
}
/** 図2 の柱のいまの姿。fall: 頂上を越えてからの進み(0〜1) */
export function real(P: number, fall: number) {
  const { peak, at } = curve(E0);
  if (fall <= 0) return { P: Math.min(P, peak), bend: bendAt(P) };
  const bend = at + (FALL_TO - at) * fall;
  return { P: loadAt(E0, bend), bend };
}
/** 図2: 高さ x(0〜1)の断面のひずみ。lever(mm)はへこむ側が正。戻り値は降伏のひずみを 1 とした圧縮。yielded = 残留応力も足して降伏した所 */
export function strainAt(P: number, bend: number) {
  const EY = SY / E;
  const k0 = (Math.PI / LEN) ** 2 * (bend - E0);
  return (x: number) => {
    const kappa = k0 * Math.sin(Math.PI * x);
    const { eps0 } = sectionM((P * PREF) / PYK, kappa, RS);
    return (lever: number, web = false) => {
      const s = (eps0 + kappa * lever) / EY;
      return { s, yielded: Math.abs(s + residual({ x: lever, a: 0, web }, RS)) >= 1 };
    };
  };
}

// ---- 計算の確かめ
/** はり要素 n 個で解いた固有値座屈の荷重 ÷ オイラーの式。K x = α K_G x を、逆べき乗法で解く */
export function eigFem(n: number) {
  const h = 1 / n;
  const N = 2 * (n + 1);
  const K = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const G = Array.from({ length: N }, () => new Array<number>(N).fill(0));
  const ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
  const ge = [[36, 3 * h, -36, 3 * h], [3 * h, 4 * h * h, -3 * h, -h * h], [-36, -3 * h, 36, -3 * h], [3 * h, -h * h, -3 * h, 4 * h * h]];
  for (let e = 0; e < n; e++)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        K[2 * e + i][2 * e + j] += ke[i][j] / h ** 3;
        G[2 * e + i][2 * e + j] += ge[i][j] / (30 * h);
      }
  const free = Array.from({ length: N }, (_, i) => i).filter((i) => i !== 0 && i !== N - 2); // 両端は横に動かない
  let x = free.map((i) => (i % 2 ? Math.cos((Math.PI * (i - 1)) / 2 / n) : Math.sin((Math.PI * i) / 2 / n)));
  let lam = 0;
  for (let it = 0; it < 60; it++) {
    const b = free.map((i) => free.reduce((s, j, c) => s + G[i][j] * x[c], 0));
    const A = free.map((i, r) => [...free.map((j) => K[i][j]), b[r]]);
    for (let c = 0; c < A.length; c++) {
      let p = c;
      for (let r = c + 1; r < A.length; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < A.length; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let q = c; q <= A.length; q++) A[r][q] -= f * A[c][q];
      }
    }
    const y = A.map((row, r) => row[A.length] / row[r]);
    const m = Math.max(...y.map(Math.abs));
    lam = 1 / m;
    x = y.map((v) => v / m);
  }
  // レイリー商で仕上げる
  const q = (M: number[][]) => free.reduce((s, i, r) => s + x[r] * free.reduce((t, j, c) => t + M[i][j] * x[c], 0), 0);
  lam = q(K) / q(G);
  return lam / Math.PI ** 2;
}
/** 残留応力を入れない頂上と、縁が初めて降伏する荷重(手計算の式)。どちらも Py を 1 */
export function checkPeak() {
  let peak = 0;
  for (let i = 1; i <= 200; i++) peak = Math.max(peak, columnState(LAM, E0 / LEN, (0.01 * i) / 200, 0).P);
  return { peak, hand: perry(LAM, E0 / LEN) };
}
/** 設計の式の耐荷力(Py を 1)。jp: 道路橋示方書(平成24年版)の柱の式、ec: Eurocode 3 の曲線 c(溶接 H形・弱い向き) */
export const designCurve = {
  jp: LAM <= 0.2 ? 1 : LAM <= 1 ? 1.109 - 0.545 * LAM : 1 / (0.773 + LAM ** 2),
  ec: (() => {
    const f = 0.5 * (1 + 0.49 * (LAM - 0.2) + LAM ** 2);
    return 1 / (f + Math.sqrt(f * f - LAM ** 2));
  })(),
};
