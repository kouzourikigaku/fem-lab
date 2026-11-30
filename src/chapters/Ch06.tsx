import { CHAPTERS } from '../chapters.ts';
import { SCENES9, SEG9 } from '../stages/Stage7.tsx';
import { Ch06Show, LOCK_CASES } from '../three/ch06.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

const SEG_N: Segment<{ phase: number; k: number }> = {
  make: (c) => new Ch06Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch06Show).info }),
  same: nearlySame,
  info0: { phase: -1, k: 0 },
  overlay: (at, i) =>
    at === 0 && i.phase >= 0 ? (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold text-ink">1次と2次の要素(四角形の例)</p>
          <table className="mt-0.5 w-full text-[11px] leading-snug">
            <tbody>
              <tr className="text-ink-dim">
                <td />
                <td className="pr-1 font-bold" style={{ color: '#6d28d9' }}>
                  1次
                </td>
                <td className="font-bold" style={{ color: '#ea580c' }}>
                  2次
                </td>
              </tr>
              <tr>
                <td className="pr-1">節点</td>
                <td className="pr-1">角の 4</td>
                <td>辺の真ん中も 8</td>
              </tr>
              <tr>
                <td className="pr-1">辺の形</td>
                <td className="pr-1">まっすぐ</td>
                <td>曲がれる</td>
              </tr>
              <tr>
                <td className="pr-1">曲げ</td>
                <td className="pr-1">細かく切る</td>
                <td>少ない要素で表せる</td>
              </tr>
              <tr>
                <td className="pr-1">計算</td>
                <td className="pr-1">軽い</td>
                <td>重い</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    ) : at !== 1 || i.phase === 1 || i.phase < 0 ? null : (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold text-ink">先端のたわみ(正解に対して。計算値)</p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody>
              {LOCK_CASES.map((c, k) =>
                k > i.k ? null : (
                  <tr key={k} className={k === i.k ? 'font-bold' : 'text-ink-dim'}>
                    <td className="pr-1">長さの向きに {c.nx} 個</td>
                    <td className="num text-right">{Math.round(c.r.ratio * 100)}%</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">高さの向きは 4 個のまま(高さだけ細かくしても、ほとんど変わらない)</p>
        </div>
      </div>
    ),
};

/** 症状 → 追加で確かめること → 採否の判断 */
const TRIAGE: [string, string, string, string][] = [
  ['細かさで値が動く', '変位だけ落ち着いても、照査に使う応力・ひずみが落ち着いたとは限らない', '照査に使う値で、細かさを2〜3通り比べた結果を出してもらう', '先に決めた精度と、限界の値までの余裕で判断。変化の割合だけでは決めない。動き続けるなら次の行'],
  ['細かくするほど増え続ける', '入隅・点の荷重・支えの角の特異点', '実際の形(すみ肉・丸み)、荷重の広がり、評価の位置', '特異点だから無視、ではない。断面力・離れた位置の応力・疲労の評価法で照査を選び直す'],
  ['硬すぎる(ロッキング)', '1次の完全積分の要素の曲げ、ほぼ体積の変わらない材料', '要素の種類と積分、板厚・長さの向きの分割、簡単な式との比較', '要素を変えるか分割を直すまで採用しない'],
  ['不自然な変形(アワーグラス)', '低減積分の要素', '砂時計の形の変形、人工のエネルギーの割合', '抑える設定とその影響を確かめてから採用'],
  ['軟化して1列に集まる', 'ひび割れ・軟化のある材料', '破壊エネルギーなどで要素の大きさに合わせているか', '合わせていなければ、耐力の値は要素の大きさしだい'],
];

const Triage = () => (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">見つけたら、どうするか</p>
    <ul className="mt-1 space-y-1.5">
      {TRIAGE.map(([s, w, c, d]) => (
        <li key={s}>
          <b>{s}</b>
          <span className="text-ink-dim">({w})</span>
          <br />→ 確かめる: {c}
          <br />→ 判断: {d}
        </li>
      ))}
    </ul>
    <p className="mt-1 text-ink-dim">要素のゆがみ(つぶれた四角・細長すぎる要素)も、同じように答えを悪くします。</p>
  </div>
);

/** 要素の数値の癖の場面の優先度 */
const PRIO_A = (
  <p className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <b>この先3つの場面の優先度は A</b>(要素の数値の癖)。報告書に「低減積分」「アワーグラス制御」「2次要素」とあれば、何を確かめればよいかが分かれば十分です。
  </p>
);

const S9 = SCENES9;
const COND9 = '穴の縁は FEM の値。内側の角と点の荷重は理論の増え方の模式図';
const scenes: ChapterScene[] = [
  {
    text: S9[0],
    seg: 0,
    at: 0,
    cond: COND9,
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        細かさを確かめるのは、<b>照査に使う値そのもの</b>で。変位が落ち着いても、応力やひずみはまだ動いていることがあります。
      </p>
    ),
  },
  {
    text: S9[1],
    seg: 0,
    at: 1,
    cond: COND9,
    side: (
      <p className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <b className="text-yield">特異点だから無視してよい、ではありません。</b>実物の形(丸み・すみ肉)ではどうか、断面力や少し離れた位置の応力で照査するか、疲労ではどの応力で評価するかを決め直します。平均して隠さない。
      </p>
    ),
  },
  { text: S9[2], seg: 0, at: 2, cond: COND9 },
  {
    text: {
      kicker: '1次と2次の要素',
      head: '要素の辺は、「まっすぐ」か「曲がれる」か',
      body: '1次の要素は角だけに節点があり、辺はまっすぐのまま動きます。2次の要素は辺の真ん中にも節点があり、辺が曲がれます。曲げのように形が曲がる変形を、2次は少ない要素で表せますが、節点が多いぶん計算は重くなります。',
    },
    seg: 1,
    at: 0,
    cond: '要素1つの模式図(曲げの形は式どおり、大きさは誇張)',
    side: PRIO_A,
  },
  {
    text: {
      kicker: 'ロッキング',
      head: '1次の要素は、曲げで「硬すぎる」ことがある',
      body: '辺がまっすぐな1次の要素は、曲がる形を台形でしか表せません。台形の中の積分点では横と縦の線が直角でなくなり、ソフトは本来ない「ずれ(せん断)」があると数えて、それに抵抗します。そのぶん硬すぎ、たわみが小さく出ます(ロッキング)。',
    },
    seg: 1,
    at: 1,
    cond: '平面応力の連続体の梁(長さ:高さ = 10:1、ν = 0.3)、端に曲げモーメント。たわみは誇張。要素1つの絵は模式図',
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        1次の要素がいつも悪いわけではありません。引張・圧縮が主の部材や、曲げの向きに十分細かく切った場合は問題になりにくい。ほぼ体積の変わらない材料(ゴム・塑性の進んだ金属)では、別の硬すぎ(体積ロッキング)もあります。
      </p>
    ),
  },
  {
    text: {
      kicker: 'アワーグラスと軟化',
      head: '直し方にも「副作用」がある',
      body: '積分点を真ん中の1つに減らす(低減積分)と、ロッキングは消えます。代わりに、真ん中で伸びも角の変化も出ない形には硬さが出ず、隣どうし互い違いの変形(アワーグラス)が出ることがあります。ひび割れて弱くなる材料では、壊れる所が1列の要素に集まり、答えが要素の大きさで変わります。',
    },
    seg: 1,
    at: 2,
    cond: '模式図',
    side: <Triage />,
  },
];

