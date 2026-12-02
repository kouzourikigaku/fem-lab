import { CHAPTERS } from '../chapters.ts';
import { ARCH } from '../physics/arch.ts';
import { ARC_STEPS, Ch11Show, DISP_STEPS, LOAD_STEPS, PEAK, SH } from '../three/ch11.ts';
import { openDerivation } from '../ui/Story.tsx';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type Info11 = { phase: number; k: number };

/** 荷重制御の各ステップ(計算値) */
const LoadTable = () => (
  <div className={box}>
    <div className={`${card} border-studio-600`}>
      <p className="text-[11px] font-bold text-ink">荷重制御のステップ(計算値。残り = 釣り合いのずれ ÷ 頂上の荷重)</p>
      <table className="mt-0.5 w-full text-[11px] leading-snug">
        <thead>
          <tr className="text-ink-dim">
            <th className="text-left font-normal">荷重 / 頂上</th>
            <th className="text-right font-normal">押し下げ / 高さ</th>
            <th className="text-right font-normal">反復</th>
            <th className="text-right font-normal">残り</th>
            <th className="text-right font-normal">収束</th>
          </tr>
        </thead>
        <tbody className="num">
          {LOAD_STEPS.map((s, i) => (
            <tr key={i} className={!s.converged || s.v > 2 * ARCH.h ? 'font-bold text-yield' : ''}>
              <td>{(s.P / PEAK).toFixed(2)}</td>
              <td className="text-right">{s.converged ? (s.v / ARCH.h).toFixed(2) : '—'}</td>
              <td className="text-right">{s.iters}</td>
              <td className="text-right">{(s.residual / PEAK).toExponential(0)}</td>
              <td className="text-right">{s.converged ? '○' : '×'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">{LOAD_STEPS[LOAD_STEPS.length - 1].converged ? '最後の行は「収束した」が、押し下げが高さの 2 倍を超えた裏返った先の答え。途中の道は飛ばされた' : '最後の行は、反復の上限(30 回)まで繰り返しても釣り合わなかった。頂上を越える荷重では、この枝の上に答えがない'}</p>
    </div>
  </div>
);

const ArcNote = () => (
  <div className={box}>
    <div className={`${card} border-studio-600`}>
      <p className="text-[11px] font-bold text-ink">弧長法(計算値)</p>
      <p className="text-[11.5px] leading-snug">
        {ARC_STEPS.length} ステップ、{ARC_STEPS.every((s) => s.converged) ? 'どれも収束' : '収束しないステップあり'}(反復は多くて {Math.max(...ARC_STEPS.map((s) => s.iters))} 回)。荷重はいちばん低い所で頂上の {(Math.min(...ARC_STEPS.map((s) => s.P)) / PEAK).toFixed(2)} 倍(負 = 引き上げないと釣り合わない)
      </p>
    </div>
  </div>
);

const SEG_N: Segment<Info11> = {
  make: (c) => new Ch11Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch11Show).info }),
  same: nearlySame,
  info0: { phase: -1, k: 0 },
  overlay: (at, i) => (at === 1 && i.phase >= 1 ? <LoadTable /> : at === 3 ? <ArcNote /> : null),
};

const CONV = (
  <div className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold text-yield">収束 = 正しい、ではない。収束しない = 壊れた、でもない</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>荷重制御で頂上を越えると、「収束した」答えが別の枝(裏返った先)のことがある</li>
      <li>収束しないのは、物理の限界のほか、要素・材料の決まり・接触・刻み・解き方の問題でも起きる</li>
      <li>許容値を緩めて通しても、根拠にはならない。人工の減衰などで安定させたら、その影響を確かめる</li>
      <li>見るもの: 荷重-変位の線、各ステップの残りと繰り返しの回数、刻みの自動調整、終わった理由</li>
    </ul>
      <button onClick={() => openDerivation('d3')} className="mt-2 block w-full rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
        ▶ 補足: 荷重を刻んで解く(式の導出)
        <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">接線の硬さ・残り・繰り返しの式</span>
      </button>
      <button onClick={() => openDerivation('mx-pl')} className="mt-2 block w-full rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
        ▶ 補足: 弾塑性解析の中身(荷重と変位の制御)
        <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">荷重で刻むか、変位で刻むか</span>
      </button>
  </div>
);

const EXPLICIT = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">陽解法(衝突・大きな変形の運動など)で確かめること</p>
    <p className="mt-0.5">ステップごとに繰り返して釣り合わせる代わりに、ごく小さな時間刻みで運動を進めます。時間刻みが安定の限界より小さいか、運動・内部・人工のエネルギーの釣り合いが崩れていないかを見ます。</p>
  </div>
);

