/**
 * 映像3「材料の非線形」の計算。
 * - 並んだ3本のバネ(真ん中は硬さ 2k、両側は k。どれも同じ力 Fy で降伏し、その後は力が増えない完全弾塑性)。
 *   単位は k = 1・Fy = 1(変位は Fy/k、力は Fy)。
 * - 鋼のバネ1本の力と伸び(弾性 → 降伏 → 塑性 → 除荷で残る伸び)
 * - 梁(映像5 と同じ H形鋼)の荷重とたわみ: 線形と弾塑性(ファイバー)
 * - 荷重を刻んで繰り返し解く(ニュートン法)の手順
 */
import { SHAPE, deflection } from './hbeam.ts';

/** 並んだバネ: 変位 u のときの各バネの力と合計 */
export function parallel(u: number) {
  const fm = Math.min(2 * u, 1);
  const fs = Math.min(u, 1);
  return { fm, fs, P: fm + 2 * fs };
}
/** 並んだバネ: 合計 P のときの変位(P ≧ 3 では決まらない = 耐力) */
export function parallelU(P: number) {
  if (P <= 2) return P / 4;
  if (P < 3) return (P - 1) / 2;
  return Infinity;
}
/** 1本目が降伏する荷重・耐力 */
export const PAR_FIRST = 2;
export const PAR_ULT = 3;

/** 鋼の力と伸び(εy を 1)。e: 引いた伸び、unload: 最大の伸びから戻した量 */
export function steel(eMax: number, back = 0) {
  const sMax = Math.min(1, eMax);
  // 戻すときは弾性の傾きで下がる(力 0 まで)
  const s = Math.max(0, sMax - back);
  const e = eMax - (sMax - s);
  return { s, e, residual: Math.max(0, eMax - sMax) };
}

/** 梁: 真ん中の曲げモーメント p(My を 1)のときの、真ん中のたわみ(弾性で My のとき 1) */
export function beamDefl(p: number, plastic: boolean) {
  if (!plastic) return p;
  return deflection(Math.min(p, SHAPE * 0.9995), true, 120)[60];
}

/** 梁の荷重とたわみの表(弾塑性)。p は 0 から耐力の手前まで */
export function beamCurve(n = 60): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const p = (SHAPE * 0.999 * i) / n;
    out.push([beamDefl(p, true), p]);
  }
  return out;
}

/** 表からたわみ d のときの荷重 p と、その点の傾き(硬さ) */
export function curveAt(tab: [number, number][], d: number) {
  let k = 0;
  while (k + 2 < tab.length && tab[k + 1][0] < d) k++;
  const [d0, p0] = tab[k];
  const [d1, p1] = tab[k + 1];
  const slope = (p1 - p0) / Math.max(1e-9, d1 - d0);
  return { p: p0 + slope * (d - d0), slope };
}

/**
 * 荷重を刻んで解く(荷重制御のニュートン法)。steps: 目標の荷重の列。
 * 返り値: 折れ線の点(たわみ, 荷重)と、各ステップの繰り返しの回数
 */
export function newton(tab: [number, number][], steps: number[], tol = 1e-4) {
  const path: [number, number][] = [[0, 0]];
  const iters: number[] = [];
  let d = 0;
  for (const P of steps) {
    let n = 0;
    for (; n < 30; n++) {
      const { p, slope } = curveAt(tab, d);
      if (Math.abs(P - p) < tol) break;
      // 今の点の傾きで、目標の荷重まで進む(予測)→ 実際の曲線へ戻る(修正)
      const dn = d + (P - p) / Math.max(slope, 1e-3);
      path.push([dn, P]);
      d = dn;
      path.push([d, curveAt(tab, d).p]);
    }
    iters.push(n);
  }
  return { path, iters };
}

/**
 * 並んだ完全弾塑性のばね(同じ変位で動く)。合計の力 P のときの、各ばねの力と変位。
 * 硬さ k、降伏の力 fy。耐力 ult = Σfy(P ≥ ult では変位が決まらない = Infinity)。
 */
export function shareParallel(k: number[], fy: number[], P: number) {
  const ult = fy.reduce((s, v) => s + v, 0);
  if (P >= ult) return { f: fy.slice(), u: Infinity, ult, yielded: fy.map(() => true) };
  // 変位 u で、ばねの力の合計 = P になる u を、降伏の順に区切って求める
  const uy = k.map((ki, i) => fy[i] / ki);
  const order = uy.map((v, i) => [v, i] as [number, number]).sort((a, b) => a[0] - b[0]);
  let u = 0;
  for (let n = 0; n <= order.length; n++) {
    // n 本が降伏済み
    const done = new Set(order.slice(0, n).map(([, i]) => i));
    const Fd = [...done].reduce((s, i) => s + fy[i], 0);
    const Ke = k.reduce((s, ki, i) => s + (done.has(i) ? 0 : ki), 0);
    const uNext = n < order.length ? order[n][0] : Infinity;
    const cand = (P - Fd) / Ke;
    if (cand <= uNext) {
      u = cand;
      break;
    }
  }
  const f = k.map((ki, i) => Math.min(fy[i], ki * u));
  return { f, u, ult, yielded: f.map((fi, i) => fi >= fy[i] - 1e-12) };
}
