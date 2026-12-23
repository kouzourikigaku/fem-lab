/** くわしく「模型の作り方」(2Dか3Dか・要素・支え・切り出し・荷重)の計算。長さ mm・力 N・応力 N/mm² を基本にし、図に出す単位は名前に付ける */
import { beamBC } from '../physics/support.ts';
import { solveStrip } from '../physics/strip2d.ts';

export const ES = 205000;
/** 図でくり返し使う鋼の桁(H-600×300×12×20) */
export const H6 = { H: 600, B: 300, tw: 12, tf: 20 };
export const I6 = (H6.B * H6.H ** 3 - (H6.B - H6.tw) * (H6.H - 2 * H6.tf) ** 3) / 12;
export const Z6 = I6 / (H6.H / 2);

/** 両端で支えた長さ 1 の区間に、曲げ m(x) がかかったときのたわみの形(下が正)。n+1 点、単位は m の単位 × 長さ² ÷ EI */
export function deflOf(m: (x: number) => number, n = 60) {
  const th = [0];
  const y = [0];
  for (let i = 1; i <= n; i++) {
    th.push(th[i - 1] - (m((i - 1) / n) + m(i / n)) / 2 / n);
    y.push(y[i - 1] + (th[i - 1] + th[i]) / 2 / n);
  }
  return y.map((v, i) => v - (y[n] * i) / n);
}
/** 点の列 a を 0〜1 の位置 x で読む */
export const read = (a: ArrayLike<number>, x: number) => {
  const q = Math.max(0, Math.min(1, x)) * (a.length - 1);
  const i = Math.min(a.length - 2, Math.floor(q));
  return a[i] + (a[i + 1] - a[i]) * (q - i);
};

// ---- 1. 2Dか3Dか
/** 根元を固定した壁(1 m・kN の単位)。高さ H、厚さ t、上の縁に線の荷重 p */
export const WALL = { H: 5, t: 0.5, E: 25e6, nu: 0.2, p: 20 };
/**
 * 長い壁の上の縁を、幅 b だけ横に押したときの、上の縁の動き f(z)(m)。
 * 縦の形を「上の縁を押した片持ち」の形 φ(y) に決め、奥行きの向きの形 f(z) を板の釣り合いから解く(カントロビッチの方法)。
 */
export function wallEdge(b: number, zs: number[], o = WALL) {
  const { H, t, E, nu, p } = o;
  const D = (E * t ** 3) / (12 * (1 - nu * nu));
  // φ = (3Hy² − y³)/(2H³)。∫φ''², ∫φ², ∫φ'², ∫φφ''
  const A = 3 / H ** 3;
  const C = (33 / 140) * H;
  const S = 6 / (5 * H);
  const B = 1.5 / H - S; // 部分積分: [φφ'] − ∫φ'²
  const g = 2 * ((1 - nu) * S - nu * B);
  const c = b / 2;
  const n = 700;
  const kMax = 30 / H;
  const dk = kMax / n;
  return zs.map((z) => {
    let s = 0;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) * dk;
      s += ((Math.sin(k * c) / k) * Math.cos(k * z) * dk) / (C * k ** 4 + g * k * k + A);
    }
    return ((2 * p) / (Math.PI * D)) * s;
  });
}
/** 2D(奥行き 1 m あたりの片持ち梁。平面ひずみ)の上の縁の動き(m) */
export const wall2D = (o = WALL) => (o.p * o.H ** 3 * 12 * (1 - o.nu ** 2)) / (3 * o.E * o.t ** 3);
/** 3D ÷ 2D(荷重の真ん中) */
export const wallRatio = (b: number, o = WALL) => wallEdge(b, [0], o)[0] / wall2D(o);

/** 上から σ で押した塊の、奥行きの応力と縮み。free: 奥行きにふくらむ自由さ(0 = 止めた、1 = 自由) */
export const SQUEEZE = { s: 100, nu: 0.3, E: ES };
export function squeeze(free: number) {
  const { s, nu, E } = SQUEEZE;
  const sz = nu * s * (1 - free);
  return { sz, ey: (s - nu * sz) / E, ez: (free * nu * s) / E, ratio: 1 - nu * nu * (1 - free) };
}

