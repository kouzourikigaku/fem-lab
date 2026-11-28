/**
 * 映像4「形の非線形」の計算。根元を固定した柱(片持ち)の上に、横の力 H と押す力 P。
 * 弾性の厳密な解(はりの式): 上のずれ Δ = Δ0 × f(p)、f(p) = 3(tan(kL) − kL)/(kL)³、kL = (π/2)√p、p = P/Pcr。
 * Δ0 = HL³/(3EI) は P がないとき(線形)のずれ、Pcr = π²EI/(4L²) は片持ちの座屈荷重。
 * 根元の曲げモーメントは M = HL + PΔ。単位は HL = 1(モーメント)、Δ0 = 1(ずれ)。
 */

/** 押す力 p = P/Pcr のときの、ずれの倍率(線形に対して) */
export function amp(p: number): number {
  if (p <= 1e-9) return 1;
  if (p >= 1) return Infinity;
  const kl = (Math.PI / 2) * Math.sqrt(p);
  return (3 * (Math.tan(kl) - kl)) / kl ** 3;
}

/** 根元の曲げモーメント(HL を 1)。線形なら 1 のまま */
export function baseMoment(p: number, nonlinear = true): number {
  if (!nonlinear) return 1;
  // PΔ/(HL) = P L² f /(3EI) = π² p f / 12
  return 1 + (Math.PI ** 2 * p * amp(p)) / 12;
}

/** 横に押す硬さ(P がないときを 1)。押す力が座屈荷重に近づくと 0 へ */
export function sideStiffness(p: number): number {
  return 1 / amp(p);
}

/**
 * 考え方の繰り返し: ずれ Δn で増えた曲げ PΔn が、さらにずれを生む。
 * 近似として Δ(n+1) = 1 + p × Δn(Δ0 = 1)。p < 1 なら 1/(1 − p) に近づき、p ≧ 1 なら止まらない
 */
export function iterate(p: number, n: number): number[] {
  const out = [1];
  for (let i = 1; i < n; i++) out.push(1 + p * out[i - 1]);
  return out;
}
