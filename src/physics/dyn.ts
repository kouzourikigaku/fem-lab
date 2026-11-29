/**
 * 映像7「揺れを解析する」の計算。
 * - 3階の塔(質量 3つ・層のバネ 3つ、せん断の形): 固有周期と振動の形(モード)
 * - 説明用の地震の揺れ(地面の動きをいくつかのサインの重ね合わせで作る。実際の地震の記録ではない)
 * - 時刻歴応答(ニューマーク法、平均加速度)と、同じ揺れから作った応答スペクトル
 * - 降伏する1質点の時刻歴(完全弾塑性のバネ)
 * 単位: 時間は秒、変位は地面の揺れの大きさを基準にした比(説明用)。
 */

export const DT = 0.01;
export const DUR = 12;

/** 地面の動き(説明用)。ゆっくり大きくなり、6 秒まで続いて、12 秒で収まる */
export function groundDisp(t: number) {
  const env = t < 2 ? (t / 2) ** 2 : t < 6 ? 1 : Math.max(0, 1 - (t - 6) / 6) ** 2;
  const comp: [number, number, number][] = [
    [0.55, 1.0, 0.3],
    [1.1, 0.45, 1.1],
    [1.9, 0.22, 2.0],
    [2.8, 0.12, 0.7],
    [3.7, 0.06, 2.6],
  ];
  let d = 0;
  for (const [f, a, p] of comp) d += a * Math.sin(2 * Math.PI * f * t + p);
  return 0.01 * env * d;
}

/** 地面の加速度(地面の動きを2回、差分で微分) */
export const GROUND_ACC: Float64Array = (() => {
  const n = Math.round(DUR / DT) + 1;
  const a = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * DT;
    a[i] = (groundDisp(t + DT) - 2 * groundDisp(t) + groundDisp(t - DT)) / (DT * DT);
  }
  return a;
})();

