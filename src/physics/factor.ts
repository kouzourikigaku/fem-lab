/**
 * 安全係数をどこで掛けるか(13章)。教育用の小さな模型。
 * limits: 壊れ方ごとの限界の荷重(例: 曲げで 120、せん断で 100)。支配するのは小さいほう。
 *  - factorInputs: 壊れ方ごとに、その強さ(=限界)を係数で割ってから比べる(材料の強さを下げて解くのに当たる)
 *  - factorOutput: 先に支配する限界を決め、その耐力を係数で割る
 */
export type Limits = Record<string, number>;

export function governing(limits: Limits): { mode: string; value: number } {
  let mode = '';
  let value = Infinity;
  for (const [k, v] of Object.entries(limits))
    if (v < value) {
      value = v;
      mode = k;
    }
  return { mode, value };
}

export function factorInputs(limits: Limits, gamma: Record<string, number>): Limits {
  const out: Limits = {};
  for (const [k, v] of Object.entries(limits)) out[k] = v / (gamma[k] ?? 1);
  return out;
}

export function factorOutput(limits: Limits, g: number): { mode: string; value: number } {
  const r = governing(limits);
  return { mode: r.mode, value: r.value / g };
}
