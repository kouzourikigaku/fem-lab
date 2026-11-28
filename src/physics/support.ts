/**
 * 映像8「境界条件」の計算。長さ L の梁の両端を縦に支え、真ん中に集中荷重 P。両端は回転ばね(硬さ k = α EI/L)。
 * α = 0 がピン(回せる)、α = ∞ が固定(回せない)。端の曲げ(上に凸、PL を 1)は、たわみ角のつり合いで解く:
 *   単純梁の端の回転 PL²/(16EI) − 端の曲げで戻る回転 = 端の曲げ ÷ ばねの硬さ。
 * たわみは単純梁(両端ピン)の真ん中の値 PL³/(48EI) を 1 とした比。座標 x は 0〜1(L を 1)。
 */

export type End = { a: number }; // a = α(Infinity = 固定、0 = ピン)

/** 両端の曲げ(上に凸を正、PL を 1) */
export function endMoments(aL: number, aR: number): { mL: number; mR: number } {
  const t0 = 1 / 16;
  const pinL = aL <= 0;
  const pinR = aR <= 0;
  if (pinL && pinR) return { mL: 0, mR: 0 };
  const cL = Number.isFinite(aL) ? 1 / aL : 0;
  const cR = Number.isFinite(aR) ? 1 / aR : 0;
  if (pinL) {
    // mR (cR + 1/3) = t0
    return { mL: 0, mR: t0 / (cR + 1 / 3) };
  }
  if (pinR) return { mL: t0 / (cL + 1 / 3), mR: 0 };
  // [cL + 1/3, 1/6; 1/6, cR + 1/3] [mL, mR] = [t0, t0]
  const a = cL + 1 / 3;
  const d = cR + 1 / 3;
  const b = 1 / 6;
  const det = a * d - b * b;
  return { mL: (t0 * d - b * t0) / det, mR: (a * t0 - b * t0) / det };
}

/** たわみ(下向き、PL³/EI を単位)。x は 0〜1 */
export function deflAt(x: number, mL: number, mR: number) {
  const xs = x <= 0.5 ? x : 1 - x;
  const vP = (xs * (3 - 4 * xs * xs)) / 48;
  const vL = (mL * x * (1 - x) * (2 - x)) / 6;
  const vR = (mR * (1 - x) * x * (1 + x)) / 6;
  return vP - vL - vR;
}

/** 真ん中のたわみの比(両端ピンを 1)・真ん中の曲げ(PL を 1)・反力(P を 1) */
export function beamBC(aL: number, aR: number) {
  const { mL, mR } = endMoments(aL, aR);
  return {
    mL,
    mR,
    mid: deflAt(0.5, mL, mR) * 48,
    mMid: 0.25 - (mL + mR) / 2,
    rL: 0.5 + (mL - mR),
    rR: 0.5 - (mL - mR),
  };
}

/** 両端の横の動きを止めた梁を温度で ΔT 上げたときの、こもる応力(N/mm²)。鋼: E = 205000、線膨張係数 12×10⁻⁶ */
export const thermalStress = (dT: number) => 205000 * 12e-6 * dT;