/** 対称な行列の固有値・固有ベクトル(ヤコビ法) */
export function jacobi(A0: number[][]) {
  const n = A0.length;
  const A = A0.map((r) => r.slice());
  const V: number[][] = A.map((_, i) => A.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 50; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += A[i][j] ** 2;
    if (off < 1e-20) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(A[p][q]) < 1e-15) continue;
        const th = (A[q][q] - A[p][p]) / (2 * A[p][q]);
        const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = A[k][p];
          const akq = A[k][q];
          A[k][p] = c * akp - s * akq;
          A[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = A[p][k];
          const aqk = A[q][k];
          A[p][k] = c * apk - s * aqk;
          A[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = V[k][p];
          const vkq = V[k][q];
          V[k][p] = c * vkp - s * vkq;
          V[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const vals = A.map((r, i) => r[i]);
  const idx = vals.map((_, i) => i).sort((a, b) => vals[a] - vals[b]);
  return { vals: idx.map((i) => vals[i]), vecs: idx.map((i) => V.map((r) => r[i])) };
}

/** 3階の塔の硬さの形(層のバネが同じ、質量が同じ)。massTop・massMid は水などの付加質量の比 */
export function tower(T1: number, extra: number[] = [0, 0, 0]) {
  const K = [
    [2, -1, 0],
    [-1, 2, -1],
    [0, -1, 1],
  ];
  const m = [1, 1, 1].map((v, i) => v + extra[i]);
  // M^-1/2 K M^-1/2 の固有値
  const S = K.map((r, i) => r.map((v, j) => v / Math.sqrt(m[i] * m[j])));
  const { vals, vecs } = jacobi(S);
  // k を、付加質量なしの1次の周期が T1 になるよう決める
  const base = jacobi(K).vals[0];
  const k = (2 * Math.PI / T1) ** 2 / base;
  const w = vals.map((v) => Math.sqrt(v * k));
  const phi = vecs.map((v) => {
    const u = v.map((x, i) => x / Math.sqrt(m[i]));
    const top = u[2];
    return u.map((x) => x / top);
  });
  // 刺激係数 Γ = φᵀ M 1 / φᵀ M φ
  const gamma = phi.map((p) => p.reduce((s, x, i) => s + x * m[i], 0) / p.reduce((s, x, i) => s + x * x * m[i], 0));
  return { k, m, w, T: w.map((x) => (2 * Math.PI) / x), phi, gamma };
}

/** 1質点の時刻歴(弾性)。最大の相対変位 */
export function sdofMax(T: number, h: number, ag: Float64Array = GROUND_ACC, dt = DT) {
  const w = (2 * Math.PI) / T;
  const k = w * w;
  const c = 2 * h * w;
  let u = 0;
  let v = 0;
  let a = -ag[0];
  let mx = 0;
  const kh = k + (2 * c) / dt + 4 / (dt * dt);
  for (let i = 1; i < ag.length; i++) {
    const p = -ag[i] + (4 / (dt * dt)) * u + (4 / dt) * v + a + c * ((2 / dt) * u + v);
    const un = p / kh;
    const vn = (2 / dt) * (un - u) - v;
    const an = (4 / (dt * dt)) * (un - u) - (4 / dt) * v - a;
    u = un;
    v = vn;
    a = an;
    mx = Math.max(mx, Math.abs(u));
  }
  return mx;
}

/** この揺れから作った応答スペクトル(相対変位 Sd と、擬似加速度 Sa = ω²Sd) */
export function spectrum(Ts: number[], h = 0.05) {
  return Ts.map((T) => {
    const sd = sdofMax(T, h);
    return { T, sd, sa: (2 * Math.PI / T) ** 2 * sd };
  });
}

/** 3階の塔の時刻歴(ニューマーク法)。各時刻の各階の相対変位。減衰はモードごとに h(レイリー減衰で1次と2次に合わせる) */
export function towerHistory(T1: number, h = 0.05, extra: number[] = [0, 0, 0]) {
  const tw = tower(T1, extra);
  const n = 3;
  const Kb = [
    [2, -1, 0],
    [-1, 2, -1],
    [0, -1, 1],
  ].map((r) => r.map((v) => v * tw.k));
  const m = tw.m;
  const [w1, w2] = tw.w;
  const a0 = (2 * h * w1 * w2) / (w1 + w2);
  const a1 = (2 * h) / (w1 + w2);
  const C = Kb.map((r, i) => r.map((v, j) => a1 * v + (i === j ? a0 * m[i] : 0)));
  const dt = DT;
  const ag = GROUND_ACC;
  const steps = ag.length;
  const out: number[][] = [];
  /** 各階の絶対加速度(地面の加速度 + 相対加速度)。慣性力 = −質量 × 絶対加速度 */
  const acc: number[][] = [];
  let u = [0, 0, 0];
  let v = [0, 0, 0];
  let a = m.map(() => -ag[0]);
  // 有効な硬さ Kh = K + 2C/dt + 4M/dt²(一定)
  const Kh = Kb.map((r, i) => r.map((x, j) => x + (2 / dt) * C[i][j] + (i === j ? (4 / (dt * dt)) * m[i] : 0)));
  const solve3 = (A: number[][], b: number[]) => {
    const M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++)
      for (let r = c + 1; r < n; r++) {
        const f = M[r][c] / M[c][c];
        for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
      }
    const x = [0, 0, 0];
    for (let r = n - 1; r >= 0; r--) {
      let s = M[r][n];
      for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
      x[r] = s / M[r][r];
    }
    return x;
  };
  out.push(u.slice());
  acc.push(a.map((x) => x + ag[0]));
  for (let i = 1; i < steps; i++) {
    const rhs = [0, 1, 2].map((r) => {
      let s = -m[r] * ag[i];
      s += m[r] * ((4 / (dt * dt)) * u[r] + (4 / dt) * v[r] + a[r]);
      for (let j = 0; j < n; j++) s += C[r][j] * ((2 / dt) * u[j] + v[j]);
      return s;
    });
    const un = solve3(Kh, rhs);
    const vn = un.map((x, r) => (2 / dt) * (x - u[r]) - v[r]);
    const an = un.map((x, r) => (4 / (dt * dt)) * (x - u[r]) - (4 / dt) * v[r] - a[r]);
    u = un;
    v = vn;
    a = an;
    out.push(u.slice());
    acc.push(a.map((x) => x + ag[i]));
  }
  return { tw, u: out, acc };
}

/** 応答スペクトルから、各モードの上の階の最大と、その二乗和の平方根(SRSS) */
export function srssTop(T1: number, h = 0.05, extra: number[] = [0, 0, 0]) {
  const tw = tower(T1, extra);
  const modal = tw.T.map((T, i) => Math.abs(tw.gamma[i] * tw.phi[i][2] * sdofMax(T, h)));
  return { modal, srss: Math.sqrt(modal.reduce((s, x) => s + x * x, 0)), tw };
}

/** 降伏する1質点(完全弾塑性)。fy は弾性の最大の力に対する比。変位と力の履歴。
 *  地面の揺れ(nIn 個)が終わったあとも、入力ゼロで自由振動を追い、
 *  速度とバネの力が十分小さくなって静止したときの変位を residual(残った変位)とする */
export function epHistory(T: number, h: number, fyRatio: number) {
  const w = (2 * Math.PI) / T;
  const k = w * w;
  const c = 2 * h * w;
  const fy = fyRatio * k * sdofMax(T, h);
  const dt = DT / 4;
  const ag = GROUND_ACC;
  const nIn = ag.length;
  const us: number[] = [0];
  const fs: number[] = [0];
  let u = 0;
  let v = 0;
  let f = 0;
  let up = 0; // 塑性の伸び
  const vTol = 1e-4 * w * fy / k; // 静止とみなす速さ
  const fTol = 1e-3 * fy; // 静止とみなすバネの力
  const iMax = (nIn + Math.round(40 / DT)) * 4; // 入力後 最大 40 秒
  let i = 1;
  for (; i < iMax; i++) {
    const n = Math.floor(i / 4);
    const g = n < nIn ? ag[n] : 0;
    // 中心差分に近い陽解法(小さな刻み)
    const acc = -g - c * v - f;
    v += acc * dt;
    u += v * dt;
    let ft = k * (u - up);
    if (ft > fy) {
      up = u - fy / k;
      ft = fy;
    } else if (ft < -fy) {
      up = u + fy / k;
      ft = -fy;
    }
    f = ft;
    if (i % 4 === 0) {
      us.push(u);
      fs.push(f);
      if (n >= nIn && Math.abs(v) < vTol && Math.abs(f) < fTol) break;
    }
  }
  return { us, fs, fy, nIn, residual: us[us.length - 1], restAt: us.length - 1 };
}

/**
 * レイリー減衰(減衰の表 C = αM + βK)を、振動数 f1・f2(Hz)で減衰定数 h0 に合わせた係数と、
 * 振動数 f での減衰定数 h(f) = α/(2ω) + βω/2(ω = 2πf)。
 */
export function rayleigh(f1: number, f2: number, h0: number) {
  const w1 = 2 * Math.PI * f1;
  const w2 = 2 * Math.PI * f2;
  const alpha = (2 * h0 * w1 * w2) / (w1 + w2);
  const beta = (2 * h0) / (w1 + w2);
  return { alpha, beta, h: (f: number) => alpha / (2 * 2 * Math.PI * f) + (beta * 2 * Math.PI * f) / 2 };
}
