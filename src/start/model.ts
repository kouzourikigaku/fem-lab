import { CASE } from '../physics/case.ts';
import { P_MY_KN, SHAPE, deflection } from '../physics/hbeam.ts';
import { meshPlate, solvePlate, type PlateMesh, type PlateResult } from '../physics/plate2d.ts';
import { hSection } from '../physics/stage.ts';

/**
 * 「はじめて」の計算。例は通しで1本: 鋼の桁 H-600×300×12×20、長さ 6 m、真ん中に 450 kN。
 * 値はどれも、曲げだけの梁の式(せん断のたわみ・桁の自重は入れない)か、2次元の FEM(穴のまわり)で計算する。
 * r は端の回りやすさ: 0 = 固定(まったく回らない)、1 = ピン(自由に回る)。端の回転を、ピンのときの何倍まで許すか。
 */
const { I, Z } = hSection({ H: CASE.H, B: CASE.B, tw: CASE.tw, tf: CASE.tf });
export const SEC_Z = Z;
export const SEC_I = I;
export const LOAD = CASE.P;
export const ALLOW = CASE.allow;
export const FY = CASE.fy;
export const SPAN_M = CASE.L / 1000;

/** 端の曲げ・真ん中の曲げ(kN·m。どちらも大きさ) */
export function moments(r: number, P = LOAD) {
  const end = ((P * SPAN_M) / 8) * (1 - r);
  return { end, mid: (P * SPAN_M) / 4 - end };
}
/** 場所 u(0〜1)の曲げ(kN·m。下の縁が引っ張られる向きを正) */
export function momentAt(u: number, r: number, P = LOAD) {
  const s = Math.min(u, 1 - u);
  return (P * SPAN_M * s) / 2 - moments(r, P).end;
}
/** 場所 u の、下の縁の応力(N/mm²。引張を正) */
export const stressAt = (u: number, r: number, P = LOAD) => (momentAt(u, r, P) * 1e6) / Z;
export function maxStress(r: number, P = LOAD) {
  const m = moments(r, P);
  return (Math.max(m.end, m.mid) * 1e6) / Z;
}
/** 許す値にちょうど届く、端の回りやすさ r */
export const R_NG = (8 * ALLOW * Z) / (LOAD * SPAN_M * 1e6) - 1;

/** 場所 u のたわみ(mm、下向き)と、u で微分した傾き */
export function deflAt(u: number, r: number, P = LOAD) {
  const k = (P * 1e3 * CASE.L ** 3) / (CASE.E * I);
  const s = Math.min(u, 1 - u);
  const e = (1 - r) / 8;
  const v = k * ((s * (3 - 4 * s * s)) / 48 - (e * u * (1 - u)) / 2);
  const dv = k * (((u <= 0.5 ? 1 : -1) * (3 - 12 * s * s)) / 48 - (e * (1 - 2 * u)) / 2);
  return { v, dv };
}
/** つり合う所の、真ん中のたわみ(mm) */
export const balance = (r: number) => deflAt(0.5, r).v;
/** 両端固定の桁の真ん中を v(mm)押し下げたとき、桁が押し返す力(kN) */
export const pushBack = (v: number) => (LOAD * v) / balance(0);

/** 桁を長さの向きに nx 個に切ったときの、要素と節点の数(フランジは幅を2つ、ウェブは高さを4つに切る) */
export const WEB_N = 4;
export function meshCount(nx: number) {
  return { elems: nx * (2 + 2 + WEB_N), nodes: (nx + 1) * (3 + 3 + WEB_N - 1) };
}

/** 初めて降伏する荷重と、持てなくなる荷重(kN)。両端ピン、横にたおれる座屈は止まっているとする */
export const P_YIELD = P_MY_KN;
export const P_ULT = P_MY_KN * SHAPE;
/** 両端ピンの桁の、降伏も入れたたわみの線(mm)。持てなくなる荷重の手前で止める */
export function plasticShape(P: number): { v: Float64Array; failed: boolean } {
  const p = P / P_YIELD;
  const v = deflection(Math.min(p, SHAPE - 0.004), true);
  const k = deflAt(0.5, 1, P_YIELD).v;
  return { v: v.map((x) => x * k), failed: p >= SHAPE - 0.004 };
}

/** 穴のまわりの板の、細かさの段(1 = いちばん粗い) */
export const PLATE_M = [1, 2, 3, 4, 6, 8, 12] as const;
export interface PlateStep {
  mesh: PlateMesh;
  res: PlateResult;
  /** 板全体(4分の1 を4枚に広げたもの)の要素の数 */
  elems: number;
  peak: number;
}
const cache = new Map<number, PlateStep>();
export function plateStep(i: number): PlateStep {
  const m = PLATE_M[i];
  let s = cache.get(m);
  if (!s) {
    const mesh = meshPlate(m);
    const res = solvePlate(mesh);
    s = { mesh, res, elems: mesh.nElems * 4, peak: res.peak };
    cache.set(m, s);
  }
  return s;
}

/** 穴のすぐ外の節点の位置(穴の中心から。板の幅の半分が 1) */
export function firstNode(step: number) {
  const { mesh } = plateStep(step);
  let x = 1;
  for (let i = 0; i < mesh.nNodes; i++) if (mesh.y[i] < 1e-9 && mesh.x[i] > mesh.a * 1.001) x = Math.min(x, mesh.x[i]);
  return x;
}
/** 要素の角を x まで寄せたときの、いちばん近い細かさの段 */
export function stepAt(x: number) {
  const a = plateStep(0).mesh.a;
  const h = Math.log(Math.max(1e-3, x - a));
  let best = 0;
  for (let i = 1; i < PLATE_M.length; i++) if (Math.abs(Math.log(firstNode(i) - a) - h) < Math.abs(Math.log(firstNode(best) - a) - h)) best = i;
  return best;
}
