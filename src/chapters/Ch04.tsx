import { CHAPTERS } from '../chapters.ts';
import { beamBC } from '../physics/support.ts';
import { SCENESBC, SEGBC, condBC } from '../stages/StageBC.tsx';
import { SCENES5, SEG5 } from '../stages/Stage2.tsx';
import { Ch04Show, GROUND, GROUND_CASES, GROUND_DEPTH, GROUND_RES } from '../three/ch04.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type InfoN = { phase: number; k: number; settle: number };
const SEG_N: Segment<InfoN> = {
  make: (c) => new Ch04Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch04Show).info }),
  same: nearlySame,
  info0: { phase: -1, k: 0, settle: 0 },
  overlay: (at, i) =>
    at !== 1 || i.phase < 0 ? null : (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold text-ink">3つの値で範囲を確かめる(計算値)</p>
          <table className="mt-0.5 w-full text-[11px] leading-snug">
            <thead>
              <tr className="text-ink-dim">
                <th className="text-left font-normal">側面</th>
                <th className="text-right font-normal">沈下</th>
                <th className="text-right font-normal">沈下の差</th>
                <th className="text-right font-normal">深さ {GROUND_DEPTH} m の応力</th>
              </tr>
            </thead>
            <tbody className="num">
              {GROUND_CASES.map((c, k) =>
                k > i.k ? null : (
                  <tr key={k} className={k === i.k ? 'font-bold' : 'text-ink-dim'}>
                    <td className="pr-1">
                      {c.L} m{c.side === 'fixed' ? '・固定' : ''}
                    </td>
                    <td className="text-right">{(GROUND_RES[k].settleCenter * 1000).toFixed(1)} mm</td>
                    <td className="text-right">{((GROUND_RES[k].settleCenter - GROUND_RES[k].settleEdge) * 1000).toFixed(1)} mm</td>
                    <td className="text-right">{(-GROUND_RES[k].sigmaYAt(0.1, GROUND_DEPTH)).toFixed(0)} kN/m²</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">沈下の差 = 基礎の真ん中と端の差。側面は特に書かない所はローラー</p>
          {i.k >= 4 && <p className="mt-0.5 text-[10.5px] leading-tight text-yield">近い境界では、境界の種類で沈下が約 {Math.round((1 - GROUND_RES[4].settleCenter / GROUND_RES[0].settleCenter) * 100)}% 違う</p>}
        </div>
      </div>
    ),
  side: (at) =>
    at === 1 ? (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">範囲に決まった倍率はない</p>
        <p className="mt-0.5">側面の距離と境界の種類を変えて、見たい値(沈下・基礎の下の応力)が変わらなくなることを確かめます。底面の深さを変えるのは「層の厚さが違う」という別の条件で、人工の境界の確かめとは分けて考えます。</p>
        <p className="mt-1 text-[11.5px] text-ink-dim">底のない、無限に広い地盤を 2D で解くと、沈下は範囲を広げるほど増え続けて落ち着きません。地盤の厚さ・底の条件は、調査の結果から決めます。</p>
      </div>
    ) : null,
};

/** ピンと固定の比べ(真ん中に集中荷重 P) */
const PIN = beamBC(0, 0);
const FIX = beamBC(Infinity, Infinity);
const PinFix = () => (
  <div className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold text-yield">硬くすれば安全側、とは限らない</p>
    <table className="mt-1 w-full">
      <thead>
        <tr className="text-ink-dim">
          <th className="text-left font-normal" />
          <th className="text-right font-normal">両端ピン</th>
          <th className="text-right font-normal">両端固定</th>
        </tr>
      </thead>
      <tbody className="num">
        <tr>
          <td>真ん中のたわみ</td>
          <td className="text-right">{PIN.mid.toFixed(2)}</td>
          <td className="text-right">{FIX.mid.toFixed(2)}</td>
        </tr>
        <tr>
          <td>真ん中の曲げ(PL)</td>
          <td className="text-right">{PIN.mMid.toFixed(3)}</td>
          <td className="text-right">{FIX.mMid.toFixed(3)}</td>
        </tr>
        <tr>
          <td>端の曲げ(PL)</td>
          <td className="text-right">{Math.abs(PIN.mL).toFixed(3)}</td>
          <td className="text-right font-bold text-yield">{Math.abs(FIX.mL).toFixed(3)}</td>
        </tr>
      </tbody>
    </table>
    <p className="mt-1">実物より<b>硬く</b>(固定に近く)仮定すると、真ん中の曲げとたわみを小さく見積もります。実物より<b>柔らかく</b>(ピンに近く)仮定すると、端と接合部の曲げを小さく見積もります。どちらに外れても、どこかの照査が甘くなります。接合の硬さの根拠を確かめ、迷うなら両方の仮定で確かめます。</p>
  </div>
);

const BC = SCENESBC;
const scenes: ChapterScene[] = [
  { text: BC[0], seg: 0, at: 0, cond: condBC(0, 0) },
  { text: BC[1], seg: 0, at: 1, cond: '弾性の梁(鋼)。止めすぎの例は荷重なしで温度 +30℃' },
  {
    text: {
      kicker: '接合の回転の拘束',
      head: '接合の回転の拘束を、「ピン・回転ばね・固定」で比べる',
      body: '実物の接合の回転の拘束は、ピンと固定の間のことが多く、回転ばねで表せます。固定に近づけると真ん中のたわみと曲げは減り、端の曲げは増えます。硬く仮定しても柔らかく仮定しても、どこかを小さく見積もります。',
    },
    seg: 0,
    at: 2,
    cond: condBC(2, 0),
    side: <PinFix />,
    noSegSide: true,
  },
  {
    text: {
      kicker: '剛域と多点拘束',
      head: '交わる所を「硬くつなぐ」のは、便利だが要注意',
      body: '柱と梁が交わる所の剛域や、要素の種類の違う所を1点に硬くつなぐ多点拘束(MPC)は、よく使う表し方です。つなぎすぎると、接合を実物より硬くします。どこを、どの範囲で硬くしたかを確かめます。',
    },
    seg: 2,
    at: 0,
    cond: '形は模式図',
  },
  {
    text: {
      kicker: '切り出しの範囲',
      head: '地盤を切り出す範囲は、「変えて確かめる」',
      body: `厚さ ${GROUND.H} m の地盤の層の上に、幅 ${2 * GROUND.b} m の帯状の基礎。側面の境界を遠ざけると、ある距離から沈下が変わらなくなります。境界が近いままだと、境界の種類でも答えが変わります。`,
    },
    seg: 2,
    at: 1,
    cond: `平面ひずみ・線形弾性、層の厚さ ${GROUND.H} m・底は硬い層。沈下は誇張`,
  },
  {
    text: SCENES5[6],
    seg: 1,
    at: 6,
    cond: 'たわみと板厚は誇張',
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">詳細モデル(サブモデル)の前提</p>
        <p className="mt-0.5">全体モデルの変位を詳細モデルの切り口に渡すときは、切り口を評価する所から十分離します。詳細部が降伏したりひび割れたりして全体の力の分担が変わるなら、一方向の受け渡しでは足りません。</p>
      </div>
    ),
  },
  { text: BC[3], seg: 0, at: 3, cond: '弾性の梁、真ん中に集中荷重。揺れの形は模式図' },
];

/** 04章 範囲・境界・接合(前の版の映像8・5 の場面 + 新しい場面) */
export default function Ch04({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[3]}
      segments={[SEGBC, SEG5, SEG_N]}
      scenes={scenes}
      lab={{ seg: 0, at: 6, text: BC[6], cond: condBC(6, 0) }}
      hint="たわみ・伸び・沈下は見やすく誇張しています(比と数値は計算値)・剛域と MPC の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={`梁は一様な断面の弾性の梁(長さ L・曲げの硬さ EI)。両端で縦に支え、真ん中に集中荷重 P。端の回転ばねの硬さは kL/EI で表し、0 がピン、∞ が固定。端の曲げはたわみ角の釣り合いで解いた厳密な値。温度でこもる圧縮の応力は、両端の横を完全に止めた鋼(E = 205,000 N/mm²、線膨張係数 12×10⁻⁶/℃)の値。地盤の場面: 平面ひずみ・4節点の四角形要素(2×2 の積分点)・線形弾性、層の厚さ ${GROUND.H} m、E = 30,000 kN/m²、ν = 0.3、帯状の基礎(幅 ${2 * GROUND.b} m)に一様な圧力 ${GROUND.q} kN/m²。左右対称で右半分を解き、要素は 0.25 m × 0.5 m(側面を遠ざけるときも基礎の近くの細かさは同じ)。沈下は ${30} 倍に誇張して描いています。地盤の非線形・地下水・基礎の硬さは入れていません。`}
    />
  );
}
