/**
 * 映像5 の題材: 溶接 H形鋼 H-600×300×12×20(フィレットなし)、長さ 6 m、両端を支えて真ん中を押す梁(強軸まわりの曲げ)。
 * - 断面の性質(I・降伏モーメント My・全塑性モーメント Mp)
 * - ファイバー(繊維)モデル: 断面を細い繊維に分け、各繊維は 完全弾塑性(σ = E ε、|σ| ≦ σy)。断面は平らなまま(平面保持)。
 * - 4つの表し方(ビーム・ファイバー・シェル・ソリッド)で、同じ梁を分けたときの要素と未知数の数(目安)
 * 応力は σy を 1、曲率は 初めて降伏する曲率 κy を 1、曲げモーメントは My を 1 とした比で扱う(σy の値によらない)。
 */

export const SEC = { H: 600, B: 300, tw: 12, tf: 20 };
export const SPAN = 6000;

const hw = SEC.H - 2 * SEC.tf;
/** 断面二次モーメント(mm⁴)、断面係数、塑性断面係数 */
export const I = (SEC.B * SEC.H ** 3 - (SEC.B - SEC.tw) * hw ** 3) / 12;
export const Z = I / (SEC.H / 2);
export const ZP = 2 * SEC.B * SEC.tf * ((SEC.H - SEC.tf) / 2) + (SEC.tw * hw ** 2) / 4;
/** 形状係数 Mp/My */
export const SHAPE = ZP / Z;
/**
 * 実験室で絶対値を併記するときの鋼の降伏点(N/mm²。SS400 相当の 235)。計算そのものは比で扱うので、この値には依らない。
 * 降伏モーメント My(kN·m)と、真ん中の1点の荷重で My になる荷重 P(kN、P = 4My/L)
 */
export const FY = 235;
export const MY_KNM = (FY * Z) / 1e6;
export const P_MY_KN = (4 * MY_KNM) / (SPAN / 1000);

/** 断面の繊維。y は中立軸からの高さ(mm、上が正)、a は面積(mm²)、z は幅方向の中心(mm)、w・h は繊維の幅と高さ */
export interface Fiber {
  y: number;
  z: number;
  w: number;
  h: number;
  a: number;
  part: 'flange' | 'web';
}

/** 断面を繊維に分ける。nf: フランジの幅の分け数、nt: フランジの厚みの分け数、nw: ウェブの高さの分け数 */
export function fibers(nf = 12, nt = 2, nw = 28): Fiber[] {
  const out: Fiber[] = [];
  for (const s of [1, -1]) {
    for (let j = 0; j < nt; j++) {
      const h = SEC.tf / nt;
      const y = s * (SEC.H / 2 - h * (j + 0.5));
      for (let i = 0; i < nf; i++) {
        const w = SEC.B / nf;
        out.push({ y, z: -SEC.B / 2 + w * (i + 0.5), w, h, a: w * h, part: 'flange' });
      }
    }
  }
  for (let j = 0; j < nw; j++) {
    const h = hw / nw;
    out.push({ y: -hw / 2 + h * (j + 0.5), z: 0, w: SEC.tw, h, a: SEC.tw * h, part: 'web' });
  }
  return out;
}

/** 曲率 k(κy を 1)のときの、高さ y の繊維の応力(σy を 1、圧縮を正。上が縮む曲げ = 正の曲率) */
export function fiberStress(k: number, y: number) {
  const s = (k * y) / (SEC.H / 2);
  return Math.max(-1, Math.min(1, s));
}

/** 曲率 k(κy を 1)のときの曲げモーメント(My を 1) */
export function momentOf(k: number, fs: Fiber[] = FIB): number {
  let m = 0;
  for (const f of fs) m += fiberStress(k, f.y) * f.a * f.y;
  return m / Z;
}
const FIB = fibers(24, 8, 120);

/** 曲げモーメント m(My を 1)になる曲率(κy を 1)。m が全塑性に近いと大きくなる。m ≧ Mp なら Infinity */
export function curvatureOf(m: number): number {
  const s = Math.sign(m);
  const a = Math.abs(m);
  if (a <= 1) return m;
  if (a >= momentOf(1e6)) return s * Infinity;
  let lo = 1;
  let hi = 2;
  while (momentOf(hi) < a) hi *= 2;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (momentOf(mid) < a) lo = mid;
    else hi = mid;
  }
  return (s * (lo + hi)) / 2;
}

/**
 * 真ん中を押す梁のたわみ(真ん中のたわみを、弾性のまま My に達したときの値で 1 とする)。
 * p: 真ん中の曲げモーメント(My を 1)。plastic = true ならファイバーの曲率(降伏すると大きくなる)で積分する。
 * 返り値は x(0〜1、梁の左端から右端)ごとのたわみ(下向きを正)。
 */
export function deflection(p: number, plastic: boolean, n = 120): Float64Array {
  // 曲率の分布: M(x) = p × (1 − |2x − 1|)
  const kap = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const m = p * (1 - Math.abs((2 * i) / n - 1));
    kap[i] = plastic ? Math.min(curvatureOf(m), 60) : m;
  }
  // 下向きのたわみ d は d'' = −κ。両端で 0
  const slope = new Float64Array(n + 1);
  const d = new Float64Array(n + 1);
  const dx = 1 / n;
  for (let i = 1; i <= n; i++) slope[i] = slope[i - 1] - ((kap[i - 1] + kap[i]) / 2) * dx;
  for (let i = 1; i <= n; i++) d[i] = d[i - 1] + ((slope[i - 1] + slope[i]) / 2) * dx;
  const dEnd = d[n];
  // 弾性で p = 1 のとき、真ん中のたわみは 1/12(この単位)。12 を掛けて 1 にそろえる
  for (let i = 0; i <= n; i++) d[i] = (d[i] - dEnd * (i / n)) * 12;
  return d;
}

export type ElemType = 'beam' | 'fiber' | 'shell' | 'solid';

/**
 * 同じ梁を分けたときの、要素と節点と未知数の数(目安)。
 * size: シェル・ソリッドの要素の大きさ(mm)。ビームは 500 mm ごと。ソリッドは板厚を layers 層に分ける。
 */
export function counts(type: ElemType, size = 50, layers = 2) {
  if (type === 'beam' || type === 'fiber') {
    const ne = Math.round(SPAN / 500);
    const nodes = ne + 1;
    return { elems: ne, nodes, dof: nodes * 6, fibers: type === 'fiber' ? fibers().length : 0 };
  }
  const nx = Math.ceil(SPAN / size);
  const nb = 2 * Math.ceil(SEC.B / 2 / size); // ウェブの位置に節点が来るよう偶数
  if (type === 'shell') {
    // 板の厚みの真ん中の面: フランジ(幅 B)2枚と、ウェブ(フランジの中心間 H − tf)
    const nw = Math.ceil((SEC.H - SEC.tf) / size);
    const perCut = 2 * (nb + 1) + (nw - 1);
    const nodes = (nx + 1) * perCut;
    return { elems: nx * (2 * nb + nw), nodes, dof: nodes * 6, fibers: 0 };
  }
  const nw = Math.ceil(hw / size);
  const perCut = 2 * (nb + 1) * (layers + 1) + (nw - 1) * (layers + 1);
  const nodes = (nx + 1) * perCut;
  return { elems: nx * (2 * nb * layers + nw * layers), nodes, dof: nodes * 3, fibers: 0 };
}
