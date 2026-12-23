/**
 * 映像6「座屈を解析する」の計算。両端ピンの柱(溶接 H-300×300×10×15、弱軸まわりに曲がる)。
 * - 線形固有値座屈: 座屈の力 Pe = π²EI/L²。基準の荷重 Pref に対する倍率 α_cr = Pe/Pref
 * - 初期のゆがみ e0(サインの形)+ 形の非線形(材料は弾性): 真ん中のずれ = e0/(1 − P/Pe)
 * - 初期のゆがみ + 形の非線形 + 材料の非線形(GMNIA の考え方の簡略計算): 柱はサインの形のまま曲がる、として
 *   真ん中の断面で「押す力 × ずれ = 断面が出せる曲げ」を、繊維に分けた断面(完全弾塑性)で解く。
 *   ずれ(変位)を少しずつ増やして解くので、頂上の先の下り坂も追える。
 * - 残留応力(rs、σy に対する比): 溶接 H形鋼の模式的な分布。フランジの先が rs の圧縮、フランジの真ん中が rs の引張の直線
 *   (フランジの中で力の合計 0)。ウェブは 0。rs = 0 なら残留応力なし。
 * 力は Py(断面の全部が降伏する力)を 1、ずれは柱の長さ L を 1 とした比。細長さは λ̄ = √(Py/Pe)。
 */

const E = 205000;
const SY = 235;
const EY = SY / E;
// 断面(mm): フランジ 300×15 が2枚、ウェブ 270×10。弱軸まわりの曲げでは、フランジの幅の向き(x)が腕
const B = 300;
const TF = 15;
const HW = 270;
const TW = 10;
interface Fib {
  x: number;
  a: number;
  web?: boolean;
}
const FIBS: Fib[] = (() => {
  const out: Fib[] = [];
  const n = 40;
  for (let k = 0; k < 2; k++)
    for (let i = 0; i < n; i++) {
      const w = B / n;
      out.push({ x: -B / 2 + w * (i + 0.5), a: w * TF });
    }
  for (let i = 0; i < 4; i++) out.push({ x: -TW / 2 + (TW / 4) * (i + 0.5), a: (TW / 4) * HW, web: true });
  return out;
})();
export const AREA = FIBS.reduce((s, f) => s + f.a, 0);
export const I_WEAK = FIBS.reduce((s, f) => s + f.a * f.x * f.x, 0) + 2 * (TF * B ** 3) / 12 / 1e9; // 繊維の幅の分はわずかなので近似
export const R = Math.sqrt(I_WEAK / AREA);
export const PY = SY * AREA;

/** 細長さ λ̄ の柱の長さ(mm) */
export function lengthOf(lam: number) {
  return lam * Math.PI * R * Math.sqrt(E / SY);
}

/** 弾性の繊維の応力(σy を 1、圧縮を正)。ひずみ ε(圧縮を正) */
const sig = (eps: number) => Math.max(-1, Math.min(1, eps / EY));

/** 繊維の残留応力(σy を 1、圧縮を正)。フランジだけ: 先 +rs → 真ん中 −rs の直線 */
export function residual(f: Fib, rs: number) {
  if (rs === 0 || f.web) return 0;
  return rs * ((4 * Math.abs(f.x)) / B - 1);
}

/** 押す力 P(Py を 1)と曲率 κ(1/mm)のときの、断面が出せる曲げ(N·mm)と、軸のひずみ。rs = 残留応力 */
export function sectionM(P: number, kappa: number, rs = 0): { M: number; eps0: number } {
  const target = P * AREA; // σy を 1 として面積の和
  let lo = -20 * EY;
  let hi = 20 * EY;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    let n = 0;
    for (const f of FIBS) n += sig(mid + kappa * f.x + residual(f, rs) * EY) * f.a;
    if (n < target) lo = mid;
    else hi = mid;
  }
  const eps0 = (lo + hi) / 2;
  let m = 0;
  for (const f of FIBS) m += sig(eps0 + kappa * f.x + residual(f, rs) * EY) * SY * f.a * f.x;
  return { M: m, eps0 };
}

/** 弾塑性・初期のゆがみ e0(L を 1)・ずれ w(初期のゆがみからの増え分、L を 1)のときの押す力(Py を 1) */
export function gmniaP(lam: number, e0: number, w: number, rs = 0): number {
  const L = lengthOf(lam);
  const kappa = (Math.PI / L) ** 2 * w * L; // サインの形: 真ん中の曲率 = (π/L)² × ずれ
  const arm = (e0 + w) * L;
  let lo = 0;
  let hi = 0.99999;
  for (let i = 0; i < 50; i++) {
    const P = (lo + hi) / 2;
    const f = P * PY * arm - sectionM(P, kappa, rs).M;
    if (f < 0) lo = P;
    else hi = P;
  }
  return (lo + hi) / 2;
}

/**
 * gmniaP と同じ釣り合いを、軸のひずみ1つを未知数にして解く(100 倍ほど速い。つかんで動かす図で使う)。
 * 曲率を決めると、軸のひずみが大きいほど押す力は増え、断面が出せる曲げは減るので、釣り合う所は1つ。
 */
export function columnState(lam: number, e0: number, w: number, rs = 0): { P: number; eps0: number; kappa: number } {
  const L = lengthOf(lam);
  const kappa = (Math.PI / L) ** 2 * w * L;
  const arm = (e0 + w) * L;
  let lo = 0;
  let hi = EY * (1.05 + rs) + (kappa * B) / 2;
  let n = 0;
  for (let i = 0; i < 40; i++) {
    const eps0 = (lo + hi) / 2;
    n = 0;
    let m = 0;
    for (const f of FIBS) {
      const s = sig(eps0 + kappa * f.x + residual(f, rs) * EY) * f.a;
      n += s;
      m += s * f.x;
    }
    if (n * arm < m) lo = eps0;
    else hi = eps0;
  }
  return { P: n / AREA, eps0: (lo + hi) / 2, kappa };
}

/** 座屈の力(Py を 1)= 1/λ̄² */
export const peOf = (lam: number) => 1 / (lam * lam);

/** 弾性・初期のゆがみ: 押す力 P のときの、ずれの増え分 w(L を 1) */
export function elasticW(lam: number, e0: number, P: number) {
  const pe = peOf(lam);
  if (P >= pe) return Infinity;
  return e0 / (1 - P / pe) - e0;
}

/** 弾塑性の曲線(ずれを増やしながら)。頂上(耐力)とその位置も返す */
export function gmniaCurve(lam: number, e0: number, n = 70, wMax?: number, rs = 0) {
  const top = wMax ?? Math.max(30 * e0, 0.02);
  const pts: [number, number][] = [[0, 0]];
  let peak = 0;
  let wPeak = 0;
  for (let i = 1; i <= n; i++) {
    const w = top * (i / n) ** 1.6;
    const P = gmniaP(lam, e0, w, rs);
    pts.push([w, P]);
    if (P > peak) {
      peak = P;
      wPeak = w;
    }
  }
  return { pts, peak, wPeak };
}

/** ペリー・ロバートソンの式(縁が初めて降伏する力)。答え合わせ用 */
export function perry(lam: number, e0: number) {
  const L = lengthOf(lam);
  const eta = (e0 * L * (B / 2)) / (R * R);
  const l2 = lam * lam;
  const b = 1 + eta + l2;
  return (b - Math.sqrt(b * b - 4 * l2)) / (2 * l2);
}
