import { CHAPTERS } from '../chapters.ts';
import { SCENES1, SEG1 } from '../stages/Stage1.tsx';
import { Ch02Show, CH02_M } from '../three/ch02.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type InfoG = { phase: number; nodeV: number; gaussV: number };
/** 新しい場面(積分点と節点の平均)の舞台 */
const SEG_G: Segment<InfoG> = {
  make: (c) => new Ch02Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch02Show).info }),
  same: nearlySame,
  info0: { phase: -1, nodeV: 0, gaussV: 0 },
  overlay: (_at, i) =>
    i.phase < 1 ? null : (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold text-ink">穴の縁の応力(引く応力の何倍か)</p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody>
              <tr>
                <td className="pr-2">積分点(いちばん近い点)</td>
                <td className="num text-right font-bold" style={{ color: '#6d28d9' }}>
                  {i.gaussV.toFixed(2)}
                </td>
              </tr>
              {i.phase >= 2 && (
                <tr>
                  <td className="pr-2">節点(外挿して平均)</td>
                  <td className="num text-right font-bold text-yield">{i.nodeV.toFixed(2)}</td>
                </tr>
              )}
              {i.phase >= 3 && (
                <tr>
                  <td className="pr-2">とても細かい分割</td>
                  <td className="num text-right font-bold">3.18</td>
                </tr>
              )}
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">細かさ {CH02_M}(粗い分割)で解いた値</p>
        </div>
      </div>
    ),
  side: () => (
    <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[13.5px] leading-snug">
      <p className="font-bold">応力は、変位から後で計算する</p>
      <p className="mt-0.5">
        FEM が直接解くのは節点の変位です。応力は変位の<b>傾き(微分)</b>から出すので、変位より誤差が大きくなりやすく、要素の中のどこで読むかでも値が変わります。
      </p>
      <p className="mt-1 text-[12.5px] text-ink-dim">報告書の応力が「積分点の値」か「節点で平均した値」か、要素の細かさはどれだけかを確かめます(細かさの確かめは 6章)。</p>
    </div>
  ),
};

const COND_LIN = '弾性・小さな変形(線形静的)';
const S = SCENES1;
const scenes: ChapterScene[] = [
  { text: S[0], seg: 0, at: 0, cond: COND_LIN },
  { text: S[1], seg: 0, at: 1, cond: COND_LIN },
  { text: S[2], seg: 0, at: 2, cond: COND_LIN },
  {
    text: S[3],
    seg: 0,
    at: 3,
    cond: COND_LIN,
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        「バネ」は硬さのたとえです。板や立体の要素では、ある向きに押すと別の向きにも力が出る、隣の節点にも力が伝わる、というつながりが表の中に入ります。
      </p>
    ),
  },
  {
    text: S[4],
    seg: 0,
    at: 4,
    cond: '小さな変形・線形弾性・初期ひずみなし(温度や塑性は入れていない)',
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        K u = F の形のまま解けるのは、この条件のとき。降伏・大きな変形・接触があると K が変わるので、荷重を刻んで解きます(7・10章)。FEM は釣り合いを点ごとではなく、「許した変形に対する仕事の釣り合い」として満たします(式は補足)。
      </p>
    ),
  },
  { text: S[5], seg: 0, at: 5, cond: COND_LIN },
  { text: S[6], seg: 0, at: 6, cond: COND_LIN },
  { text: S[7], seg: 0, at: 7, cond: COND_LIN },
  {
    text: {
      kicker: '積分点と平均',
      head: '応力は「積分点」で計算し、節点の値は平均したもの',
      body: '四角形の要素では、角が別々に動くので、同じ要素の中でもひずみと応力は場所ごとに違います。そこで要素の中の決まった数点(積分点)で測り、足し合わせて硬さを作り、応力もその点で計算します。節点の値は、そこから角へ延ばして隣の要素と平均したものです。',
    },
    seg: 1,
    at: 0,
    cond: '弾性・小さな変形。穴の直径 = 板の幅の 0.2、粗い分割(細かさ 4)',
    side: (
      <div className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">積分点とは</p>
        <ul className="mt-1 list-disc space-y-1 pl-4">
          <li>
            <b>要素の中でも値は場所ごとに違う</b>: 4つの角は別々に動き、中の動きは角の動きから補間します(形状関数)。ひずみはその傾きなので、場所で変わります。曲げなら上は縮み、下は伸びます。中のひずみが一定なのは、3節点の三角形の要素だけです。
          </li>
          <li>
            <b>硬さは足し合わせて作る</b>: 要素の硬さ(角を動かすのに要る力の表)は、場所ごとの「伸びの具合 × 材料の硬さ」を面全体で足し合わせて(積分して)決まります。ソフトは決まった数点で測り、重みをつけて足します。その点が積分点(ガウス点)。四角形の要素なら、ふつう縦2×横2 = 4点で、長方形ならこれで足し合わせはぴったり正しい値になります。
          </li>
          <li>
            <b>節点で測らない理由</b>: 同じ点数なら、この位置で測るのがいちばん正しく足せます。節点は隣の要素との境目で、ひずみ(傾き)が要素ごとに違い、値が1つに決まりません。応力も、積分点で読むと誤差が小さくなりやすい性質があります。
          </li>
          <li>
            <b>材料の状態も点ごと</b>: 降伏のように材料の硬さが変わる解析では、「降伏したか・残った塑性ひずみ」を積分点ごとに持ちます。同じ要素の中で、上の点だけ先に降伏することもあります(7章)。点を真ん中の1つに減らすと測り落としが出ます(6章のアワーグラス)。
          </li>
        </ul>
        <p className="mt-1">角(節点)の値や色の図は、積分点の値を延ばしたり平均したりして作ったものです。積分点は縁から少し内側にあるので、縁の値とは位置の分も違います。</p>
      </div>
    ),
  },
  {
    text: S[8],
    seg: 0,
    at: 8,
    cond: COND_LIN,
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        足し合わせ(重ね合わせ)が成り立つのは、どちらの荷重でも<b>同じ硬さ・同じ支え</b>のとき。降伏したり、支えが離れたり(接触)、形が大きく変わったりすると、足した答えは合いません。
      </p>
    ),
  },
];

/** 02章 FEM の基本原理(前の版の映像の場面 + 新しい場面) */
export default function Ch02({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[1]}
      segments={[SEG1, SEG_G]}
      scenes={scenes}
      lab={{ seg: 0, at: 9, text: S[9], cond: COND_LIN }}
      hint="変形は見やすく誇張しています(色と倍率は計算値)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="板: 幅 W・長さ 2.5W の鋼板の中央に円孔。平面応力、E = 205,000 N/mm²、ν = 0.3。4節点の四角形要素(2×2 の積分点)。節点の応力はまわりの要素の積分点の値を外挿して平均。上下・左右の対称を使って 4分の1 を解き、映して全体を描いています。倍率は板の幅全体で割った平均の応力に対する値で、穴の直径 0.2W では、とても細かい分割で 3.17〜3.18 倍(幅の限られた板の近似式 Roark では 3.13 倍。無限に広い板の理論値は 3 倍)。積分点と平均の場面は細かさ 4 の分割で、穴の縁の節点とそれにいちばん近い積分点の値。棒の例: 3つの要素の硬さを 3 : 2 : 1(単位 k₀)、先端を P で引く。"
    />
  );
}
