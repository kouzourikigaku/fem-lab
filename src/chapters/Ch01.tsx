import { CHAPTERS } from '../chapters.ts';
import { Ch01Show } from '../three/ch01.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type Info1 = { phase: number; P: number; f0: number; f1: number };
const SEG_N: Segment<Info1> = {
  make: (c) => new Ch01Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch01Show).info }),
  same: nearlySame,
  info0: { phase: -1, P: 0, f0: 0, f1: 0 },
  overlay: (at, i) =>
    at !== 3 || i.phase < 0 ? null : (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold text-ink">並んだ2本のばね(計算値)</p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody className="num">
              <tr>
                <td>合計の荷重</td>
                <td className="text-right font-bold">{i.P.toFixed(2)}</td>
              </tr>
              <tr>
                <td>硬いばね(硬さ 2)</td>
                <td className="text-right" style={{ color: i.phase >= 1 ? '#e11d48' : undefined }}>
                  {i.f0.toFixed(2)}
                </td>
              </tr>
              <tr>
                <td>柔らかいばね(硬さ 1)</td>
                <td className="text-right">{i.f1.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">どちらも降伏の力 1。完全弾塑性(降伏の後は力が増えない)</p>
        </div>
      </div>
    ),
};

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '力の流れ',
      head: '解析の前に、「力の流れ」を描く',
      body: '荷重がどの部材を通って支え・基礎へ流れるか、どこに大きな力が集まり、どこから壊れそうかを先に予想します。解析の答えをおかしいと気づくための物差しになります。',
    },
    seg: 0,
    at: 0,
    cond: '門形の骨組み。模式図',
  },
  {
    text: {
      kicker: '部材の中の力',
      head: '部材の中の力は、「4つ」に分けて見る',
      body: '部材の中の力は、軸力(引く・押す)、曲げ(反らせる)、せん断(ずらす)、ねじり(ねじる)の4つ。どの力が支配するかで、壊れ方も、選ぶモデルも変わります。',
    },
    seg: 0,
    at: 1,
    cond: '変形は模式図・誇張',
  },
  {
    text: {
      kicker: '剛性と耐力',
      head: '剛性(硬さ)と耐力(強さ)は、「別の性質」',
      body: '剛性はどれだけ変形するか、耐力はどこまで耐えるか。硬い部材が強いとは限りません。変形を確かめる照査と、壊れないかを確かめる照査は別に要ります。',
    },
    seg: 0,
    at: 2,
    cond: '荷重と変位の線は模式図。線の右端はグラフの端で、破断は描いていない',
  },
  {
    text: {
      kicker: '不静定と再配分',
      head: '不静定の構造では、「力の分担」が変わる',
      body: '支えや部材に余りがある(不静定の)構造では、力は硬い所に多く集まります。1か所が降伏して柔らかくなると、増えた力はほかの部材が受けます(再配分)。脆く壊れる所や座屈する所があれば、この粘りは期待できません。',
    },
    seg: 0,
    at: 3,
    cond: '並んだ2本の完全弾塑性のばね(硬さ 2 : 1、降伏の力は同じ)。脆い破壊と座屈は入れていない',
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        支えが2つの単純梁(静定)では、反力も断面力も釣り合いだけで決まり、硬さが変わっても分担は変わりません。断面の中で降伏が外から広がる話は 7章で。
      </p>
    ),
  },
  {
    text: {
      kicker: '剛性の種類',
      head: '「どの硬さ」で解いたかを確かめる',
      body: '荷重と変位が曲がった線になると、硬さの値は読み方で変わります。原点での初期の硬さ、いまの点での接線の硬さ、原点と結んだ割線の硬さ。ひび割れた鉄筋コンクリートなどは、目的に合う等価な硬さを決めて使います。',
    },
    seg: 0,
    at: 4,
    cond: '荷重と変位の線は模式図',
  },
];

/** 01章 力の流れと剛性 */
export default function Ch01({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[0]}
      segments={[SEG_N]}
      scenes={scenes}
      hint="変形は見やすく誇張しています。並んだばねの力は計算値、それ以外は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="力の流れ・部材の中の力・剛性と耐力・剛性の種類の場面は模式図です(計算値ではありません)。再配分の場面: 並んだ2本のばねを同じ変位で引く。硬さ 2 と 1、どちらも降伏の力 1 の完全弾塑性。荷重が 1.5 で硬いばねが降伏し(そのとき力は 1 と 0.5)、耐力は 2。"
    />
  );
}
