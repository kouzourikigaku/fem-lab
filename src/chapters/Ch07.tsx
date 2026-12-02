import { CHAPTERS } from '../chapters.ts';
import { SCENES3, SEG3 } from '../stages/Stage3.tsx';
import { Ch07Show } from '../three/ch07.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const SEG_N: Segment<{ phase: number }> = {
  make: (c) => new Ch07Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch07Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
};

const BASIS = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">材料の値は、どこから決めたか</p>
    <p className="mt-0.5">規格の値か、試験の値か、既にある構造物から取った値か。強さの種類(平均・特性値・設計値)と安全係数の入れ方は 13章で扱います。</p>
    <p className="mt-1">ソフトにその材料の設定があることと、その現象を正しく再現できることは別です。初期設定も仮定の1つ。採用した構成則(材料の決まり)と、使える範囲・確かめた例を聞きます。</p>
    <p className="mt-1.5 font-bold">鉄筋コンクリートの壊れる手前まで解くときに聞くこと</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>再現する現象と、外した現象(ひび割れ後のせん断の伝わり、鉄筋との付着すべり、鉄筋の座屈・破断)</li>
      <li>材料の値の元になった試験の条件(拘束の有無・載荷の速さ)</li>
      <li>同じ仕組みの実験を再現できた例</li>
    </ul>
  </div>
);

const S3 = SCENES3;
const COND3 = '完全弾塑性の鋼・残留応力なし。局部座屈と破断は入れていない';
const scenes: ChapterScene[] = [
  {
    text: S3[0],
    seg: 0,
    at: 0,
    cond: COND3,
    side: <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">線形では硬さが一定なので、荷重を何倍にしても答えは同じ倍率になり、別々の荷重の答えを足し合わせられます(2章)。降伏するとどちらも成り立ちません。</p>,
  },
  { text: S3[1], seg: 0, at: 1, cond: COND3 },
  {
    text: {
      kicker: '履歴',
      head: '材料の答えは、「どう載せてきたか」で変わる',
      body: '降伏した鋼を戻すと、伸びが残ります。地震のように押し引きを繰り返すと、同じ最大の伸びでも、残る変形や傷み方は履歴で変わります。繰り返しの性質をどう入れたかを確かめます。',
    },
    seg: 1,
    at: 0,
    cond: '模式図(曲線の形は説明用)',
  },
  {
    text: S3[3],
    seg: 0,
    at: 3,
    cond: COND3,
    side: <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">ここで見るのは、1つの断面の中で降伏が外から広がる話です。部材どうしの力の分担が変わる話(不静定の構造の再配分)は 1章。</p>,
  },
  {
    text: {
      kicker: 'コンクリート',
      head: 'まわりから押さえないコンクリートは、「押すと下がり、引くと割れる」',
      body: 'まわりから押さえないコンクリートは、押すと頂上の後に力が下がり(軟化)、引くと圧縮の 1 割ほどで割れます。大きなひびは頂上のあたりでほぼ一度に現れ、縦に割れるか円錐形に壊れるかは端の拘束で変わります。帯筋などで押さえると粘りが増えます。',
    },
    seg: 1,
    at: 1,
    cond: '模式図(曲線の形は説明用)。左の円柱は加圧板との間に滑る板、右はふつうの試験',
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">FEM では、どう出てくるか</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            <b>端の条件で壊れ方が変わる</b>: 加圧板の摩擦(端の横の動きを止めるか)をどう入れたかで、縦割れにも円錐形にもなります(境界条件は 4章)。
          </li>
          <li>
            <b>ひびは線ではなく「帯」</b>: よく使う分散ひび割れ・損傷塑性のモデルでは、ひびは積分点ごとの「割れた・傷んだ」状態として、広がりで出ます。1本1本の線を出すのは、ひびを不連続として扱う別のモデルです。
          </li>
          <li>
            <b>軟化は要素の大きさに合わせる</b>: 頂上の後は壊れる所が狭い帯に集まり、要素の大きさで答えが変わります(6章の局所化)。破壊エネルギーで合わせているかを確かめます。ひびの位置・本数は当てにしません。
          </li>
          <li>
            <b>入れる曲線にも試験の影響がある</b>: 材料の決まりに入れる応力とひずみの曲線(特に下り坂)は、試験体の大きさや端の拘束を含んだ値です。
          </li>
        </ul>
        <p className="mt-1 text-ink-dim">鉄筋コンクリートの壊れる手前までを解くなら、軟化・ひび割れの後の力の伝わり方・鉄筋との付着の仮定が結果を左右します。</p>
      </div>
    ),
  },
  {
    text: {
      kicker: '地盤',
      head: '地盤は、「押さえる力とひずみ」で硬さが変わる',
      body: '地盤は、土の粒どうしを押しつける力(有効な拘束圧)が大きいほど硬く強く、ひずみが大きいほど硬さが下がります。水が抜けるか(排水か非排水か)でも答えが変わります。深さ・水の条件・揺れの大きさに合った値を使ったかを確かめます。',
    },
    seg: 1,
    at: 2,
    cond: '模式図(曲線の形は説明用)',
    side: BASIS,
  },
  {
    text: S3[4],
    seg: 0,
    at: 4,
    cond: COND3,
    side: <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">解き方の詳しい手順はソフトの仕事。確かめるのは「刻み方・繰り返しの回数・釣り合いの残りの許容値・終わった理由」です(11章)。</p>,
  },
  { text: S3[5], seg: 0, at: 5, cond: COND3 },
];

/** 07章 材料の非線形(前の版の映像3 の場面 + 新しい場面) */
export default function Ch07({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[6]}
      segments={[SEG3, SEG_N]}
      scenes={scenes}
      lab={{ seg: 0, at: 6, text: S3[6], cond: COND3 }}
      hint="たわみ・伸びは見やすく誇張しています(色とグラフは計算値)。履歴・コンクリート・地盤の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="梁: 溶接 H形鋼 H-600×300×12×20、長さ 6 m、両端支持で真ん中に集中荷重、強軸の曲げ。鋼は完全弾塑性(降伏の後は力が増えない。ひずみ硬化なし)、断面は平らなまま(ファイバーの計算)。耐力は全塑性モーメント Mp(降伏モーメントの約 1.12 倍)。柱の座屈の形は模式図(座屈の大きさは 8章で計算)。履歴・コンクリート・地盤の曲線は、性質の傾向を示す模式図で、特定の材料の値ではありません。"
    />
  );
}
