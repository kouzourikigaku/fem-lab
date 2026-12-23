/** くわしく「計算の癖」「結果の読み方」の計算 */
import { ARCH, archP } from '../physics/arch.ts';
import { bendQ4 } from '../physics/locking.ts';
import { curveAt } from '../physics/plastic.ts';
import { assemblePlate, meshPlate, solvePlate } from '../physics/plate2d.ts';
import { PU, beamLine } from './calc-real.ts';

// ---- 13. メッシュと特異点
/** 直角の隅の節点の応力(細い方の平均の何倍か)。要素の大きさ(mm)ごとに、有限要素で解いた値(stepbar.ts。テストで解き直して確かめる) */
export const CORNER: [number, number][] = [[50, 1.119], [25, 1.445], [12.5, 1.911], [6.25, 2.561]];
/** 隅の応力の増え方の指数(直角のくぼみ。理論) */
export const POWER = 1 - 0.5445;
/** 要素の大きさ h のときの値。解いた点の間は対数でつなぎ、細かい側は理論の傾きで延ばす */
export function corner(h: number) {
  const last = CORNER[CORNER.length - 1];
  if (h <= last[0]) return last[1] * (last[0] / h) ** POWER;
  const i = Math.max(0, Math.min(CORNER.length - 2, CORNER.findIndex(([a]) => a <= h) - 1));
  const [[a, p], [b, q]] = [CORNER[i], CORNER[i + 1]];
  return p * (q / p) ** (Math.log(a / h) / Math.log(a / b));
}
/** 丸みの半径(mm)ごとの、隅の応力(細い方の平均の何倍か)。有限要素で解いた値 */
export const FILLET: [number, number][] = [[5, 4.143], [10, 3.179], [15, 2.753], [20, 2.493], [25, 2.312], [30, 2.175], [35, 2.072], [40, 1.987], [45, 1.92], [50, 1.862], [55, 1.804], [60, 1.763]];
export function fillet(r: number) {
  const i = Math.max(0, Math.min(FILLET.length - 2, FILLET.findIndex(([a]) => a >= r) - 1));
  const [[a, p], [b, q]] = [FILLET[i], FILLET[i + 1]];
  return p * (q / p) ** (Math.log(r / a) / Math.log(b / a));
}

// ---- 14. 要素の癖
export const CANT = { L: 1000, h: 100, t: 10, max: 20 };
/** 板の梁(長さ 1,000・高さ 100)を、厚さの向きに ny 層、長さの向きに nx 個で解いた、先のたわみ ÷ 正しい値 */
const q4 = new Map<string, ReturnType<typeof bendQ4>>();
export function cant(nx: number, ny = 1) {
  const k = `${nx}-${ny}`;
  let r = q4.get(k);
  if (!r) q4.set(k, (r = bendQ4({ ...CANT, E: 205000, nu: 0.3, nx, ny, M: 1e6 })));
  return r;
}
/** 100 mm 角・厚さ 10 mm の要素の、角を a mm ずつ逆向きに動かしたときの、角1つの力(kN)。4点で測る場合と、真ん中の1点の場合 */
export function hourglass(a: number) {
  const s = 100;
  const t = 10;
  const [E, nu] = [205000, 0.3];
  const c = E / (1 - nu * nu);
  const G = E / 2 / (1 + nu);
  // 横の動き u = a ξη(ξ・η は −1〜1)。εx = 2aη/s、γ = 2aξ/s
  const energy = (pts: [number, number, number][]) => pts.reduce((e, [x, y, w]) => e + (w * (c * ((2 * a * y) / s) ** 2 + G * ((2 * a * x) / s) ** 2) * t * s * s) / 4 / 2, 0);
  const g = 1 / Math.sqrt(3);
  const four = energy([[-g, -g, 1], [g, -g, 1], [g, g, 1], [-g, g, 1]]);
  const one = energy([[0, 0, 4]]);
  // 4つの角がそれぞれ a 動く。仕事 = 4 × 力 × a ÷ 2
  const f = (e: number) => (a ? e / (2 * Math.abs(a)) / 1e3 : 0);
  return { four: f(four), one: f(one) };
}

