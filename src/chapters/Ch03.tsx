import { CHAPTERS } from '../chapters.ts';
import { SCENES5, SEG5 } from '../stages/Stage2.tsx';
import { Ch03Show } from '../three/ch03.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

/** 次元の決め方: 3つ目の向きで、形・荷重・支えが変わるか */
const DIMS: [string, string, string][] = [
  ['奥行きにずっと同じ(長い物)', '2D 平面ひずみ', '奥行きの向きに伸び縮みしない(εz = 0)。長い擁壁・トンネル・盛土'],
  ['薄くて、力は面の中だけ', '2D 平面応力', '板厚の向きの応力が 0(σz = 0)。薄い板を面の中の向きに引く・押す'],
  ['軸のまわりにぐるりと同じ', '2D 軸対称', '軸を含む断面だけ。円筒のタンク・円い基礎(荷重・支えもぐるりと同じ)'],
  ['どれでもない', '3D', '横からの力・面の外への力・局所の荷重・端の近く'],
];

type InfoN = { phase: number };
const SEG_N: Segment<InfoN> = {
  make: (c) => new Ch03Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch03Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
  overlay: (at, i) => {
    if (at === 0) {
      if (i.phase < 0) return null;
      // phase 0 = 立体と 2D の話、1〜3 = 3つの例、4 = 成り立たない例
      const cur = i.phase - 1;
      return (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              次元の決め方: 3つ目の向きで、形・荷重・支えが変わるか
            </p>
            <table className="mt-0.5 w-full text-[11px] leading-snug">
              <tbody>
                {DIMS.map(([q, a], k) => (
                  <tr key={k} className={k === cur ? 'bg-violet-100 font-bold' : cur >= 0 ? 'text-ink-dim' : ''}>
                    <td className="py-0.5 pr-1 align-top">{q}</td>
                    <td className="py-0.5 align-top whitespace-nowrap" style={{ color: k === 3 ? '#e11d48' : '#6d28d9' }}>
                      → {a}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {cur >= 0 && <p className="mt-0.5 text-[10.5px] leading-tight text-ink-dim">{DIMS[cur][2]}</p>}
            {cur < 0 && <p className="mt-0.5 text-[10.5px] leading-tight text-ink-dim">2D なら未知数が桁違いに少なく、計算も確かめも軽い</p>}
          </div>
        </div>
      );
    }
    if (at === 2 && i.phase >= 1)
      return (
        <div className={box}>
          <div className={`${card} border-rose-300`}>
            <p className="text-[11px] font-bold text-yield">対称で切るのは、変形の形まで対称なときだけ</p>
            <p className="text-[11.5px] leading-snug">形・支え・材料・荷重が対称でも、座屈や揺れの形は非対称になりうる。半分のモデルはそれを拘束して見逃す</p>
          </div>
        </div>
      );
    return null;
  },
};

const COND_EL = 'たわみと板厚は誇張。板の波打ちは模式図';
const S = SCENES5;
const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '2D か 3D か',
      head: '立体のまま解くか、「断面だけ(2D)」で解けるかを決める',
      body: '実物はどれも立体ですが、3つ目の向きで形も荷重も支えも変わらないなら、断面だけの 2D で解け、計算も確かめも軽くなります。3つ目の向きをどう扱うかで、平面ひずみ・平面応力・軸対称と呼び分けます。',
    },
    seg: 1,
    at: 0,
    cond: '形は模式図。矢印と輪は、2D で省く3つ目の向き',
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">「次元」とは</p>
        <p className="mt-0.5">3D は縦・横・奥行きの立体のまま、2D は1枚の断面(平面)だけを、要素に切って解くこと。平面ひずみ・平面応力・軸対称は、2D にするときに省いた3つ目の向きを、どう仮定したかの名前です。報告書で「2次元解析」とあれば、どの仮定かを確かめます。</p>
        <p className="mt-1.5 font-bold">3D の効果を無視してよいか</p>
        <p className="mt-0.5">両側の壁や地山で横から支えられる短い構造、局所にかかる荷重の広がり、端の近くは、断面だけでは表せません。迷うときは 3D のモデルと比べます。</p>
      </div>
    ),
  },
  {
    text: {
      kicker: '単位奥行き',
      head: '平面ひずみの断面の答えは「奥行き 1 m あたり」',
      body: 'この擁壁のような平面ひずみの断面では、力の答えは奥行き 1 m あたりの値です。軸力・せん断力・反力は kN/m、曲げモーメントは kN·m/m。応力と変位は奥行きを掛けない値です。平面応力は指定した厚さを、軸対称はぐるり一周分をどう扱うかを、ソフトの約束で確かめます。',
    },
    seg: 1,
    at: 1,
    cond: '平面ひずみの擁壁の例。形は模式図',
  },
  {
    text: S[0],
    seg: 0,
    at: 0,
    cond: COND_EL,
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">要素の並び</p>
        <p className="mt-0.5">
          線の要素(梁・柱)の中に、断面を数字で持つ<b>ビーム</b>と、断面を区画に分けて持つ<b>ファイバー</b>があります。ファイバーは別の次元の要素ではなく、梁・柱の断面の表し方です。ほかに、軸の力だけを伝える<b>トラス</b>、硬さだけを入れる<b>ばね</b>(支えや接合)もよく使います。
        </p>
      </div>
    ),
  },
  { text: S[1], seg: 0, at: 1, cond: COND_EL },
  { text: S[2], seg: 0, at: 2, cond: COND_EL },
  { text: S[3], seg: 0, at: 3, cond: COND_EL },
  { text: S[4], seg: 0, at: 4, cond: COND_EL },
  { text: S[5], seg: 0, at: 5, cond: COND_EL },
  {
    text: {
      kicker: '対称で切る',
      head: '対称で切ってよいのは、「変形の形」まで対称なとき',
      body: '形・支え・材料・荷重がすべて左右対称なら、半分だけ解けます。ただし、押された骨組みが横に揺れて座屈するように、答えの形が非対称になることがあります。半分のモデルはそれを拘束します。',
    },
    seg: 1,
    at: 2,
    cond: '門形の骨組み。座屈の形は模式図',
  },
];

/** 03章 次元と要素(前の版の映像5 の場面 + 新しい場面) */
export default function Ch03({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[2]}
      segments={[SEG5, SEG_N]}
      scenes={scenes}
      lab={{ seg: 0, at: 7, text: S[7], cond: COND_EL }}
      hint="たわみは見やすく誇張、断面の図は板厚を誇張、局部座屈の波・ピンのまわりの色・2D と対称の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="要素の場面の梁: 溶接 H形鋼 H-600×300×12×20(フィレットなし)、長さ 6 m、両端支持で真ん中に集中荷重、強軸まわりの曲げ。ファイバーは完全弾塑性(ひずみ硬化なし)、平面保持、せん断の変形と残留応力は入れていない。未知数は目安: ビームは 500 mm ごとに12要素、シェルはフランジとウェブの真ん中の面を要素の大きさで分割、ソリッドは板厚を指定の層に分割(節点の共有を数えたおおよその値)。シェル・ソリッドの絵のたわみは、ファイバーと同じ完全弾塑性の値で描いている。2D の3つの例・単位奥行き・対称の場面は、形も変形も模式図です(計算値ではありません)。"
    />
  );
}
