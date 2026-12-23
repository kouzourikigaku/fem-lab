/** くわしく「現実をどこまで入れるか」(降伏・コンクリートと土・押す力・離れる・揺れ・施工の順序)の計算 */
import { DT, GROUND_ACC, spectrum, towerHistory } from '../physics/dyn.ts';
import { footingContact } from '../physics/footing.ts';
import { amp, baseMoment } from '../physics/geom.ts';
import { FY, MY_KNM, P_MY_KN, SHAPE, curvatureOf, deflection, fiberStress } from '../physics/hbeam.ts';
import { hSection, propRemoval, stageShare } from '../physics/stage.ts';
import { ES, I6 } from './calc-shape.ts';

// ---- 6. 鋼の降伏と耐力
export const PY = P_MY_KN;
export const PU = P_MY_KN * SHAPE;
/** 真ん中のたわみ(mm)。P は kN */
const D_MY = ((P_MY_KN * 1e3) * 6000 ** 3) / (48 * ES * I6);
const memo = new Map<number, Float64Array>();
/** 真ん中を P で押した桁の、弾塑性のたわみの形(0〜1 の 121 点、mm) */
export function beamShape(P: number) {
  const k = Math.round(Math.min(P / PY, SHAPE * 0.9995) * 2000);
  let s = memo.get(k);
  if (!s) memo.set(k, (s = deflection(k / 2000, true).map((x) => x * D_MY)));
  return s;
}
export const beamD = (P: number) => beamShape(P)[60];
export const beamLinear = (P: number) => (P / PY) * D_MY;
export const beamLine: [number, number][] = Array.from({ length: 71 }, (_, i) => {
  const P = PU * 0.9995 * Math.min(1, (i / 70) ** 0.7);
  return [beamD(P), P];
});
/** 断面の応力(降伏を 1)。x = 0〜1 の位置、y = 断面の真ん中からの高さ(mm、下が正) */
export function beamStress(P: number, x: number) {
  const m = Math.min(P / PY, SHAPE * 0.9995) * (1 - Math.abs(2 * x - 1));
  const k = curvatureOf(m);
  return (y: number) => fiberStress(k, y);
}
/** 両端を固定した梁に、等しく分けた重さ w(kN/m)。端 → 真ん中の順に、断面の全部が降伏する */
export const FIX = { L: 6, Mp: MY_KNM * SHAPE };
export const W1 = (12 * FIX.Mp) / FIX.L ** 2;
export const W2 = (16 * FIX.Mp) / FIX.L ** 2;
export function fixed(w: number) {
  const { L, Mp } = FIX;
  const end = Math.min((w * L * L) / 12, Mp);
  const mid = (w * L * L) / 8 - end;
  const k = 1e12 / (384 * ES * I6); // kN/m・m⁴ → mm(w[kN/m = N/mm] × L⁴[mm⁴])
  const a = Math.min(w, W1);
  const defl = (a * L ** 4 + 5 * (w - a) * L ** 4) * k;
  /** 位置 x(0〜1)のたわみの形(mm) */
  const shape = (x: number) => 16 * a * L ** 4 * k * (x * (1 - x)) ** 2 + 16 * (w - a) * L ** 4 * k * (x - 2 * x ** 3 + x ** 4);
  const m = (x: number) => -end + (w * L * L * x * (1 - x)) / 2;
  return { end, mid, defl, shape, m, stage: w >= W2 - 1e-9 ? 2 : w >= W1 - 1e-9 ? 1 : 0 };
}