const NOTE_D = `2本の棒の浅いアーチ(水平の長さ ${ARCH.a}、高さ ${ARCH.h}、軸の硬さ ${ARCH.EA}。弾性・大変形)の頂点を押し下げる1自由度の模型。釣り合いの式 P = 2N(h − v)/L を、荷重制御(ニュートン法)・変位制御・弧長法(荷重と押し下げを合わせた距離で刻む)で解いた値。許容値は釣り合いのずれ 10⁻¹⁰。模型は高さを ${SH} 倍に誇張して描いています。飛び移りの運動の場面は模式図です。`;

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '刻んで繰り返す',
      head: '荷重を刻んで、「釣り合うまで繰り返す」',
      body: '非線形では硬さが変わるので、一度には解けません。荷重を少し上げ、いまの硬さ(接線)で動きを見積もり、釣り合いのずれを直す、を繰り返します。ずれが許容値より小さくなれば、そのステップは収束です。',
    },
    seg: 0,
    at: 0,
    cond: '2本の棒の浅いアーチ(弾性・大変形)。高さは誇張',
  },
  {
    text: {
      kicker: '荷重制御',
      head: '荷重で刻むと、頂上の先で「飛ぶ」',
      body: '荷重を指定して刻む方法は、頂上(限界点)の手前までは追えます。頂上を越える荷重をかけると、下り坂を飛ばして裏返った先の答えが出るか、収束しません。',
    },
    seg: 0,
    at: 1,
    cond: '2本の棒の浅いアーチ。荷重は頂上の 0.25〜1.1 倍',
  },
  {
    text: {
      kicker: '変位制御',
      head: '押し下げで刻むと、「下り坂」も追える',
      body: '押し下げ(変位)を指定して刻むと、荷重が下がる下り坂も追えます。荷重が負の所は、引き上げないと釣り合わない状態です(矢印が上向き)。この模型では押し下げは単調に増えますが、ほかの構造では押し下げ自体が途中で戻る道(スナップバック)があり、変位制御でも追えません。',
    },
    seg: 0,
    at: 2,
    cond: '2本の棒の浅いアーチ',
  },
  {
    text: {
      kicker: '弧長法',
      head: '線に沿って刻むと、「頂上の先まで一続き」に',
      body: '荷重と押し下げを合わせた「線の上の距離」で刻むと(弧長法)、頂上・下り坂・裏返った先まで一続きにたどれます。点線の所(押し下げると荷重が減る所)は、荷重で押す実物では留まれない不安定な状態です。計算でたどれることと、実物がそこに留まれることは別です。',
    },
    seg: 0,
    at: 3,
    cond: '2本の棒の浅いアーチ',
    side: CONV,
  },
  {
    text: {
      kicker: '実物の飛び移り',
      head: '荷重で押す実物の飛び移りは、「勢いのある運動」',
      body: '荷重を加えて押す実物は、頂上の荷重に達すると、同じ荷重で釣り合う裏返った形へ勢いよく飛び、揺れながら止まります。弧長法がたどる静的な道とは別です。運動まで見るなら、質量と減衰を入れて時間で解きます(12章)。',
    },
    seg: 0,
    at: 4,
    cond: '模式図',
    side: EXPLICIT,
  },
];

/** 11章 非線形の解き方 */
export default function Ch11({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[10]}
      segments={[SEG_N]}
      scenes={scenes}
      hint="模型の高さは誇張しています。荷重と押し下げは計算値、飛び移りの運動は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={NOTE_D + ` 変位制御のステップ ${DISP_STEPS.length}、弧長法のステップ ${ARC_STEPS.length}。`}
    />
  );
}
