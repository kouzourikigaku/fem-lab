import { CHAPTERS } from '../chapters.ts';
import { CASE_IN, CASE_OUT, Ch13Show, LIM, MODE_NAME } from '../three/ch13.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

const SEG_N: Segment<{ phase: number }> = {
  make: (c) => new Ch13Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch13Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
  overlay: (at, i) =>
    at !== 3 || i.phase < 0 ? null : (
      <div className={box}>
        <div className={`${card} border-rose-300`}>
          <p className="text-[11px] font-bold text-ink">係数 1.5 をどこで掛けるか(計算値)</p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody className="num">
              <tr>
                <td>掛けない</td>
                <td className="text-right">
                  {Math.min(LIM.bend, LIM.shear)}(せん断)
                </td>
              </tr>
              {i.phase >= 1 && (
                <tr>
                  <td>全部の強さを割る</td>
                  <td className="text-right font-bold">66.7(せん断)</td>
                </tr>
              )}
              {i.phase >= 2 && (
                <tr className="text-yield">
                  <td>曲げの強さだけ割る</td>
                  <td className="text-right font-bold">
                    {CASE_IN.value.toFixed(0)}({MODE_NAME[CASE_IN.mode]})
                  </td>
                </tr>
              )}
              {i.phase >= 3 && (
                <tr style={{ color: '#0284c7' }}>
                  <td>耐力を割る</td>
                  <td className="text-right font-bold">
                    {CASE_OUT.value.toFixed(1)}({MODE_NAME[CASE_OUT.mode]})
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">教育用の値。せん断は「別に照査する限界」として置いた値(この模型ではせん断の破壊を計算していない)</p>
        </div>
      </div>
    ),
};

/** 評価量・限界値・荷重の条件の対応(14章で使う) */
const LIMITS: [string, string, string, string][] = [
  ['使用性', 'たわみ', 'スパンの何分の1 など', 'ふだんの荷重'],
  ['使用性', 'ひび割れの幅', '環境に応じた許容の幅', 'ふだんの荷重'],
  ['使用性', '揺れ(振動数・加速度)', '人・機械が許せる値', '歩行・機械の振動'],
  ['使用性', '沈下の差', '傾き・ひびの出ない範囲', '長い期間の荷重'],
  ['安全性', '断面力・応力・ひずみ', '耐力・限界のひずみ', '係数を掛けた荷重(地震時など)'],
  ['安全性', '倒れ・滑り', '抵抗の力との比', '地震時・水位など'],
];
const LimitTable = () => (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">何を・どの値で・どの荷重で確かめるか</p>
    <table className="mt-1 w-full">
      <thead>
        <tr className="text-ink-dim">
          <th className="text-left font-normal">限界</th>
          <th className="text-left font-normal">評価する量</th>
          <th className="text-left font-normal">限界の値</th>
          <th className="text-left font-normal">荷重</th>
        </tr>
      </thead>
      <tbody>
        {LIMITS.map((r) => (
          <tr key={r[1]} className="border-t border-studio-700 align-top">
            {r.map((c, k) => (
              <td key={k} className={`py-0.5 pr-1 ${k === 0 ? (c === '安全性' ? 'font-bold text-yield' : 'font-bold') : ''}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    <p className="mt-1 text-ink-dim">具体の限界の値と係数は、採用する基準と要求性能で決まります。この表を先に決めておくと、14章で「どの出力を見るか」が決まります。</p>
  </div>
);

const DOUBLE = (
  <div className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold text-yield">二重に掛ける・掛け忘れ</p>
    <p className="mt-0.5">材料の係数・荷重の係数・解析の係数・部材の係数を、どこで掛けるかを解析の前に決めて記録します。強さを下げて解いたうえに、出た耐力をまた割る(二重)、どこでも掛けていない(忘れ)を確かめます。強さを下げても、硬さ(ヤング係数)まで下げるとは限りません。下げると、力の分担や揺れの答えまで変わります。</p>
  </div>
);

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '限界状態',
      head: '最初に、「何を満たせばよいか」を決める',
      body: '壊れないこと(安全性)だけでなく、たわみ・ひび割れの幅・揺れ・沈下の差が許せる範囲か(使用性)も要求です。壊れなくても、要求を満たさないことがあります。限界ごとに、評価する量・限界の値・荷重の条件を対応させます。',
    },
    seg: 0,
    at: 0,
    cond: '模式図・変形は誇張',
    side: <LimitTable />,
  },
  {
    text: {
      kicker: '再現できない壊れ方',
      head: 'モデルにない壊れ方は、「結果に出てこない」',
      body: '解析の目的から、起こりうる壊れ方を並べます。たとえば梁・柱を断面の区画(ファイバー)で表したモデルでは、曲げは追えても、せん断で斜めに割れる壊れ方は出てきません。モデルで再現できない分は、別の照査で補います。',
    },
    seg: 0,
    at: 1,
    cond: '鉄筋コンクリートの梁。ひび割れは模式図',
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">よくある組合せ</p>
        <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
          <li>ファイバーの梁・柱: 曲げは追える。せん断の破壊は別に照査</li>
          <li>ビームの鋼の部材: 部材全体の座屈は追える。板の局部座屈はシェルか別の照査</li>
          <li>基礎を完全につないだモデル: 滑り・浮き上がりは出ない(9章)</li>
          <li>アンカー・溶接: 局所の壊れ方と疲労は、別の評価</li>
        </ul>
      </div>
    ),
  },
  {
    text: {
      kicker: '強さの種類',
      head: '同じ「強さ」でも、「どの値」を入れたか',
      body: '平均の強さ、ばらつきを考えた特性値、係数で割った設計値、試験で測った値。値は違い、使う目的も違います。どの値を、どこに入れたかを確かめます。',
    },
    seg: 0,
    at: 2,
    cond: '棒の高さは模式図',
  },
  {
    text: {
      kicker: '安全係数の位置',
      head: '係数を「どこで掛けるか」で、結論が変わることがある',
      body: 'この模型のように耐力が強さに比例するなら、全部の強さを同じ係数で割っても、出た耐力を割っても同じです。比例しない場合や、壊れ方ごとに違う係数を掛ける場合は、先に来る壊れ方が入れ替わり、結論が変わることがあります。係数を掛ける位置と相手は、採用する基準に従って先に決めます。',
    },
    seg: 0,
    at: 3,
    cond: '教育用の値: 曲げの限界 120、せん断の限界 100、係数 1.5',
    side: DOUBLE,
  },
];

/** 13章 壊れ方と安全係数 */
export default function Ch13({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[12]}
      segments={[SEG_N]}
      scenes={scenes}
      hint="変形は見やすく誇張しています。安全係数の場面の値は計算値(教育用の値)、それ以外は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="安全係数の場面: 壊れ方ごとの限界の荷重を、曲げ 120・せん断 100 とした教育用の小さな模型。支配するのは小さいほう。「強さを割る」は壊れ方ごとの限界を係数で割ってから比べ、「耐力を割る」は先に支配する限界を決めてから割る。せん断の破壊は計算していない(別に照査する限界として置いた値)。実務の係数と掛ける位置は、採用する基準によります。ほかの場面は模式図です。"
    />
  );
}