// ---- 7. コンクリートと地盤
/** 鉄筋コンクリートの梁 300×600、鉄筋 3本(1,520 mm²)、長さ 6 m、真ん中に P */
export const RC = { b: 300, h: 600, d: 540, As: 1520, Ec: 25000, n: 8, ft: 3, L: 6000, max: 90 };
const Ig = (RC.b * RC.h ** 3) / 12;
export const X_CR = (() => {
  const a = RC.b / 2;
  const c = RC.n * RC.As;
  return (-c + Math.sqrt(c * c + 4 * a * c * RC.d)) / (2 * a);
})();
export const ICR = (RC.b * X_CR ** 3) / 3 + RC.n * RC.As * (RC.d - X_CR) ** 2;
export const IG = Ig;
export const M_CR = (RC.ft * RC.b * RC.h ** 2) / 6 / 1e6;
export const P_CR = (4 * M_CR) / (RC.L / 1000);
/** 曲げ m(kN・m)のときの、効いている曲がりにくさ(ブランソンの式) */
export const effI = (m: number) => {
  const r = Math.min(1, M_CR / Math.max(1e-9, m)) ** 3;
  return r * Ig + (1 - r) * ICR;
};
export function rc(P: number) {
  const n = 60;
  const L = RC.L;
  const mAt = (x: number) => ((P / 2) * Math.min(x, 1 - x) * L) / 1000;
  const kap = Array.from({ length: n + 1 }, (_, i) => (mAt(i / n) * 1e6) / (RC.Ec * effI(mAt(i / n))));
  const dx = L / n;
  const th = [0];
  const y = [0];
  for (let i = 1; i <= n; i++) {
    th.push(th[i - 1] - ((kap[i - 1] + kap[i]) / 2) * dx);
    y.push(y[i - 1] + ((th[i - 1] + th[i]) / 2) * dx);
  }
  const shape = y.map((v, i) => v - (y[n] * i) / n);
  const mid = shape[n / 2];
  const linear = (P * 1e3 * L ** 3) / (48 * RC.Ec * Ig);
  const m = mAt(0.5);
  const steel = m > M_CR ? (RC.n * m * 1e6 * (RC.d - X_CR)) / ICR : (RC.n * m * 1e6 * (RC.d - RC.h / 2)) / Ig;
  return { shape, mid, linear, ratio: P ? mid / linear : 1, m, mAt, steel, crack: m > M_CR ? 0.5 - M_CR / m / 2 : 0 };
}
/** 乾いた砂。まわりから s3(kN/m²)で押さえたときに、壊れる縦の応力 */
export const SAND = { phi: 30, min: 25, max: 100 };
export const KP = Math.tan(((45 + SAND.phi / 2) * Math.PI) / 180) ** 2;
export const sand = (s3: number) => KP * s3;

// ---- 8. 押す力と変形
export const PUSH = { max: 0.7 };
export const pushAmp = (p: number) => ({ amp: amp(p), base: baseMoment(p) });
/** 両端を横に止めた鋼の板(長さ 2 m、幅 1 m、厚さ 12 mm)。真ん中の荷重 P(kN) */
export const STRIP = { L: 2000, b: 1000, t: 12, max: 5 };
export function membrane(P: number) {
  const { L, b, t } = STRIP;
  const I = (b * t ** 3) / 12;
  const k1 = (Math.PI ** 4 * ES * I) / (2 * L ** 3);
  const k3 = (Math.PI ** 4 * ES * b * t) / (8 * L ** 3);
  let w = 0;
  for (let i = 0; i < 60; i++) w -= (k3 * w ** 3 + k1 * w - P * 1e3) / (3 * k3 * w * w + k1);
  return { w, linear: (P * 1e3) / k1, N: (ES * b * t * (Math.PI * w) ** 2) / (4 * L * L) / 1e3, bendPart: (k1 * w) / 1e3, pullPart: (k3 * w ** 3) / 1e3 };
}

// ---- 10. 離れる・滑る
export const BASE = { B: 2, N: 100, n: 40, k: 20000, max: 0.8 };
/** 重さの位置 e(真ん中から m)。離れる計算と、つないだままの計算 */
export function footing(e: number) {
  const { B, N, n, k } = BASE;
  const r = footingContact({ B, n, k, N, M: N * e });
  const bonded = r.x.map((x) => (N / n) * (1 + (12 * e * x) / (B * B * (1 - 1 / (n * n)))));
  return { ...r, bonded, max: Math.max(...r.R) * (n / B), maxBonded: Math.max(...bonded) * (n / B), pull: -Math.min(0, Math.min(...bonded)) * (n / B), off: r.contact.filter((c) => !c).length / n };
}
/** 2枚重ねた鋼の梁(各 高さ 150・幅 200、長さ 4 m)、真ん中に 100 kN。締める力 c(kN/m)と摩擦 0.4 */
export const PLY = { h: 150, b: 200, L: 4000, P: 100e3, mu: 0.4, max: 800 };
export function ply(c: number) {
  const { h, b, L, P, mu } = PLY;
  const I1 = (b * h ** 3) / 12;
  const need = (3 * P) / (8 * h);
  const q = Math.min(need, mu * c);
  const one = (P * L ** 3) / (48 * ES * 8 * I1);
  const defl = ((P - 2 * q * h) * L ** 3) / (48 * ES * 2 * I1);
  // 重ねた面のずれ(端): 上下の梁の曲がりの差 − 軸の伸びの差
  const th = ((P - 2 * q * h) * L ** 2) / (16 * ES * 2 * I1);
  const slip = th * h - (2 * q * (L / 2) ** 2) / (2 * ES * b * h);
  return { need, q, one, defl, ratio: defl / one, slip: Math.max(0, slip), clampNeed: need / mu };
}