/** 06章 メッシュと数値の癖(前の版の映像9 の場面 + 新しい場面) */
export default function Ch06({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[5]}
      segments={[SEG9, SEG_N]}
      scenes={scenes}
      lab={{ seg: 0, at: 4, text: S9[4], cond: COND9 }}
      hint="穴の板の色と値、ロッキングのたわみは計算値。内側の角と点の荷重の柱の高さ、アワーグラスと軟化は模式図。変形は誇張・なぞると回転・2本指で移動と拡大縮小"
      note="穴の板: 2章と同じ平面応力の4節点要素で解いた値(穴の直径は幅の 0.2、4分の1 を対称で解く)。内側の角: 270° の角の近くの応力は 距離^(−0.456)(ウィリアムズの解)で大きくなるので、要素の大きさで読む最大値も同じ割合で増える、とした模式図(FEM で解いた値ではない)。ロッキング: 長さ 10・高さ 1 の片持ち梁を平面応力の4節点・2×2 の完全積分の要素で解き、端に曲げモーメント(断面に直線に分布する応力)をかけた値。正解は先端のたわみ M L²/(2EI)。1次と2次・ロッキングの要素1つの絵・アワーグラスの要素1つの絵は、純曲げの変位 u = −κxy、v = κx²/2 を、1次(角の4節点、直線の補間)と2次(8節点)で表した形の模式図です。十字は積分点を通る横と縦の線(2×2 は ±1/√3 の位置、低減積分は真ん中)。アワーグラスのメッシュと軟化の場面は模式図です。"
    />
  );
}
