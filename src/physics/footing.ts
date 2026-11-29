/**
 * 引張を伝えない地盤ばねの上の、剛な基礎(09章「浮き上がる基礎」)。独立したばねの模型。
 *
 * 幅 B の基礎の底に、n 本の鉛直のばねを等間隔に置く(位置 x_i、基礎の中心が 0)。
 * ばねの硬さは担当する幅に比例(k_i = k × B/n)。本数を増やしても全体の硬さは変わらない。
 * 基礎の沈下 w と回転 θ(押す向きを正)を未知数に、ばねの反力 R_i = k_i·max(w + θ x_i, 0)。
 * 鉛直の力 N(下向き)と、中心まわりのモーメント M(+x の側を押し下げる向きを正)に釣り合う w・θ を、
 * 接触しているばねの組を入れ替えながら求める(離れたばねの再接触も判定する)。
 * 合力の位置 e = M/N が底面の外(|e| ≥ B/2)なら、圧縮の反力だけでは釣り合えない(ok = false、reason = 'outside')。
 * ばねは飛び飛びに置くので、浮き上がり始めは B/6 × (1 + 1/n)、計算できる偏心は外側のばねの位置 B/2 − B/(2n) まで
 * (それより外で底面の内は、reason = 'discrete': 連続の地盤なら釣り合えるが、この離散の模型では表せない)。
 * 地盤の連続性や支持力の破壊、滑りは表さない。
 */
export function footingContact(opt: { B: number; n: number; k: number; N: number; M: number }) {
  const { B, n, k, N, M } = opt;
  const x = Array.from({ length: n }, (_, i) => -B / 2 + ((i + 0.5) * B) / n);
  const ki = (k * B) / n;
  const fail = (reason: 'outside' | 'discrete' | 'solver') => ({ w: NaN, theta: NaN, R: x.map(() => 0), x, contact: x.map(() => false), ok: false, reason });
  if (N <= 0) return fail('solver');
  if (Math.abs(M / N) >= B / 2) return fail('outside');
  if (Math.abs(M / N) >= B / 2 - B / (2 * n)) return fail('discrete');
  let contact = x.map(() => true);
  let w = 0;
  let theta = 0;
  for (let it = 0; it < 200; it++) {
    let a = 0,
      b = 0,
      c = 0;
    x.forEach((xi, i) => {
      if (!contact[i]) return;
      a += ki;
      b += ki * xi;
      c += ki * xi * xi;
    });
    const det = a * c - b * b;
    if (a === 0 || Math.abs(det) < 1e-12 * a * c) return fail('solver');
    w = (N * c - M * b) / det;
    theta = (a * M - b * N) / det;
    const next = x.map((xi) => w + theta * xi > 0);
    if (next.every((v, i) => v === contact[i])) {
      const R = x.map((xi, i) => (contact[i] ? ki * (w + theta * xi) : 0));
      return { w, theta, R, x, contact, ok: true, reason: '' as const };
    }
    contact = next;
  }
  return fail('solver');
}
