import { CHAPTERS } from '../chapters.ts';
import { SCENES10, SEG10 } from '../stages/Stage8.tsx';
import { SCENES9, SEG9 } from '../stages/Stage7.tsx';
import { Ch14Show } from '../three/ch14.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const SEG_N: Segment<{ phase: number; force: number }> = {
  make: (c) => new Ch14Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch14Show).info }),
  same: nearlySame,
  info0: { phase: -1, force: 0 },
};

const OUTS: [string, string, string][] = [
  ['変位', 'たわみ・すき間・変形の性能(使用性)', '絵の変形は誇張。倍率を確かめる'],
  ['軸力・曲げ・せん断(断面力)', '部材の断面の照査、力の流れ', '積分した範囲と単位(幅 1 m あたりか)'],
  ['主応力', '引張か圧縮か、ひび割れの起きやすさ', '符号の約束'],
  ['ミーゼス応力', '延性のある金属(鋼)の降伏', 'コンクリート・地盤の破壊の判定には使わない'],
  ['塑性ひずみ・ひずみ', '降伏の進み、損傷・限界のひずみ', '材料の決まり(構成則)と組で読む'],
  ['反力', '基礎・アンカーへの力、釣り合いの確かめ', '向き(引張の反力はないか)'],
  ['荷重-変位曲線', '硬さ・降伏・最大の耐力・粘り', '頂上の先まで追えたか(10章)'],
  ['振動の形・損傷の指標', '揺れ方、どこが傷んだか', '指標の定義'],
];
const OutTable = () => (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">出力と、その使い道</p>
    <table className="mt-1 w-full">
      <tbody>
        {OUTS.map(([o, u, n]) => (
          <tr key={o} className="border-t border-studio-700 align-top">
            <td className="py-0.5 pr-1.5 font-bold">{o}</td>
            <td className="py-0.5 pr-1.5">{u}</td>
            <td className={`py-0.5 ${o === 'ミーゼス応力' ? 'font-bold text-yield' : 'text-ink-dim'}`}>{n}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p className="mt-1">見る出力は、13章で決めた「限界・評価する量・限界の値」の表から選びます。「最大の応力が小さいから合格」とは言えません(照査の対象・位置・荷重の組合せが合っているか)。</p>
  </div>
);

const S9 = SCENES9;
const S10 = SCENES10;
const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '出力の使い道',
      head: '出力は、「何の照査に使うか」で選ぶ',
      body: '1つの解析から、変位・断面力・主応力・ミーゼス応力・ひずみ・反力など多くの出力が出ます。どの出力を何の照査に使うかは、要求性能と壊れ方で決まります。出力が出ることと、それで判定してよいことは別です。',
    },
    seg: 0,
    at: 0,
    cond: '2章と同じ穴あき板。色は計算値',
    side: <OutTable />,
  },
  {
    text: {
      kicker: '表裏・座標・符号',
      head: '同じ応力でも、「どの面・どの向き・どの単位」か',
      body: '板(シェル)の応力は上の面と下の面で違い、曲げでは片方が引張・片方が圧縮です。応力の向きが全体の座標か要素の座標か、引張が + か、N/mm² か幅 1 m あたりの断面力か、どの荷重の組合せ・どの時刻の最大かを確かめます。',
    },
    seg: 0,
    at: 1,
    cond: '模式図',
  },
  {
    text: {
      kicker: '局所の応力か、断面力か',
      head: '局所の「ピーク」で比べるか、「断面力」で比べるか',
      body: '穴の縁のような所では、局所の応力が大きく尖ります。断面の応力を足し合わせると断面力になります。ピークを許容値と比べるか、断面力に積分して比べるか、ひずみや損傷の指標を使うかは、壊れ方と採用する基準で決めます。',
    },
    seg: 0,
    at: 2,
    cond: '2章と同じ穴あき板(4分の1 を解いた値)。σx は計算値',
  },
  {
    text: {
      kicker: '色の図',
      head: '色の図だけで、「判定しない」',
      body: '色の図(コンター図)は、どこを見るべきかを探す道具です。同じ答えでも、色の範囲を変えるだけで印象は大きく変わります。判定は、評価する所の数値・断面力・変形・荷重の履歴・支配する壊れ方と照査の根拠を合わせて行います。',
    },
    seg: 0,
    at: 3,
    cond: '左右は同じ計算値。色の範囲(凡例の最大)だけを変えた',
  },
  { text: S9[3], seg: 1, at: 3, cond: '梁の式の値の比' },
  { text: S10[1], seg: 2, at: 1, cond: '鋼板の色・変形は模式図' },
];

/** 14章 結果の読み方と照査 */
export default function Ch14({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[13]}
      segments={[SEG_N, SEG9, SEG10]}
      scenes={scenes}
      hint="穴あき板の色と断面の応力は計算値。曲げた板の表裏と座標、鋼板の色は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="穴あき板: 2章と同じ平面応力の4節点要素(細かさ 8、穴の直径は幅の 0.2)。断面の応力は、穴を通る断面(左右の対称の線)の節点の σx を、引く応力を 1 として示した値。足し合わせた値 1.00 は、平均の応力 × 板の幅の半分(4分の1 の板)に当たる。色の範囲の場面は、同じ答えを、凡例の最大 3.6 と 1.8 で色付けしたもの。曲げた板と座標の場面は模式図です。"
    />
  );
}
