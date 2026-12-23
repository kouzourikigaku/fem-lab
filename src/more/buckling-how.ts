import type { How } from '../ui/fig.tsx';
import { ALPHA, ALPHA_Y, AREA, E, E0, I_WEAK, LAM, LEN, PE, PREF, PYK, RS, SIDE, SIDE0, SY, curve, sideDefl, stiff } from './buckling-model.ts';

const f = (x: number, d = 0) => x.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
const I7 = f(I_WEAK / 1e7, 2);

/** 図と文の中の数値の求め方 */
export const how = {
  load: (P: number): How => ({
    title: `荷重 ${f(P, 2)} 倍 = ${f(P * PREF)} kN`,
    given: true,
    steps: [['決めた値', `この柱にかかる荷重 ${f(PREF)} kN を 1 倍とした`], ['いまの荷重', `${f(PREF)} × ${f(P, 2)} = ${f(P * PREF)} kN`]],
  }),
  alpha: (): How => ({
    title: `固有値座屈の倍率 ${f(ALPHA, 2)}`,
    steps: [
      ['座屈の荷重', `円周率² × 鋼の硬さ ${f(E)} × 断面の曲がりにくさ ${I7} × 10⁷ ÷ 長さ ${f(LEN)}² = ${f(PE)} kN`],
      ['倍率', `${f(PE)} ÷ かかる荷重 ${f(PREF)} = ${f(ALPHA, 2)} 倍`],
    ],
    note: 'オイラーの式。両端が自由に回る、まっすぐで降伏しない柱の値です。',
  }),
  pe: (): How => how.alpha(),
  side: (P: number): How => ({
    title: P >= ALPHA ? '横のずれは、止まらない' : `横のずれ ${f(sideDefl(P), 1)} mm`,
    steps: [
      ['上から押さないとき', `横の力 ${SIDE} kN × 長さ³ ÷ (48 × 硬さ × 曲がりにくさ) = ${f(SIDE0, 1)} mm`],
      ['上から押すと', P >= ALPHA ? '横の硬さが 0 なので、つり合う所がない' : `横の硬さが ${f(stiff(P) * 100)}% に減るので、${f(SIDE0, 1)} ÷ ${f(stiff(P), 2)} = ${f(sideDefl(P), 1)} mm`],
    ],
    note: '図では、75 mm より先は同じ形で止めて描いています。',
  }),
  stiff: (P: number): How => ({
    title: `横の硬さ ${f(stiff(P) * 100)}%`,
    steps: [
      ['比べる相手', `上から押していないときを 100% とした(10 kN で ${f(SIDE0, 1)} mm ずれる)`],
      ['いまの硬さ', `ほぼ 1 − 荷重 ÷ 座屈の荷重 = 1 − ${f(P, 2)} ÷ ${f(ALPHA, 2)}`],
    ],
    note: '正確には、はり柱の式で計算しています。上の近似との差は 2% 以内です。',
  }),
  push: (): How => ({ title: `横から ${SIDE} kN`, given: true, steps: [['決めた値', '横の硬さを見るために、ずっと同じ力で押している']] }),
  peak: (e0: number): How => {
    const c = curve(e0);
    if (c.at === 0)
      return {
        title: `${f(ALPHA_Y, 2)} 倍まで進む`,
        steps: [
          ['曲がるきっかけ', 'まっすぐなので、上から押しても横にずれない'],
          ['止まる所', `断面の全部が降伏する荷重: 面積 ${f(AREA)} mm² × ${SY} = ${f(PYK)} kN。÷ ${f(PREF)} = ${f(ALPHA_Y, 2)} 倍`],
        ],
        note: '実際のソフトでは、計算のわずかな誤差がきっかけになって座屈することもあります。当てにはできません。',
      };
    return {
      title: `頂上 ${f(c.peak, 2)} 倍`,
      steps: [
        ['入れたもの', `はじめの曲がり ${f(e0, e0 % 1 ? 1 : 0)} mm、鋼の降伏 ${SY} N/mm²、溶接で残る応力(降伏の ${f(RS * 100)}%)`],
        ['計算', '曲がりを少しずつ増やし、「押す力 × 曲がり」と「断面が出せる曲げ」がつり合う荷重を、そのつど求める'],
        ['頂上', `いちばん大きい荷重 ${f(c.peak * PREF)} kN(曲がり ${f(c.at)} mm のとき)÷ ${f(PREF)} = ${f(c.peak, 2)} 倍`],
      ],
    };
  },
  bend: (b: number, P: number): How => ({
    title: `真ん中の曲がり ${f(b)} mm`,
    steps: [['はじめの曲がり', `${E0} mm(長さ ${f(LEN)} mm の 1/1000)`], ['増えた分', `荷重 ${f(P, 2)} 倍でつり合う所まで曲がって、+${f(b - E0)} mm`]],
  }),
  bow: (e0: number): How => ({
    title: `はじめの曲がり ${f(e0, e0 % 1 ? 1 : 0)} mm`,
    given: true,
    steps: [['決めた値', e0 ? `長さ ${f(LEN)} mm の 1/${f(LEN / e0)}` : 'まっすぐ(実物には、ない)']],
    note: '鋼の柱の計算では、長さの 1/1000 をよく使います。溶接で残る応力の分も曲がりに含めて、もっと大きくすることもあります。',
  }),
};