// ---- 11. 揺れ
export const SWAY = { T: 1, h: 0.05 };
/** 重り 2 t を、鋼管(外径 216、厚さ 8)の柱の上に載せた。高さ H(m)の周期 */
export const POLE = { m: 2000, D: 216.3, t: 8, min: 2, max: 9 };
const Ip = (Math.PI / 64) * (POLE.D ** 4 - (POLE.D - 2 * POLE.t) ** 4);
export const poleT = (H: number) => 2 * Math.PI * Math.sqrt((POLE.m * H ** 3) / (3 * ES * 1e6 * Ip * 1e-12));
export const poleH = (T: number) => ((3 * ES * 1e6 * Ip * 1e-12) / POLE.m * (T / (2 * Math.PI)) ** 2) ** (1 / 3);
export const SPEC = (() => {
  const Ts = Array.from({ length: 96 }, (_, i) => 0.1 + i * 0.02);
  return spectrum(Ts).map((s) => [s.T, s.sa] as [number, number]);
})();
export const accAt = (T: number) => spectrum([T])[0].sa;
/** 1質点の時刻歴(地面に対する動き、m) */
export function sway(T: number, h = 0.05) {
  const w = (2 * Math.PI) / T;
  const out = new Float64Array(GROUND_ACC.length);
  let [u, v, a] = [0, 0, -GROUND_ACC[0]];
  const c = 2 * h * w;
  const kh = w * w + (2 * c) / DT + 4 / DT ** 2;
  for (let i = 1; i < out.length; i++) {
    const p = -GROUND_ACC[i] + (4 / DT ** 2) * u + (4 / DT) * v + a + c * ((2 / DT) * u + v);
    const un = p / kh;
    const vn = (2 / DT) * (un - u) - v;
    a = (4 / DT ** 2) * (un - u) - (4 / DT) * v - a;
    u = un;
    v = vn;
    out[i] = u;
  }
  return out;
}
export const TOWER = { T: 0.8, H: 3.5 };
export const HIST = towerHistory(TOWER.T);

// ---- 12. 既設と施工の順序
export const JACK = { W: 600, P: 400 };
/** before = 補強を付けるときに、既設の柱に残っている重さの割合 */
export const share = (before: number) => stageShare({ k1: 1, k2: 1, W: JACK.W, P: JACK.P, before });
export const PROP = { w: 40, L: 6 };
/** 支えを、最後に要る下げ量の t 倍だけ下げた */
export function prop(t: number) {
  const { w, L } = PROP;
  const p = propRemoval(PROP);
  const M = p.Mmid_cont + (p.Mmid_after - p.Mmid_cont) * t;
  const full = (5 * w * (2 * L * 1000) ** 4) / (384 * ES * I6);
  const R = p.R * (1 - t);
  const m = (x: number) => w * x * (L - x / 2) - (R / 2) * Math.min(x, 2 * L - x);
  /** 下がりの形(mm)、x = 0〜1 */
  const shape = (x: number) => {
    const y = Math.min(x, 1 - x);
    return full * ((16 / 5) * (x - 2 * x ** 3 + x ** 4)) - full * (1 - t) * (3 * y - 4 * y ** 3);
  };
  return { R, M, full, drop: full * t, m, shape, before: p.Mmid_cont, after: p.Mmid_after };
}
export const RUST = { max: 14, s0: 85 };
/** 上下の板が、外の面から c mm 減った */
export function rust(c: number) {
  const s = hSection({ H: 600 - 2 * c, B: 300, tw: 12, tf: 20 - c });
  const s0 = hSection({ H: 600, B: 300, tw: 12, tf: 20 });
  return { Z: s.Z, Z0: s0.Z, ratio: s0.Z / s.Z, stress: (RUST.s0 * s0.Z) / s.Z, slender: (300 - 12) / 2 / (20 - c), tf: 20 - c };
}
export { FY, SHAPE };
