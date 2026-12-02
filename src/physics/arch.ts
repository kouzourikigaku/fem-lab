/**
 * 浅いアーチ(2本の棒を山形に組んだ模型。11章「非線形の解き方」)。弾性・大変形(形の非線形)、1自由度。
 *
 * 2本の棒(水平の長さ a、高さ h、軸の硬さ EA)の頂点を、下向きに v だけ押し下げる。
 * 棒の長さ L(v) = √(a² + (h − v)²)、もとの長さ L0。棒の軸の力(圧縮を正)N = EA (L0 − L)/L0。
 * 頂点の釣り合い: P(v) = 2 N (h − v)/L。v = 0(元の形)・h(平ら)・2h(裏返った形)で P = 0。
 * 押していくと荷重は頂上(限界点)まで増え、その先は下がり(負にもなる)、裏返った先でまた増える。
 * 解き方の比べ: 荷重制御・変位制御・弧長法。どれも、各ステップで収束したか・反復の回数・残り(釣り合いのずれ)を返す。
 * 接線の硬さ dP/dv は負の値もそのまま使う(下限で切らない)。
 */
export const ARCH = { a: 1, h: 0.1, EA: 1 };

const L0 = Math.hypot(ARCH.a, ARCH.h);
/** 押し下げ v のときに釣り合う荷重 */
export function archP(v: number) {
  const L = Math.hypot(ARCH.a, ARCH.h - v);
  const N = (ARCH.EA * (L0 - L)) / L0;
  return (2 * N * (ARCH.h - v)) / L;
}
/** 接線の硬さ dP/dv(数値微分) */
export function archK(v: number) {
  const d = 1e-7;
  return (archP(v + d) - archP(v - d)) / (2 * d);
}

export interface Step {
  P: number;
  v: number;
  iters: number;
  residual: number;
  converged: boolean;
}

const TOL = 1e-10;
const MAXIT = 30;

/** 荷重制御: 荷重 P を指定し、釣り合う v をニュートン法で探す(前のステップの v から) */
export function solveLoadControl(Ps: number[]): Step[] {
  let v = 0;
  return Ps.map((P) => {
    // 前のステップが収束しなかったら、最後に収束した所から始める
    const v0 = v;
    let it = 0;
    let r = archP(v) - P;
    for (; it < MAXIT && Math.abs(r) > TOL; it++) {
      const k = archK(v);
      if (Math.abs(k) < 1e-14) break;
      v -= r / k;
      r = archP(v) - P;
    }
    const converged = Math.abs(r) <= TOL && Number.isFinite(v);
    const out = { P, v, iters: it, residual: Math.abs(r), converged };
    if (!converged) v = v0;
    return out;
  });
}

/** 変位制御: v を指定して、釣り合う荷重を出す(この1自由度の模型では、そのまま P(v)) */
export function solveDispControl(vs: number[]): Step[] {
  return vs.map((v) => ({ P: archP(v), v, iters: 0, residual: 0, converged: true }));
}

/**
 * 弧長法: (v, P) の平面で、前の点から一定の距離 ds(v は h、P は頂上の目安で割って無次元)だけ進んだ所で釣り合う点を探す。
 * 予測は接線の向き(前に進む向きを保つ)、修正は2つの式(釣り合いと距離)をニュートン法で同時に解く。
 */
export function solveArcLength(ds: number, n: number): Step[] {
  const vs = ARCH.h;
  const Ps = Math.abs(archP(ARCH.h * 0.42)) || 1;
  let v = 0;
  let P = 0;
  let dir: [number, number] = [1, archK(0) * (vs / Ps)];
  const norm = (d: [number, number]) => {
    const l = Math.hypot(d[0], d[1]);
    return [d[0] / l, d[1] / l] as [number, number];
  };
  dir = norm(dir);
  const out: Step[] = [];
  for (let s = 0; s < n; s++) {
    // 無次元の座標 (x, y) = (v/vs, P/Ps)
    const x0 = v / vs;
    const y0 = P / Ps;
    let x = x0 + ds * dir[0];
    let y = y0 + ds * dir[1];
    let it = 0;
    let r1 = archP(x * vs) / Ps - y;
    let r2 = (x - x0) ** 2 + (y - y0) ** 2 - ds * ds;
    for (; it < MAXIT && (Math.abs(r1) > TOL || Math.abs(r2) > TOL); it++) {
      const a11 = (archK(x * vs) * vs) / Ps;
      const a12 = -1;
      const a21 = 2 * (x - x0);
      const a22 = 2 * (y - y0);
      const det = a11 * a22 - a12 * a21;
      if (Math.abs(det) < 1e-16) break;
      const dx = (-r1 * a22 + r2 * a12) / det;
      const dy = (-a11 * r2 + a21 * r1) / det;
      x += dx;
      y += dy;
      r1 = archP(x * vs) / Ps - y;
      r2 = (x - x0) ** 2 + (y - y0) ** 2 - ds * ds;
    }
    const conv = Math.abs(r1) <= TOL && Math.abs(r2) <= TOL;
    const nd = norm([x - x0, y - y0]);
    // 前に進む向きを保つ(戻らない)
    dir = nd[0] * dir[0] + nd[1] * dir[1] < 0 ? [-nd[0], -nd[1]] : nd;
    v = x * vs;
    P = y * Ps;
    out.push({ P, v, iters: it, residual: Math.abs(r1 * Ps), converged: conv });
    if (!conv) break;
  }
  return out;
}