// ---- 15. 非線形の解き方
/** 荷重 P(kN)を1回で載せて、線の傾きを使って直していく。つり合いのずれ(kN)が 1 未満で終わり */
export function iterate(P: number, max = 12) {
  const path: [number, number][] = [[0, 0]];
  const left: number[] = [];
  let d = 0;
  const end = beamLine[beamLine.length - 1][0];
  for (let i = 0; i < max; i++) {
    const { p, slope } = curveAt(beamLine, d);
    const now = d > end ? PU : p;
    const r = P - now;
    left.push(r);
    if (Math.abs(r) < 1) return { path, left, ok: true, n: i, d };
    const nd = d + r / Math.max(d > end ? 0.5 : slope, 0.5);
    path.push([nd, P]);
    d = nd;
    path.push([d, d > end ? PU : curveAt(beamLine, d).p]);
  }
  return { path, left, ok: false, n: max, d };
}
/** 浅いアーチ(横 10 m・高さ 0.5 m、2本の棒)。頂上を v m 押し下げるのに要る力(kN) */
export const ARC = { a: 5, h: 0.5, EA: 410000 };
export const arc = (v: number) => archP((v / ARC.h) * ARCH.h) * ARC.EA;
export const ARC_LINE: [number, number][] = Array.from({ length: 111 }, (_, i) => {
  const v = (i / 100) * 2.2 * ARC.h * (100 / 110);
  return [v * 1000, arc(v)];
});
export const ARC_TOP = ARC_LINE.reduce((m, p) => (p[0] < ARC.h * 1000 && p[1] > m[1] ? p : m));
/** 頂上と同じ荷重で、反対側のつり合う所(mm) */
export const ARC_JUMP = (() => {
  let [lo, hi] = [2 * ARC.h, 3 * ARC.h];
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (arc(m) < ARC_TOP[1]) lo = m;
    else hi = m;
  }
  return lo * 1000;
})();

// ---- 16. 積分点と平均
/** 穴のあいた板(4分の1)。要素ごとの角の σx(平均しない)と、節点で平均した値。引く応力を 1 */
export function holeRaw(m: number, len = 0.75) {
  const mesh = meshPlate(m, 0.2, len);
  const res = solvePlate(mesh);
  const A = assemblePlate(mesh);
  const CN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const raw = new Float64Array(mesh.nElems * 4);
  for (let e = 0; e < mesh.nElems; e++) {
    const nd = [0, 1, 2, 3].map((k) => mesh.quads[e * 4 + k]);
    const ue = nd.flatMap((v) => [res.ux[v], res.uy[v]]);
    const gs = A.Bs[e].map((B) => {
      const ep = [0, 1, 2].map((r) => ue.reduce((s, u, k) => s + B[r * 8 + k] * u, 0));
      return A.D[0] * ep[0] + A.D[1] * ep[1] + A.D[2] * ep[2];
    });
    CN.forEach(([a, b], k) => {
      raw[e * 4 + k] = gs.reduce((s, g, q) => s + (g * (1 + CN[q][0] * a * Math.sqrt(3)) * (1 + CN[q][1] * b * Math.sqrt(3))) / 4, 0);
    });
  }
  const at: number[] = [];
  mesh.quads.forEach((v, i) => v === mesh.peakNode && at.push(raw[i]));
  return { mesh, avg: res.sx, raw, peak: res.peak, at };
}

// ---- 17. 座標・表裏・断面力
/** 引っ張り 60 と、曲げ ±100 N/mm² を受ける板(厚さ 12 mm)。z = −1(下の面)〜 1(上の面) */
export const FACE = { mean: 60, bend: 100, t: 12 };
export const face = (z: number) => FACE.mean - FACE.bend * z;
export const PLANE = { sx: 100, sy: 20, txy: 40 };
/** 座標を th(度)回したときの、引っ張りとずらす力 */
export function turn(th: number) {
  const { sx, sy, txy } = PLANE;
  const a = (2 * th * Math.PI) / 180;
  const [c, r] = [(sx + sy) / 2, (sx - sy) / 2];
  return { x: c + r * Math.cos(a) + txy * Math.sin(a), y: c - r * Math.cos(a) - txy * Math.sin(a), t: -r * Math.sin(a) + txy * Math.cos(a), c, R: Math.hypot(r, txy), main: (Math.atan2(txy, r) * 90) / Math.PI };
}

// ---- 18. 下地の力学
export const HAND = { P: 450, L: 6 };
export const react = (a: number) => ({ A: (HAND.P * (HAND.L - a)) / HAND.L, B: (HAND.P * a) / HAND.L });
/** 真ん中に P の梁を、左から x m で切った面の力 */
export const section = (x: number) => ({ V: x < HAND.L / 2 ? HAND.P / 2 : -HAND.P / 2, M: (HAND.P / 2) * Math.min(x, HAND.L - x) });
/** 木の梁(幅 200、高さ h mm)、長さ 6 m、真ん中に 20 kN */
export const WOOD = { b: 200, h0: 300, E: 10000, P: 20, L: 6000 };
export function wood(h: number) {
  const { b, E, P, L } = WOOD;
  const I = (b * h ** 3) / 12;
  const M = (P * 1e3 * L) / 4;
  return { stress: (M * h) / 2 / I, defl: (P * 1e3 * L ** 3) / (48 * E * I), I };
}
