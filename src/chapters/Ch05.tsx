import { CHAPTERS } from '../chapters.ts';
import { simpleReactions } from '../physics/support.ts';
import { SCENESBC, SEGBC } from '../stages/StageBC.tsx';
import { Ch05Show } from '../three/ch05.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const SEG_N: Segment<{ phase: number }> = {
  make: (c) => new Ch05Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch05Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
};

/** 入れ忘れの例(長さ 1 の単純梁) */
const LOADS = [
  { x: 0.3, P: 100, name: '床の重さ' },
  { x: 0.7, P: 60, name: '機器の重さ' },
];
const ALL = simpleReactions(LOADS);
const FORGOT = simpleReactions([LOADS[0]]);

const Forgot = () => (
  <div className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold text-yield">釣り合いでは、入れ忘れは見つからない</p>
    <table className="mt-1 w-full">
      <thead>
        <tr className="text-ink-dim">
          <th className="text-left font-normal" />
          <th className="text-right font-normal">2つとも入れた</th>
          <th className="text-right font-normal">機器を入れ忘れ</th>
        </tr>
      </thead>
      <tbody className="num">
        <tr>
          <td>入れた荷重の合計</td>
          <td className="text-right">160 kN</td>
          <td className="text-right">100 kN</td>
        </tr>
        <tr>
          <td>反力の合計</td>
          <td className="text-right">{(ALL.rL + ALL.rR).toFixed(0)} kN</td>
          <td className="text-right">{(FORGOT.rL + FORGOT.rR).toFixed(0)} kN</td>
        </tr>
        <tr>
          <td>釣り合い</td>
          <td className="text-right">合う</td>
          <td className="text-right font-bold text-yield">合う</td>
        </tr>
      </tbody>
    </table>
    <p className="mt-1">反力の合計とモーメントの釣り合いで分かるのは「入れた荷重のとおりに解けたか」まで。入れ忘れ・二重に入れた荷重は、荷重の一覧(設計の条件)と照らし合わせて見つけます。</p>
  </div>
);

const UNITS = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">単位と質量</p>
    <p className="mt-0.5">kN と N、m と mm の取り違え、2D の「奥行き 1 m あたり」(kN/m)の見落としは、桁ごと答えを変えます。揺れを解くときは、重さ(力)ではなく質量(重さ ÷ 重力の加速度)を、実物の分布どおりに入れたかも確かめます(11章)。</p>
  </div>
);

const BC = SCENESBC;
const scenes: ChapterScene[] = [
  { text: BC[4], seg: 0, at: 4, cond: '弾性の梁、両端ピン(単純支持)。3つとも荷重の合計は同じ P' },
  {
    text: {
      kicker: '強制変位と温度',
      head: '支点の沈みや温度は、「変形」として入れる',
      body: '支点の沈み・温度・乾燥による縮みは、力ではなく変形として入れます。力になるかどうかは、その変形が止められているか(不静定か)で決まります。',
    },
    seg: 1,
    at: 0,
    cond: '2 径間の連続梁。形は模式図・誇張',
  },
  {
    text: {
      kicker: '組合せと順序',
      head: '荷重は「組合せ」と「かかる順」まで決める',
      body: '自重・仕上げ・地震などを、常時・地震時・施工時の組合せごとに、どれをどの係数で足すかを決めます。線形なら足す順は効きませんが、降伏・接触・施工の段階があると順序で答えが変わります。',
    },
    seg: 1,
    at: 1,
    cond: '模式図',
    side: UNITS,
  },
  {
    text: {
      kicker: '初期状態',
      head: '荷重をかける前の「初めの状態」も入力',
      body: '部材ははじめから少し曲がり(初期不整)、溶接した部材には応力が残っています(残留応力)。既にある構造物なら、自重の応力やひび割れもあります。解析の始めの状態をどう入れたかを確かめます。',
    },
    seg: 1,
    at: 2,
    cond: '形と色は模式図・誇張',
  },
  {
    text: {
      kicker: '力とモーメントの釣り合い',
      head: '反力で「入れたとおりに解けたか」を確かめる',
      body: '反力の合計が入れた荷重の合計と同じか、支点まわりのモーメントも釣り合うか、反力の向きと変形図はおかしくないか。ただし、荷重の入れ忘れや二重は、釣り合いでは見つかりません。',
    },
    seg: 0,
    at: 5,
    cond: '弾性の梁、真ん中に集中荷重',
    side: <Forgot />,
    noSegSide: true,
  },
];

/** 05章 荷重と初期状態(前の版の映像8 の場面 + 新しい場面) */
export default function Ch05({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[4]}
      segments={[SEGBC, SEG_N]}
      scenes={scenes}
      hint="たわみ・沈み・曲がりは見やすく誇張しています・強制変位・組合せ・初期状態の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="荷重のかけ方と確かめ方の場面: 一様な断面の弾性の梁(長さ L・曲げの硬さ EI)。分布荷重のたわみは、その分布で解いた値(一様なら真ん中は集中荷重の 5/8)。入れ忘れの例: 長さ 1 の単純梁に、0.3 の所に 100 kN、0.7 の所に 60 kN。強制変位・荷重の組合せ・初期状態の場面は模式図です(計算値ではありません)。動的な解析では、慣性力と減衰力も含めて釣り合いを確かめます(11章)。"
    />
  );
}
