import { ALLOW, FY, LOAD, P_ULT, P_YIELD, SEC_I, SEC_Z, SPAN_M, balance, maxStress, meshCount, moments, plateStep, pushBack, stressAt } from './model.ts';

/** 図の中の数値を押したときに出す「求め方」。記号は使わず、言葉と数だけで書く */
export interface How {
  title: string;
  /** 与えた値(計算していない値)か */
  given?: boolean;
  steps: [string, string][];
  note?: string;
}
const f = (x: number, d = 0) => x.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
const Z6 = f(SEC_Z / 1e6, 2);

export const how = {
  load: (P = LOAD): How => ({
    title: `荷重 ${f(P)} kN`,
    given: true,
    steps: [['決めた値', P === LOAD ? `機械の重さ。${f(LOAD)} kN ÷ 9.8 ≒ ${f(LOAD / 9.8)} トン` : '矢印の長さで変えている値']],
  }),
  span: (): How => ({ title: '長さ 6 m', given: true, steps: [['決めた値', '支えと支えのあいだの長さ'], ['断面', '高さ 600・幅 300 mm、板の厚さは縦 12・上下 20 mm の H 形']] }),
  allow: (): How => ({ title: `許す値 ${ALLOW} N/mm²`, given: true, steps: [['決めた値', `鋼が降伏する ${FY} ÷ 1.5 ≒ ${ALLOW}`]], note: '説明用の値です。実際は、使う基準と座屈などの条件で決まります。' }),
  yield: (): How => ({ title: `降伏 ${FY} N/mm²`, given: true, steps: [['決めた値', 'よく使われる鋼(400 N/mm² 級)の、降伏する応力の決まりの値']] }),
  mesh: (nx: number): How => {
    const m = meshCount(nx);
    return {
      title: `要素 ${f(m.elems)} 個・節点 ${f(m.nodes)} 個`,
      steps: [
        ['要素', `長さの向き ${nx} × (上の板 2 + 下の板 2 + 縦の板 4) = ${f(m.elems)}`],
        ['節点', `切れ目 ${nx + 1} か所 × 1か所あたり 9 点 = ${f(m.nodes)}`],
      ],
    };
  },
  back: (v: number): How => ({
    title: `押し返す力 ${f(pushBack(v))} kN`,
    steps: [
      ['桁の硬さ', `1 mm 下げるのに ${f(LOAD / balance(0))} kN 要る(両端固定の桁の、真ん中)`],
      ['押し返す力', `${f(LOAD / balance(0))} × ${f(v, 2)} mm ≒ ${f(pushBack(v))} kN`],
    ],
    note: `硬さは、鋼の硬さ 205,000 N/mm²・断面の曲げにくさ ${f(SEC_I / 1e8, 2)} × 10⁸ mm⁴・長さから、梁の式で出しています。`,
  }),
  defl: (r: number): How => ({
    title: `たわみ ${f(balance(r), 1)} mm`,
    steps: [
      ['考え方', '荷重と、桁が押し返す力が同じになる所'],
      ['両端固定なら', `荷重 × 長さ³ ÷ (192 × 鋼の硬さ × 断面の曲げにくさ) = ${f(balance(0), 1)} mm`],
      ...(r > 0 ? ([['ピンなら', `192 が 48 に変わり、4 倍の ${f(balance(1), 1)} mm`]] as [string, string][]) : []),
    ],
  }),
  stress: (u: number): How => {
    const s = stressAt(u, 0);
    const m = (s * SEC_Z) / 1e6;
    return {
      title: `下の縁の応力 ${f(Math.abs(s))} N/mm²(${Math.abs(s) < 0.5 ? '0' : s > 0 ? '引っ張られる' : '押される'})`,
      steps: [
        ['ここの曲げ', `${f(Math.abs(m), 1)} kN·m(端で ${f(moments(0).end, 1)}、真ん中で ${f(moments(0).mid, 1)}。向きは逆)`],
        ['応力', `曲げ ÷ 断面の強さ ${Z6} × 10⁶ mm³ = ${f(Math.abs(s))} N/mm²`],
      ],
      note: 'FEM では、同じ値を節点の動きの差(伸び)× 鋼の硬さで出します。この桁では梁の式とほぼ同じ値になります。',
    };
  },
  max: (r: number): How => {
    const m = moments(r);
    const mid = m.mid >= m.end;
    return {
      title: `いちばん大きい応力 ${f(maxStress(r))} N/mm²`,
      steps: [
        ['端の曲げ', `荷重 × 長さ ÷ 8 × (1 − 回りやすさ ${f(r * 100)}%) = ${f(m.end, 1)} kN·m`],
        ['真ん中の曲げ', `荷重 × 長さ ÷ 4 = ${f((LOAD * SPAN_M) / 4)}、そこから端の分を引いて ${f(m.mid, 1)} kN·m`],
        ['応力', `${Math.abs(m.mid - m.end) < 0.1 ? 'どちらも同じ。曲げ' : `大きい方(${mid ? '真ん中' : '端'})`} ÷ 断面の強さ ${Z6} × 10⁶ mm³ = ${f(maxStress(r))} N/mm²`],
      ],
      note: '桁の重さは、機械に比べて小さいので入れていません。',
    };
  },
  peak: (i: number): How => {
    const s = plateStep(i);
    return {
      title: `穴のふち ${f(s.peak, 2)} 倍`,
      steps: [
        ['穴', '直径 29 mm。片側の板の幅 144 mm の 0.2 倍に決めた'],
        ['計算', `要素 ${f(s.elems)} 個の FEM で解いた、穴のふちの応力`],
        ['比べる相手', '板を引く力 ÷ 板の断面積(穴を引かない)= 1 倍'],
      ],
      note: '細かくしたときに落ち着く値は、手計算の近似式(約 3.1 倍)と 2% 以内で合います。',
    };
  },
  mean: (): How => ({ title: '穴から離れた所 1 倍', given: true, steps: [['決めた値', '板を引く力 ÷ 板の断面積を 1 とした']] }),
  linear: (P: number): How => ({
    title: `線形の答え ${f(maxStress(1, P))} N/mm²`,
    steps: [
      ['真ん中の曲げ', `${f(P)} kN × 6 m ÷ 4 = ${f((P * 6) / 4)} kN·m`],
      ['応力', `÷ 断面の強さ ${Z6} × 10⁶ mm³ = ${f(maxStress(1, P))} N/mm²`],
    ],
    note: '荷重が2倍なら、答えも2倍。どこまでも同じ割合で増えます。',
  }),
  ult: (): How => ({
    title: `持てなくなる荷重 約 ${f(P_ULT)} kN`,
    steps: [
      ['縁が降伏する荷重', `${FY} N/mm² に届く所 = ${f(P_YIELD)} kN`],
      ['断面が全部降伏する荷重', `${f(P_YIELD)} × ${f(P_ULT / P_YIELD, 2)}(断面の形で決まる)= ${f(P_ULT)} kN`],
    ],
    note: '横にたおれる座屈や、板が波打つ座屈は止まっているとした値です。',
  }),
};