/** 式の記号の説明 */
export const SYMS: Record<string, How> = Object.fromEntries(
  (
    [
      ['k', '横の硬さ', '柱を横に 1 mm 動かすのに要る力。上から押すほど減る'],
      ['k0', 'はじめの横の硬さ', `上から押していないときの横の硬さ。この柱では 10 kN で ${f(SIDE0, 1)} mm`],
      ['P', '上から押す力', `図の荷重。1 倍 = ${f(PREF)} kN`],
      ['Pe', '座屈の荷重', `横の硬さが 0 になる荷重。この柱では ${f(PE)} kN`],
      ['Pref', 'かかる荷重', `倍率の基準にした荷重。この例では ${f(PREF)} kN`],
      ['pi', '円周率', '3.14…。曲がりの形がサインの波の半分になることから出てくる'],
      ['E', '鋼の硬さ(ヤング率)', `${f(E)} N/mm²。鋼なら、どれもほぼ同じ`],
      ['I', '断面の曲がりにくさ(断面二次モーメント)', `弱い向きの値。この柱では ${I7} × 10⁷ mm⁴`],
      ['L', '柱の長さ', `両端のピンのあいだ。${f(LEN)} mm`],
      ['alpha', '倍率', `基準の荷重を何倍にすると、横の硬さが 0 になるか。この柱では ${f(ALPHA, 2)}`],
      ['K', '全体の硬さ', '節点を動かすのに要る力をまとめた表。形・材料・支えで決まる'],
      ['KG', '押す力で減る硬さ', '基準の荷重をかけたときに、横の硬さが変わる分をまとめた表(幾何剛性)'],
      ['phi', '座屈の形', 'その倍率で、力を足さなくても横に動ける形。大きさは決まらない'],
      ['delta', '真ん中の曲がり', 'はじめの曲がりと、増えた分の合計'],
      ['e0', 'はじめの曲がり', '荷重をかける前からある曲がり。図3 でつかんだ量'],
      ['M', '断面が出せる曲げ', '断面を細い帯に分け、降伏した帯はそれ以上の力を出さないとして足し合わせた値'],
      ['kappa', '曲がり具合(曲率)', '真ん中の断面の曲がり具合。増えた曲がりから決まる'],
    ] as const
  ).map(([k, title, d]) => [k, { title, label: '記号', steps: [['意味', d]] }]),
);
export const lambda = LAM;