// ---- 2. どの要素か
export const P6 = 450e3;
/** 真ん中に P を載せた梁(長さ L mm)のたわみ: 曲げの分とせん断の分 */
export function shearShare(L: number) {
  const G = ES / 2.6;
  const Aw = H6.tw * (H6.H - 2 * H6.tf);
  const db = (P6 * L ** 3) / (48 * ES * I6);
  const ds = (P6 * L) / (4 * G * Aw);
  return { db, ds, share: ds / (db + ds) };
}
/** 上の板に、脚が2列(真ん中から e mm、1列あたり q N/mm)。板の付け根の応力と、桁の曲げの応力 */
export const LEGS = { q: 60, L: 6000, eMax: 130 };
export function flange(e: number) {
  const arm = Math.max(0, e - H6.tw / 2);
  return { arm, plate: (6 * LEGS.q * arm) / H6.tf ** 2, beam: (2 * LEGS.q * LEGS.L ** 2) / 8 / Z6 };
}
/** 中から圧力 p を受ける管(外の半径 R)。内の半径 a のときの、まわりの向きの応力(ラメの式) */
export const PIPE = { R: 500, p: 10 };
export function pipe(a: number) {
  const { R, p } = PIPE;
  const k = (p * a * a) / (R * R - a * a);
  const at = (r: number) => k * (1 + (R * R) / (r * r));
  const mean = (p * a) / (R - a);
  return { at, inner: at(a), outer: at(R), mean, ratio: at(a) / mean };
}

// ---- 3. 支えと接合
/** 両端の曲げ m(固定のときの値 PL/8 を 1)。kN・m と mm */
export const SPAN = 6;
export const PK = 450;
export function endHold(t: number) {
  const full = (PK * SPAN) / 8;
  const end = full * t;
  const mid = (PK * SPAN) / 4 - end;
  const pin = (P6 * 6000 ** 3) / (48 * ES * I6);
  /** 端の回転ばねの硬さ α = kL/EI */
  const alpha = t >= 1 ? Infinity : (2 * t) / (1 - t);
  return { end, mid, defl: pin * (1 - 0.75 * t), alpha, check: beamBC(alpha, alpha) };
}
export const HEAT = { dT: 30, a: 12e-6, L: 6000 };
export const HEAT_FREE = HEAT.a * HEAT.dT * HEAT.L;
/** 端が u mm 動けたときに残る押す応力 */
export const heatStress = (u: number) => (ES * (HEAT_FREE - u)) / HEAT.L;

// ---- 4. どこまで切り出すか
export const GROUND = { H: 10, b: 2, q: 100, E: 30000, nu: 0.3, ny: 10 };
export const CUT = { min: 3, max: 40 };
const strips = new Map<number, ReturnType<typeof solveStrip>>();
/** 切り口までの距離 L(m、1 m ごと)の地盤を解く。側面は横だけ止める */
export function strip(L: number) {
  const k = Math.round(L);
  let r = strips.get(k);
  if (!r) strips.set(k, (r = solveStrip({ ...GROUND, L: k, nx: k * 2, side: 'roller' })));
  return r;
}
/** 建物の真ん中の沈下(mm) */
export const settle = (L: number) => -strip(L).disp(0, GROUND.ny)[1] * 1000;

/** 真ん中から左へ寄せた荷重(左の支えから a m)。実物(1つ)と、半分の模型(鏡に映して2つ) */
export const MIRROR = { P: 100, L: 6 };
export function mirror(a: number) {
  const { P, L } = MIRROR;
  const b = L - a;
  const real = (x: number) => (x <= a ? (P * b * x) / L : (P * a * (L - x)) / L);
  const half = (x: number) => (P / 2) * Math.min(x, L - x, a);
  return { real, half, maxReal: (P * a * b) / L, maxHalf: (P * a) / 2, RA: (P * b) / L, RB: (P * a) / L };
}

// ---- 5. 荷重の置き方
/** 合計 450 kN を、真ん中の幅 b m に広げたときの、真ん中の曲げ(kN・m) */
export const spread = (b: number) => ((PK * SPAN) / 4) * (1 - b / (2 * SPAN));
/** 2つの間(各 L m)に渡した梁。左の端から a m まで w kN/m を載せる */
export const TWO = { L: 6, w: 50 };
export function twoSpan(a: number) {
  const { L, w } = TWO;
  const part = (s: number) => (w * ((s * s * L * L) / 2 - s ** 4 / 4)) / (4 * L * L); // ∫ x(L² − x²)/(4L²)
  const a1 = Math.min(a, L);
  const a2 = Math.max(0, a - L);
  const MB = -(part(a1) + part(L) - part(L - a2));
  const RA = w * a1 * (1 - a1 / (2 * L)) + MB / L;
  // 右の間(左端 = 中の支え)
  const VB = w * a2 * (1 - a2 / (2 * L)) - MB / L;
  const m = (x: number) => {
    if (x <= L) {
      const on = Math.min(x, a1);
      return RA * x - w * on * (x - on / 2);
    }
    const s = x - L;
    const on = Math.min(s, a2);
    return MB + VB * s - w * on * (s - on / 2);
  };
  return { MB, mid: m(L / 2), m, RA };
}
