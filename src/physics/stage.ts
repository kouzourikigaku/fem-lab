/**
 * 12章「既設構造物と施工段階」の計算。どれも手で確かめられる小さな模型。
 *
 * stageShare: 施工の順序(2本のばね)。既設のばね k1 に自重 W のうち before の割合をかけ(沈下 u0 = before·W/k1)、
 *   そこへ補強のばね k2 を無応力で足す。残りの自重と荷重 P は2本で分担する(増分 Δu = ((1 − before)W + P)/(k1 + k2))。
 *   補強の力 F2 = k2·Δu(取り付けた後の動きの分だけ)、既設の力 F1 = k1·(u0 + Δu)。
 *   比べ: 最初から2本で全部を受けるとしたモデル F2all = k2·(W + P)/(k1 + k2)。
 *   出てくるのは力(ばねの力)。クリープ・支えの撤去・ジャッキアップなどで、実物の分担はさらに変わる。
 *   before は 0〜1 に切る。既設のばね k1 は正とする(k1 = 0 では自重を受けるものがなく、模型として成り立たない)。
 * propRemoval: 支えを外す。長さ L の2径間の連続梁(真ん中に仮の支え)に一様な荷重 w。
 *   真ん中の支えの力 R = 5wL/4、真ん中の曲げ −wL²/8。支えを外す = R を逆向きにかける → 長さ 2L の単純梁 w(2L)²/8。
 * hSection: H形の断面(与えた外の寸法 H・B と板厚)の面積・断面2次モーメント・断面係数。
 * fatigueLife・minerSum: 疲労の S-N の線(傾き m、既定 3)。応力の幅 Δσ で寿命 N = N0·(Δσ0/Δσ)^m。
 *   マイナー則 D = Σ n_i/N_i。疲労の限界(打ち切り)は入れていない。
 */

export function stageShare(opt: { k1: number; k2: number; W: number; P: number; before?: number }) {
  const { k1, k2, W, P } = opt;
  const b = Math.min(1, Math.max(0, opt.before ?? 1));
  const u0 = k1 > 0 ? (b * W) / k1 : 0;
  const kk = k1 + k2;
  const du = kk > 0 ? ((1 - b) * W + P) / kk : 0;
  const u = u0 + du;
  const F2 = k2 * du;
  const F1 = k1 * u;
  const uall = kk > 0 ? (W + P) / kk : 0;
  return { u0, u, F1, F2, F1all: k1 * uall, F2all: k2 * uall };
}

export function propRemoval(opt: { w: number; L: number }) {
  const { w, L } = opt;
  return { R: 1.25 * w * L, Mmid_cont: -(w * L * L) / 8, Mmid_after: (w * (2 * L) ** 2) / 8 };
}

export function hSection(s: { H: number; B: number; tw: number; tf: number }) {
  const hw = s.H - 2 * s.tf;
  const A = 2 * s.B * s.tf + s.tw * hw;
  const I = (s.B * s.H ** 3 - (s.B - s.tw) * hw ** 3) / 12;
  return { A, I, Z: I / (s.H / 2) };
}

export function fatigueLife(ds: number, ref: { ds: number; N: number }, m = 3) {
  return ref.N * (ref.ds / ds) ** m;
}

export function minerSum(list: { ds: number; n: number }[], ref: { ds: number; N: number }, m = 3) {
  return list.reduce((s, c) => s + c.n / fatigueLife(c.ds, ref, m), 0);
}
