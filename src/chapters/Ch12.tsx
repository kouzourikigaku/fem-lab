import { CHAPTERS } from '../chapters.ts';
import { SCENES7, SEG7 } from '../stages/Stage6.tsx';
import { Ch12Show, RAY } from '../three/ch12.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const SEG_N: Segment<{ phase: number }> = {
  make: (c) => new Ch12Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch12Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
};

const note = (t: string) => <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">{t}</p>;

const MODES = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">固有値解析で確かめること</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>振動の形が、思った揺れ方か(どこがよく揺れるか)</li>
      <li>有効質量: 指定した入力の向き(水平・鉛直など)に対して、それぞれの揺れの形がどれだけ寄与するか。向きごとに、足し合わせが採用する基準の目安(よく 9 割ほど)に届くまで形を数えたか</li>
      <li>周期は質量と硬さで決まる。「周期は質量の平方根に比例」は、硬さが同じで質量を一様に何倍かにする(または1自由度の)ときの話</li>
      <li>固有値はモデルの質量と硬さの確かめにもなる(実測の周期と比べる)</li>
    </ul>
  </div>
);

const DAMP = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">減衰で聞くこと</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>減衰定数の値と根拠(構造の種類・揺れの大きさ)</li>
      <li>どの振動数(揺れの形)に合わせたか。効かせたい形がその間にあるか</li>
      <li>降伏などで吸うエネルギー(履歴減衰)と、粘性の減衰を二重に数えていないか</li>
      <li>硬さに比例する分を、初期の硬さで作っていないか(降伏の後に減衰が大きすぎる)</li>
    </ul>
  </div>
);

const INPUT = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">地震動の入力で聞くこと</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>入れた位置(基盤・地表・支点)と、波の定義(E・2E・E+F)。ソフトの入力の約束と合っているか</li>
      <li>地盤の境界(固定・波を吸う境界・自由地盤)</li>
      <li>引き戻し・振幅の調整・基線の補正の有無</li>
      <li>水平・鉛直・多方向、何本の波で、ばらつきをどう扱ったか、時間刻み</li>
    </ul>
  </div>
);

const S7 = SCENES7;
const C7 = '3階の塔(せん断型)と、説明用に作った揺れの記録';
const AXES = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">静的・動的と、線形・非線形は別の軸</p>
    <table className="mt-1 w-full">
      <thead>
        <tr className="text-ink-dim">
          <th className="text-left font-normal" />
          <th className="text-left font-normal">線形</th>
          <th className="text-left font-normal">非線形</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-t border-studio-700 align-top">
          <td className="pr-1 font-bold">静的</td>
          <td className="pr-1">線形静的(2章)</td>
          <td>弾塑性・大変形・接触(7〜9・11章)、荷重を増やして押す解析(プッシュオーバー)</td>
        </tr>
        <tr className="border-t border-studio-700 align-top">
          <td className="pr-1 font-bold">動的</td>
          <td className="pr-1">固有値・応答スペクトル・線形の時刻歴</td>
          <td>非線形の時刻歴(降伏・残ったずれ)</td>
        </tr>
      </tbody>
    </table>
  </div>
);

const scenes: ChapterScene[] = [
  { text: S7[0], seg: 0, at: 0, cond: C7, side: AXES },
  { text: S7[1], seg: 0, at: 1, cond: C7, side: MODES },
  { text: S7[2], seg: 0, at: 2, cond: C7 },
  {
    text: S7[3],
    seg: 0,
    at: 3,
    cond: C7,
    side: note('揺れの解析でも、釣り合いを確かめます。動的では、外からの力と反力に加えて、慣性力と減衰の力も含めて釣り合います(5章)。'),
  },
  { text: S7[4], seg: 0, at: 4, cond: C7 },
  {
    text: {
      kicker: '減衰の設定',
      head: '減衰は「どの揺れに合わせたか」まで決める',
      body: `よく使うレイリー減衰は、質量に比例する分と硬さに比例する分の和で、2つの振動数で決めた値に合わせます(ここでは 2 Hz と 8 Hz で 5%)。その外では減衰が大きくなり、降伏の後に減衰を足しすぎることもあります。`,
    },
    seg: 1,
    at: 0,
    cond: `レイリー減衰の式の値(α = ${RAY.alpha.toFixed(2)}、β = ${RAY.beta.toFixed(4)})。塔とは別の、説明用の振動数`,
    side: DAMP,
  },
  {
    text: {
      kicker: '地震動の入力',
      head: '与えた揺れが「E か 2E か E+F か」',
      body: '地震の波は基盤から上がり(E)、地表で返って下がります(F)。層の中の揺れは E + F、岩が地表に出た所では 2E。E と 2E を取り違えると入力は2倍ずれます。E + F との換えは、地盤の層と境界の性質に応じた計算が要ります(単純な倍率ではない)。',
    },
    seg: 1,
    at: 1,
    cond: '模式図(波は真下から上がるとした。矢印は波の進む向き)',
    side: INPUT,
  },
  {
    text: S7[5],
    seg: 0,
    at: 5,
    cond: C7,
    side: note('付加質量は、水と一緒に揺れる効果を質量に置き換えた近似です。水の深さ・形・水面の揺れ(スロッシング)まで扱えるかなど、使える範囲は 10章で。'),
  },
];

/** 12章 静的・動的・地震動(前の版の映像7 の場面 + 新しい場面) */
export default function Ch12({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[11]}
      segments={[SEG7, SEG_N]}
      scenes={scenes}
      lab={{ seg: 0, at: 6, text: S7[6], cond: C7 }}
      hint="揺れは見やすく誇張しています(周期・形・応答・減衰の線は計算値)。揺れの記録は説明用に作ったもの、地震動の入力の場面は模式図・なぞると回転・2本指で移動と拡大縮小"
      note="塔: 3つの同じ質量と、3つの同じ層のバネ(せん断の形)。1次の固有周期 0.5 秒、減衰 5%(レイリー減衰を1次と2次に合わせる)。時刻歴はニューマーク法(平均加速度)、0.01 秒刻み。揺れの記録は、いくつかの周期の揺れを重ねて作った説明用のもの(実際の地震や設計用の揺れではない)。降伏の場面は、1次の形に置きかえた1質点(完全弾塑性、降伏の力は弾性の最大の力の 60%。地面の揺れが終わった後も、入力 0 で静止するまで解き、そのときの変位を「残ったずれ」とする)。付加質量は下の2階に質量の半分ずつ、とした例。減衰の場面: レイリー減衰 h = α/(2ω) + βω/2 を 2 Hz と 8 Hz で 5% に合わせた値。"
    />
  );
}
