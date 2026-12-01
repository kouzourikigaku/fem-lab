import { hSection } from './stage.ts';

/**
 * 通しの事例(架空): 既設の鋼の梁 H-600×300×12×20(スパン 6 m)の真ん中に、新しく機器(450 kN)を載せる。
 * 報告書の条件(両端固定・機器の重さだけ)と、レビューで直した条件(ピンに近い接合・既設の床と梁の重さ 12 kN/m)を、梁の式で計算する。
 * 単位: N・mm(荷重は kN、曲げは kN·m で返す)。許容値は説明用に 降伏 235 ÷ 1.5 ≒ 156 N/mm²(横倒れ座屈による低減は含まない)。
 */
export const CASE = {
  H: 600,
  B: 300,
  tw: 12,
  tf: 20,
  /** スパン(mm) */
  L: 6000,
  /** 機器の重さ(kN、真ん中に) */
  P: 450,
  /** 既設の床と梁の重さ(kN/m) */
  w: 12,
  E: 205000,
  fy: 235,
  allow: 156,
};

export function caseResult(o: { fixed: boolean; dead: boolean }) {
  const { I, Z } = hSection({ H: CASE.H, B: CASE.B, tw: CASE.tw, tf: CASE.tf });
  const L = CASE.L / 1000; // m
  const P = CASE.P;
  const w = o.dead ? CASE.w : 0;
  // 最大の曲げ(kN·m)。両端固定は端と真ん中の大きい方(集中は端・真ん中とも PL/8、一様は端 wL²/12・真ん中 wL²/24)
  const Mmax = o.fixed ? (P * L) / 8 + (w * L * L) / 12 : (P * L) / 4 + (w * L * L) / 8;
  const sigma = (Mmax * 1e6) / Z;
  // たわみ(mm): 真ん中
  const Lm = CASE.L;
  const Pn = P * 1e3;
  const wn = w; // kN/m = N/mm
  const EI = CASE.E * I;
  const defl = o.fixed ? (Pn * Lm ** 3) / (192 * EI) + (wn * Lm ** 4) / (384 * EI) : (Pn * Lm ** 3) / (48 * EI) + (5 * wn * Lm ** 4) / (384 * EI);
  return { I, Z, Mmax, sigma, defl, ok: sigma <= CASE.allow, react: P / 2 + (w * L) / 2 };
}

/**
 * 端の回転の硬さ α = kL/EI(両端同じ。0 = ピン、∞ = 固定)と、既設の重さの有無で解く。
 * 端の曲げ: 集中荷重 (PL/8)·α/(α+2)、一様な荷重 (wL²/12)·α/(α+2)(単純梁の端の回転と、ばねの回転の釣り合いから)
 */
export function caseGeneral(o: { alpha: number; dead: boolean }) {
  const { Z } = hSection({ H: CASE.H, B: CASE.B, tw: CASE.tw, tf: CASE.tf });
  const L = CASE.L / 1000;
  const P = CASE.P;
  const w = o.dead ? CASE.w : 0;
  const k = Number.isFinite(o.alpha) ? o.alpha / (o.alpha + 2) : 1;
  const Mend = ((P * L) / 8 + (w * L * L) / 12) * k;
  const Mmid = (P * L) / 4 + (w * L * L) / 8 - Mend;
  const Mmax = Math.max(Mmid, Mend);
  const sigma = (Mmax * 1e6) / Z;
  return { Mend, Mmid, Mmax, sigma, ok: sigma <= CASE.allow, where: Mmid >= Mend ? 'mid' : 'end' };
}

/** 場所 u(0〜1)のたわみ(mm)。端の回転の硬さ α・既設の重さの有無で */
export function caseDefl(u: number, o: { alpha: number; dead: boolean }) {
  const { I } = hSection({ H: CASE.H, B: CASE.B, tw: CASE.tw, tf: CASE.tf });
  const EI = CASE.E * I;
  const L = CASE.L;
  const P = CASE.P * 1e3;
  const w = o.dead ? CASE.w : 0; // N/mm
  const k = Number.isFinite(o.alpha) ? o.alpha / (o.alpha + 2) : 1;
  const us = u <= 0.5 ? u : 1 - u;
  // 集中荷重: 単純梁 + 両端の曲げ (PL/8)k
  const vP = ((P * L ** 3) / EI) * ((us * (3 - 4 * us * us)) / 48 - ((k / 8) * u * (1 - u)) / 2);
  // 一様な荷重: 単純梁 + 両端の曲げ (wL²/12)k
  const vW = ((w * L ** 4) / EI) * ((u * (1 - 2 * u * u + u ** 3)) / 24 - (k * u * (1 - u)) / 24);
  return vP + vW;
}
