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

/** 両端ピン(単純支持)の梁に、分布の形 q(x) で合計 1 の荷重をかけたときのたわみ(L = EI = 1、下向きを正)。
 *  deflAt と同じ単位なので、真ん中の集中荷重(1/48)とそのまま比べられる */
export function simpleDistDefl(q: (x: number) => number, n = 400) {
  const h = 1 / n;
  const xs = Array.from({ length: n + 1 }, (_, i) => i * h);
  const qs = xs.map(q);
  const tot = qs.reduce((s, v, i) => s + v * (i === 0 || i === n ? 0.5 : 1), 0) * h;
  const w = qs.map((v) => v / tot);
  // 左の反力 = ∫ w(s)(1 - s) ds
  let rL = 0;
  for (let i = 0; i <= n; i++) rL += w[i] * (1 - xs[i]) * (i === 0 || i === n ? 0.5 : 1) * h;
  // 曲げ M(x) = rL x - ∫0^x w(s)(x - s) ds(台形則で積み上げ)
  const M = new Array(n + 1).fill(0);
  let F = 0; // ∫0^x w
  let G = 0; // ∫0^x w s
  for (let i = 1; i <= n; i++) {
    F += 0.5 * (w[i - 1] + w[i]) * h;
    G += 0.5 * (w[i - 1] * xs[i - 1] + w[i] * xs[i]) * h;
    M[i] = rL * xs[i] - (xs[i] * F - G);
  }
  // v'' = -M(下向き正)を 2 回積分し、v(0) = v(1) = 0 に合わせる
  const th = new Array(n + 1).fill(0);
  const v = new Array(n + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    th[i] = th[i - 1] - 0.5 * (M[i - 1] + M[i]) * h;
    v[i] = v[i - 1] + 0.5 * (th[i - 1] + th[i]) * h;
  }
  const c = v[n];
  const out = v.map((y, i) => y - c * xs[i]);
  return (x: number) => {
    const t = Math.min(n, Math.max(0, x * n));
    const i = Math.min(n - 1, Math.floor(t));
    return out[i] + (out[i + 1] - out[i]) * (t - i);
  };
}

/** 長さ 1 の単純梁(左ピン・右ローラー)に集中荷重(下向き正)をかけたときの反力 */
export function simpleReactions(loads: { x: number; P: number }[]) {
  const total = loads.reduce((s, l) => s + l.P, 0);
  const rR = loads.reduce((s, l) => s + l.P * l.x, 0);
  return { rL: total - rR, rR };
}
