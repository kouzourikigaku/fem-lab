import { useMemo, useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import { SeriesMap } from '../ui/Series.tsx';
import type { ReactNode } from 'react';
import { meshPlate, solvePlate } from '../physics/plate2d.ts';
import { EC, Stage1Show } from '../three/stage1.ts';
import type { Lab1 } from '../three/stage1.ts';
import { Card, DeriveLink, LabSlider, Steps, StoryShell, openFormulas, useShow, openDerivation } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';
import { FitTex } from '../ui/Tex.tsx';

/** 中の場面(0〜9)の文。映像はこのうち MAIN だけを使い、3〜5 は補足「仕組みをくわしく」の図で使う */
export const ALL_SCENES: SceneText[] = [
  {
    kicker: 'なぜ FEM か',
    head: '穴ひとつで、「手計算」が効かなくなる',
    body: '板を引っぱると、手計算では「力 ÷ 面積」で平均の応力が出ます。でも穴があると、力は穴をよけて縁に集まり、平均の約3倍になります。この「どこが、どれだけきついか」を出すのが FEM です。まず単純な棒で、手順を1つずつ見ます。',
  },
  {
    kicker: '板でも ①②',
    head: '板でも同じ。形を四角い「要素」に切る',
    body: '穴あき板も同じ手順です。板を小さな四角い要素に切ります。棒では要素がバネ1本でしたが、板では四角い小片まるごとがバネにあたります。網目の線は、要素のさかい目です。',
  },
  {
    kicker: '③ 硬さを作る',
    head: 'ソフトが、要素ごとの「バネの硬さ」を計算する',
    body: '要素は、伸ばした分だけ引き戻すバネと同じです。その硬さは、形と材料からソフトが計算します。太いほど、短いほど硬く、この棒なら 3 : 2 : 1 です。',
  },
  {
    kicker: 'バネ1本の表',
    head: '片方だけ動かす実験で、「2×2 の表」を埋める',
    body: 'バネの片方を押さえて、もう片方だけを 1 動かします。動かした側には +k、押さえた側には −k の力が要ります。逆も同じ。この2つを並べたのが 2×2 の表です。',
  },
  {
    kicker: '全体の表 K',
    head: '節点を1つずつ動かすと、「全体の剛性 K」になる',
    body: '3本つないだ棒でも、節点を1つずつ動かします。節点1 を動かすと両側のバネが効いて、3 + 2 = 5 の力が要ります。これを全部の節点で並べたのが、全体の表 K です。',
  },
  {
    kicker: '支えて解く',
    head: '支えを入れて解くと、「節点の動き」が出る',
    body: '「壁の節点は動かない」と入れて解くと、各節点の動きが出ます。1列のバネには同じ力 P が伝わるので、伸びは P ÷ 硬さ。壁から足していくと、各節点の動きになります。',
  },
  {
    kicker: '⑤⑥⑦ 答えへ',
    head: '変位 → 伸び → 応力 → 「限界と比べる」',
    body: '隣の節点との動きの差が、その要素の伸びです。伸びを応力(面積あたりの力)に直し、最後に人が鋼の限界と比べます。これで「どこが、どれだけきついか」が分かります。',
  },
  {
    kicker: '板でも ④〜⑦',
    head: '2方向に動くから、「力の曲がり」と集中が分かる',
    body: '板では、力は穴をよけて曲がって流れます。節点は引く向きだけでなく、横にも動きます。だから節点1つに、横と縦の2つの動きを求めます。解くと、穴の上下の縁が平均の約3倍と分かります。',
  },
  {
    kicker: '線形の限界',
    head: '線形で分かるのは「降伏に届くか」まで',
    body: 'ここまでの解析は「線形静的解析」です。荷重が2倍なら、応力もぴったり2倍。降伏を超えても比例したまま答えが出ます。だから言えるのは「ここが降伏に届くか」までです。',
  },
  {
    kicker: '実験室',
    head: '要素の細かさを変えて、穴の縁を解く',
    body: '要素の細かさ・穴の大きさ・引く力を変えると、その場で解き直します。粗く切ると、穴の縁の値が小さく出ることを確かめてください。',
  },
  {
    kicker: '① 入れる',
    head: '人が入れるのは、「形・材料・支え・荷重」',
    body: '人が入れるのは4つだけです。形(長さと太さ)、材料(鋼の硬さと強さ)、支え(左端は動かない)、荷重(右端を 100 kN で引く)。バネの硬さは入れません。ソフトが計算します。',
  },
  {
    kicker: '④ 解く',
    head: '全部の釣り合いを「一度に解く」 → 節点の変位',
    body: '支えがないと、棒は丸ごと動いてしまい、答えが決まりません。支えがあると、どの節点も左右から引っぱる力がそろって止まる位置が1つに決まります(釣り合い)。ソフトは全部の節点の止まる位置を、まとめて一度に求めます。',
  },
  {
    kicker: '② 切る',
    head: '形を要素に切る。要素どうしは「節点」でつながる',
    body: '棒をいくつかに切ります。切った1つ1つが要素、つなぎ目が節点です。隣の要素は節点を共有するので、つながったまま動きます。どこまで細かく切るかは、人が決めます。',
  },
];

/** 映像で使う中の場面 */
const MAIN = [0, 10, 12, 2, 11, 6, 1, 7, 8, 9];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
/** スマホでは、いちばん新しいカードだけを出す(古いカードに付ける) */
const OLD = 'hidden sm:block';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';
const col = (e: number, t: string) => String.raw`\textcolor{${EC[e]}}{${t}}`;

/** K の表(要素ごとの色で)。cols = 埋めた列、sum = 足した数字で出す */
export function kTexCols(cols: number[], sum: boolean) {
  const K = [
    [3, -3, 0, 0],
    [-3, 5, -2, 0],
    [0, -2, 3, -1],
    [0, 0, -1, 1],
  ];
  const cell = (r: number, c: number) => {
    if (!cols.includes(c)) return String.raw`\textcolor{#cbd5e1}{\cdot}`;
    const parts: string[] = [];
    for (let e = 0; e < 3; e++) {
      const k = [3, 2, 1][e];
      if ((r === e || r === e + 1) && (c === e || c === e + 1)) parts.push(col(e, r === c ? `${k}` : `-${k}`));
    }
    if (!parts.length) return String.raw`\textcolor{#94a3b8}{0}`;
    return sum ? `${K[r][c]}` : parts.join('+');
  };
  const rows = [0, 1, 2, 3].map((r) => [0, 1, 2, 3].map((c) => cell(r, c)).join(' & ')).join(String.raw` \\ `);
  return String.raw`\begin{bmatrix} ${rows} \end{bmatrix}`;
}

/** FEM の7つの手順(人がやる = 紫、ソフトがやる = 青) */
const FLOW: { n: string; name: string; who: '人' | 'ソフト'; what: string }[] = [
  { n: '①', name: '入れる', who: '人', what: '形・材料・支え・荷重' },
  { n: '②', name: '切る', who: '人', what: '要素と節点に分ける(細かさは人が決める)' },
  { n: '③', name: '硬さを作る', who: 'ソフト', what: '形と材料から、要素ごとのバネの硬さ' },
  { n: '④', name: '解く', who: 'ソフト', what: '全部の節点が止まる位置(釣り合い)をまとめて求める → 節点の変位・反力' },
  { n: '⑤', name: '伸び', who: 'ソフト', what: '隣の節点の変位の差 → ひずみ' },
  { n: '⑥', name: '応力', who: 'ソフト', what: 'ひずみ × 材料の硬さ' },
  { n: '⑦', name: '判断', who: '人', what: '限界と比べる(線形なら「降伏に届くか」まで)' },
];
const WHO_C = { 人: '#6d28d9', ソフト: '#0369a1' };

/** いまの中の場面・段階で、どの手順の話か */
export function stepsOf(scene: number, phase: number): number[] {
  if (scene === 0) return phase >= 5 ? [0, 1, 2, 3, 4, 5, 6] : [];
  if (scene === 10) return [0];
  if (scene === 12) return [1];
  if (scene === 2) return [2];
  if (scene === 11) return [3];
  if (scene === 6) return phase <= 0 ? [3] : phase === 1 ? [4] : phase <= 3 ? [5] : [6];
  if (scene === 1) return [0, 1];
  if (scene === 7) return phase <= 4 ? [3] : phase === 5 ? [4, 5] : [6];
  if (scene === 8) return [6];
  return [];
}

/** カードの頭に出す手順の帯(いまの手順が光る) */
function StepBar({ on }: { on: number[] }) {
  if (!on.length || on.length === 7) return null;
  const cur = FLOW[on[0]];
  const label = on.length > 1 ? on.map((i) => FLOW[i].n).join('') + ' ' + on.map((i) => FLOW[i].name).join('・') : `${cur.n} ${cur.name}`;
  return (
    <div className={`${card} border-studio-600 py-1`}>
      <div className="flex gap-0.5">
        {FLOW.map((f, i) => {
          const a = on.includes(i);
          const c = WHO_C[f.who];
          return (
            <span
              key={f.n}
              className="flex h-[18px] w-[18px] items-center justify-center rounded-full border text-[11px] font-bold leading-none"
              style={a ? { background: c, borderColor: c, color: '#fff' } : { borderColor: c + '66', color: c + 'aa' }}
            >
              {f.n}
            </span>
          );
        })}
      </div>
      <p className="mt-0.5 text-[10.5px] font-bold leading-tight" style={{ color: WHO_C[cur.who] }}>
        {label} — {cur.who === '人' ? '人がやる' : 'ソフトがやる'}
      </p>
    </div>
  );
}

/** 7つの手順の地図(最初の場面の終わりと、横の欄) */
export function FlowMap({ on, compact }: { on: number[]; compact?: boolean }) {
  return (
    <div className={compact ? 'rounded-xl border border-studio-700 bg-studio-900 px-3 py-2' : `${card} border-studio-600`}>
      <p className={`font-bold text-ink ${compact ? 'text-xs' : 'text-[11px]'}`}>FEM の7つの手順</p>
      <table className="mt-0.5 w-full leading-snug">
        <tbody>
          {FLOW.map((f, i) => {
            const a = on.includes(i);
            return (
              <tr key={f.n} className={a || !on.length || on.length === 7 ? '' : 'opacity-45'}>
                <td className="pr-1 align-top text-[12px] font-bold" style={{ color: WHO_C[f.who] }}>
                  {f.n}
                </td>
                <td className={`whitespace-nowrap pr-1.5 align-top ${compact ? 'text-[12px]' : 'text-[11px]'} font-bold`}>{f.name}</td>
                <td className="whitespace-nowrap pr-1.5 align-top text-[10px] font-bold" style={{ color: WHO_C[f.who] }}>
                  {f.who}
                </td>
                <td className={`align-top ${compact ? 'text-[11.5px]' : 'hidden text-[10px] sm:table-cell'} text-ink-dim`}>{f.what}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** FEM で知りたいこと(最初の場面の終わり) */
function Goal() {
  return (
    <div className={`${card} border-comp`}>
      <p className="text-[11px] font-bold text-comp">FEM で知りたいこと</p>
      <ol className="list-decimal pl-4 text-[11.5px] leading-snug">
        <li>どこが、いちばんきついか</li>
        <li>そこは、どれだけきついか(材料の限界と比べる)</li>
        <li>どれだけ動くか</li>
      </ol>
    </div>
  );
}

/** 要素の4つの角が動いたときの3つの変わり方 */
function ElemShapes() {
  const sq = 'M6,6 L30,6 L30,30 L6,30 Z';
  const shapes: [string, string][] = [
    ['M3,6 L33,6 L33,30 L3,30 Z', '伸びる'],
    ['M6,10 L30,10 L30,26 L6,26 Z', '縮む'],
    ['M10,6 L34,6 L26,30 L2,30 Z', 'ゆがむ'],
  ];
  return (
    <div className="mt-0.5 flex gap-2">
      {shapes.map(([d, n]) => (
        <div key={n} className="flex flex-col items-center">
          <svg viewBox="0 0 36 36" className="h-9 w-9">
            <path d={sq} fill="none" stroke="#94a3b8" strokeDasharray="2 2" />
            <path d={d} fill="#fdba74" fillOpacity="0.5" stroke="#6d28d9" strokeWidth="1.5" />
          </svg>
          <span className="text-[10px] font-bold">{n}</span>
        </div>
      ))}
    </div>
  );
}

export function Overlay({ scene, phase, peak, elems, nodes, dof, load }: { scene: number; phase: number; peak: number; elems: number; nodes: number; dof: number; load: number; iter?: number }) {
  if (phase < 0) return null;
  const bar = <StepBar on={stepsOf(scene, phase)} />;
  if (scene === 10) {
    const R: [string, string][] = [
      ['形', '長さ 1 m ×3、断面積 3000・2000・1000 mm²'],
      ['材料', '鋼: 硬さ E = 205,000 N/mm²、降伏 235 N/mm²'],
      ['支え', '左端は動かない'],
      ['荷重', '右端を 100 kN で引く'],
    ];
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            人が入れるもの
          </p>
          <dl className="mt-0.5 space-y-0.5">
            {R.slice(0, Math.min(4, phase + 1)).map(([h, b], i) => (
              <div key={h} className={`flex gap-1.5 ${i < Math.min(3, phase) ? 'hidden sm:flex' : ''}`}>
                <dt className="shrink-0 text-[11px] font-bold">{h}</dt>
                <dd className="text-[11px] leading-snug">{b}</dd>
              </div>
            ))}
          </dl>
          {phase >= 4 && <p className="mt-0.5 text-[10.5px] font-bold leading-snug text-comp">バネの硬さは入れない → ③ でソフトが計算する</p>}
        </div>
      </div>
    );
  }
  if (scene === 12) {
    const T: [string, string][] = [
      ['3つの要素に切る', '要素 = 切った1つ1つ'],
      ['つなぎ目が節点', '隣の要素は同じ節点を共有する。片方の端が動けば、もう片方の端も同じだけ動く'],
      ['細かさは人が決める', '細かいほど答えは正確に近づき、計算は重くなる(映像9)'],
    ];
    const [h, b] = T[Math.min(2, phase)];
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            {h}
          </p>
          <p className="text-[11.5px] leading-snug">{b}</p>
        </div>
      </div>
    );
  }
  if (scene === 11) {
    return (
      <div className={box}>
        {bar}
        {phase <= 1 && (
          <div className={`${card} ${phase === 0 ? 'border-rose-300' : 'border-studio-600'}`}>
            <p className="text-[11px] font-bold" style={{ color: phase === 0 ? '#e11d48' : '#1b2740' }}>
              {phase === 0 ? '支えがないと、答えが決まらない' : '支えを入れる(① で入れたもの)'}
            </p>
            <p className="text-[11px] leading-snug">{phase === 0 ? 'どこまで動いても釣り合ってしまう。ソフトは「解けない」と言う' : '左端は動かない。これで動きが1つに決まる'}</p>
          </div>
        )}
        {(phase === 2 || phase === 3) && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">全部の節点が止まる位置を、まとめて求める</p>
            <p className="text-[11px] leading-snug">
              <b>釣り合う</b> = その節点を左右から引っぱる力(バネの力・荷重)が同じ大きさになり、そこで止まること
            </p>
            <FitTex className="mt-0.5 text-[15px] sm:text-[17px]">{String.raw`K\,u=F`}</FitTex>
            <p className="text-[10px] leading-tight text-ink-dim">K = バネの硬さの表、u = 節点の動き、F = 荷重</p>
          </div>
        )}
        {phase >= 4 && (
          <div className={`${card} border-orange-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
              出てくるもの
            </p>
            <p className="text-[11.5px] leading-snug">節点の変位: 0.16・0.41・0.89 mm</p>
            <p className="text-[11.5px] leading-snug">支えの反力: 100 kN(荷重と釣り合う)</p>
            <p className="text-[10px] leading-tight text-ink-dim">なぜこの値かは、補足「仕組みをくわしく」の ③ 支えて解く</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 0) {
    if (phase < 1) return null;
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-studio-600 ${phase >= 2 ? OLD : ''} ${phase >= 4 ? 'sm:hidden' : ''}`}>
          <p className="text-[11px] font-bold text-ink">手計算</p>
          <FitTex className="text-[17px] sm:text-xl">{String.raw`\sigma=\dfrac{P}{A}`}</FitTex>
          <p className="text-[10px] leading-tight text-ink-dim">力 ÷ 面積 = 平均の応力(どこも同じ、と考える)</p>
        </div>
        {phase >= 2 && (
          <div className={`${card} border-orange-300 ${phase >= 4 ? OLD : ''}`}>
            <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
              実際(FEM で解いた値)
            </p>
            <p className="text-[15px] font-bold leading-tight sm:text-lg">
              穴の縁 = 平均の <span className="num">{peak.toFixed(1)}</span> 倍
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">力が穴をよけて、縁に集まる</p>
          </div>
        )}
        {phase === 4 && <Goal />}
        {phase >= 5 && <FlowMap on={[0, 1, 2, 3, 4, 5, 6]} />}
      </div>
    );
  }
  if (scene === 1) {
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-violet-300 ${phase >= 2 ? OLD : ''}`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            要素 <span className="num">{elems.toLocaleString()}</span> 個
          </p>
          {phase >= 1 && (
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              節点 <span className="num">{nodes.toLocaleString()}</span> 個
            </p>
          )}
        </div>
        {phase >= 2 && (
          <div className={`${card} border-violet-300 ${phase >= 3 ? OLD : ''}`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              要素の中の約束
            </p>
            <p className="text-[11px] leading-snug">形は角の4つの節点の動きで決まる。辺はまっすぐのまま。</p>
            <p className="text-[11px] font-bold leading-snug">バネに当たるのは要素(四角い板の小片)まるごと。線はさかい目</p>
            <p className="text-[10px] leading-tight text-ink-dim">材料の硬さ E と板厚は要素ごとに持つ。隣の要素とは節点でつながる(くわしくは補足)</p>
          </div>
        )}
        {phase >= 3 && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">求めるもの</p>
            <p className="text-[13px] font-bold leading-snug">すべての節点の動き(変位)</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 2) {
    return (
      <div className={box}>
        {bar}
        {phase <= 1 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              {phase === 0 ? '要素 = バネ' : 'バネの硬さ(ソフトが計算)'}
            </p>
            {phase === 0 ? (
              <p className="text-[11.5px] leading-snug">伸ばした分だけ引き戻す</p>
            ) : (
              <>
                <FitTex className="text-[17px] sm:text-xl">{String.raw`k=\dfrac{E\,A}{L}`}</FitTex>
                <p className="text-[10px] leading-tight text-ink-dim">E = 材料の硬さ、A = 断面積、L = 要素の長さ(どれも ① で入れたもの)</p>
              </>
            )}
          </div>
        )}
        {phase === 2 && (
          <div className={`${card} border-sky-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#0284c7' }}>
              バネの戻す力
            </p>
            <FitTex className="text-[17px] sm:text-xl">{String.raw`\text{力} = k \times \text{伸び}`}</FitTex>
          </div>
        )}
        {phase >= 3 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              この棒のバネの硬さ
            </p>
            <p className="mt-0.5 text-[12px] font-bold leading-tight">
              <span style={{ color: EC[0] }}>① 3</span> : <span style={{ color: EC[1] }}>② 2</span> : <span style={{ color: EC[2] }}>③ 1</span>
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">太いほど、短いほど硬い</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 3) {
    const cell = (v: string, on: boolean) => <td className={`num px-1 text-center text-[13px] font-bold ${on ? '' : 'text-transparent'}`}>{v}</td>;
    const colB = phase >= 2;
    const colA = phase >= 4;
    return (
      <div className={box}>
        {bar}
        {phase >= 1 && phase <= 4 && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">要る力の表(k を単位に)</p>
            <table className="mt-0.5 w-full text-[10.5px] leading-snug">
              <thead>
                <tr className="text-ink-dim">
                  <th />
                  <th className={`px-1 font-bold ${phase >= 3 ? 'text-comp' : ''}`}>a を 1 動かす</th>
                  <th className={`px-1 font-bold ${phase <= 2 ? 'text-comp' : ''}`}>b を 1 動かす</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-studio-700">
                  <td className="pr-1 text-ink-dim">a に要る力</td>
                  {cell('+k', colA)}
                  {cell('−k', colB)}
                </tr>
                <tr className="border-t border-studio-700">
                  <td className="pr-1 text-ink-dim">b に要る力</td>
                  {cell('−k', colA)}
                  {cell('+k', colB)}
                </tr>
              </tbody>
            </table>
            <p className="mt-0.5 hidden text-[10px] leading-tight text-ink-dim sm:block">列 = どちらを動かしたか、行 = どこに要る力か</p>
          </div>
        )}
        {phase >= 5 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              両方動いたら、足すだけ
            </p>
            <FitTex className="text-[14px] sm:text-[16px]">{String.raw`\begin{aligned} f_a&=k\,u_a-k\,u_b\\ f_b&=-k\,u_a+k\,u_b\end{aligned}`}</FitTex>
            {phase >= 6 && <FitTex className="mt-0.5 text-[14px] sm:text-[16px]">{String.raw`\begin{bmatrix} f_a\\ f_b\end{bmatrix}=\begin{bmatrix} k&-k\\-k&k\end{bmatrix}\begin{bmatrix} u_a\\ u_b\end{bmatrix}`}</FitTex>}
            <p className="text-[10px] leading-tight text-ink-dim">{phase >= 6 ? '真ん中の 2×2 が、上の表そのもの' : '例: a が 0.3、b が 1 動くと、b に +0.7k、a に −0.7k'}</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 4) {
    const T: [string, string][] = [
      ['', ''],
      ['K の1列 = その節点だけを 1 動かしたときに、各節点に要る力', 'K を作るための仮の実験。実際の荷重(先端を引く)の分担とは別'],
      ['節点1 の列', '節点0 に −3、節点1 に 3 + 2 = 5、節点2 に −2、節点3 は 0'],
      ['節点0 の列', '+3 と −3。① しかつながっていない'],
      ['節点2 の列', '−2、2 + 1 = 3、−1'],
      ['節点3 の列', '−1 と +1'],
      ['0 が入る所', 'つながっていない節点どうし。動かしても力が伝わらない'],
    ];
    if (phase < 1) return null;
    if (phase >= 7)
      return (
        <div className={box}>
        {bar}
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">FEM で解く式</p>
            <FitTex className="text-[18px] sm:text-xl">{String.raw`K\,u=F`}</FitTex>
            <p className="text-[10px] leading-tight text-ink-dim">u = 節点の動き、F = 節点にかかる力(式の全体は右の欄)</p>
          </div>
        </div>
      );
    const [h, b] = T[phase];
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            {h}
          </p>
          {b && <p className="text-[11px] leading-snug">{b}</p>}
        </div>
      </div>
    );
  }
  if (scene === 5) {
    return (
      <div className={box}>
        {bar}
        {phase === 0 && (
          <div className={`${card} border-rose-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#e11d48' }}>
              支えがないと
            </p>
            <p className="text-[12px] leading-snug">どこまで動いても、バネは伸びない。答え u が1つに決まらない。</p>
          </div>
        )}
        {phase === 1 && (
          <div className={`${card} border-rose-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#e11d48' }}>
              支え(境界条件)
            </p>
            <FitTex className="text-[17px] sm:text-xl">{String.raw`u_0=0`}</FitTex>
            <p className="text-[10px] leading-tight text-ink-dim">0 行目と 0 列目(赤い帯)を外して、残りを解く</p>
          </div>
        )}
        {phase >= 2 && phase <= 3 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              解いた変位(× P/k₀)
            </p>
            <FitTex className="text-[15px] sm:text-[17px]">{String.raw`u_1=\tfrac{1}{3},\;u_2=\tfrac{5}{6},\;u_3=\tfrac{11}{6}`}</FitTex>
            <p className="text-[10px] leading-tight text-ink-dim">u は節点が動いた量(位置ではない)。反力 R = −P(壁が左へ引き戻す)</p>
          </div>
        )}
        {phase >= 4 && (
          <div className={`${card} border-sky-300 ${phase >= 5 ? OLD : ''}`}>
            <p className="text-[11px] font-bold" style={{ color: '#0284c7' }}>
              どのバネにも同じ力 P
            </p>
            <p className="text-[11px] leading-snug">1列につながっているので、先端の P がそのまま壁まで伝わる。力は分かれない</p>
          </div>
        )}
        {phase >= 5 && (
          <div className={`${card} border-violet-300 ${phase >= 6 ? OLD : ''}`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              伸び = 力 ÷ 硬さ
            </p>
            <FitTex className="text-[14px] sm:text-[16px]">{String.raw`\tfrac{P}{3},\;\tfrac{P}{2},\;\tfrac{P}{1}`}</FitTex>
            <p className="text-[10px] leading-tight text-ink-dim">同じ力でも、硬いバネ(k = 3)ほど伸びない</p>
          </div>
        )}
        {phase >= 6 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              壁から順に、伸びを足す
            </p>
            <FitTex className="text-[13px] sm:text-[15px]">{String.raw`\begin{aligned} u_1&=\tfrac13\\ u_2&=\tfrac13+\tfrac12=\tfrac56\\ u_3&=\tfrac56+1=\tfrac{11}{6}\end{aligned}`}</FitTex>
            {phase >= 7 && <p className="text-[11px] font-bold leading-snug text-comp">K u = F を解いた答えと同じ</p>}
          </div>
        )}
      </div>
    );
  }
  if (scene === 6) {
    const steps = ['動き', '伸び', '応力', '限界と比べる'];
    const on = phase <= 0 ? 0 : phase === 1 ? 1 : phase <= 3 ? 2 : 3;
    return (
      <div className={box}>
        {bar}
        <div className={`${card} border-studio-600 ${phase >= 5 ? OLD : ''}`}>
          <p className="flex flex-wrap items-center gap-1 text-[11px] font-bold">
            {steps.map((x, i) => (
              <span key={x} className="flex items-center gap-1">
                <span className={`rounded px-1 py-0.5 ${i === on ? 'bg-comp text-white' : i < on ? 'text-comp' : 'text-ink-dim'}`}>{x}</span>
                {i < 3 && <span className="text-ink-dim">→</span>}
              </span>
            ))}
          </p>
          {phase === 1 && <FitTex className="mt-1 text-[14px] sm:text-[16px]">{String.raw`\text{伸び}=\text{右の節点の動き}-\text{左の節点の動き}`}</FitTex>}
          {phase === 2 && (
            <>
              <FitTex className="mt-1 text-[14px] sm:text-[16px]">{String.raw`\text{応力}=E\times\dfrac{\text{伸び}}{\text{長さ}}`}</FitTex>
              <p className="text-[10.5px] leading-snug">鋼の限界は「面積あたりの力」で決まるので、応力に直す</p>
            </>
          )}
          {phase === 3 && <p className="mt-1 text-[11px] leading-snug">細い ③ は、同じ力を小さな面積で受けるので、応力が大きい。</p>}
          {phase === 4 && (
            <p className="mt-1 text-[11px] leading-snug">
              材料の限界: <b className="text-yield">降伏 235 N/mm²</b>(よく使う鋼 SS400)
            </p>
          )}
        </div>
        {phase >= 5 && (
          <div className={`${card} border-orange-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
              答え
            </p>
            <p className="text-[11.5px] leading-snug">
              <b>どこが</b>: ③(いちばん細い)
            </p>
            <p className="text-[11.5px] leading-snug">
              <b>どれだけ</b>: 100 N/mm² = 限界の 43%
            </p>
            <p className="text-[11.5px] leading-snug">
              <b>どれだけ動く</b>: 先端が約 0.9 mm
            </p>
            <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">例: 100 kN で引く。設計では許容値と比べる</p>
            <p className="mt-0.5 text-[10.5px] font-bold leading-tight text-comp">棒なら手計算でも同じ。FEM の出番は、力の通り道が曲がる板</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 7) {
    return (
      <div className={box}>
        {bar}
        {phase === 0 && (
          <div className={`${card} border-blue-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#1e3a8a' }}>
              力の通り道
            </p>
            <p className="text-[11px] leading-snug">棒: 1本道。節点は引く向きに動くだけ</p>
            <p className="text-[11px] leading-snug">板: 面の中を流れ、穴をよけて曲がる</p>
          </div>
        )}
        {phase >= 1 && phase <= 3 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              1つの節点の動き
            </p>
            <p className="text-[11px] leading-snug">白い輪 = 引く前の位置(水色の点線の網 = 引く前の形。動かない)</p>
            {phase >= 2 && <p className="text-[11px] leading-snug">紫の点 = 引いた後の位置。矢印 = 動いた向きと量(誇張)</p>}
            {phase >= 3 && <p className="text-[11px] font-bold leading-snug">矢印 = 横の動き + 縦の動き(引かれて右へ、幅が縮んで中心の側へ)</p>}
          </div>
        )}
        {phase === 4 && (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              未知数 = 節点 × 2(横と縦)
            </p>
            <p className="text-[13px] font-bold">
              <span className="num">{nodes.toLocaleString()}</span> × 2 = <span className="num">{dof.toLocaleString()}</span> 個
            </p>
            <p className="text-[10.5px] leading-snug">平面の要素: 板は曲がらず、節点は横と縦に動く</p>
            <p className="text-[10px] leading-tight text-ink-dim">板が曲がることも扱うシェルは、節点ごとに移動3つ + 回転3つ = 6つ(映像5)</p>
          </div>
        )}
        {phase === 5 && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">要素の4つの角が、横と縦に動くと</p>
            <ElemShapes />
            <p className="text-[10.5px] leading-snug">→ 応力の大きさと向きが分かる。紺の線が混む所 = 力が集まる所</p>
          </div>
        )}
        {phase >= 6 && (
          <div className={`${card} border-orange-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
              答え
            </p>
            <p className="text-[11.5px] leading-snug">
              <b>どこが</b>: 穴の上下の縁
            </p>
            <p className="text-[11.5px] leading-snug">
              <b>どれだけ</b>: 平均の <span className="num">{peak.toFixed(1)}</span> 倍
            </p>
            <p className="text-[10.5px] leading-snug">
              例: 平均 80 N/mm² でも、縁は <b className="text-yield">{Math.round(80 * peak)} N/mm²</b>。降伏 235 を超え、ここから降伏が始まる
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">穴の左右の縁は、逆に押される(青)。要素 {elems.toLocaleString()} 個の値</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 8) {
    const A: [string, string, string][] = [
      ['材料は弾性', 'バネのまま。降伏しない', '項目「材料」: 弾性 ⇔ 弾塑性(映像3)'],
      ['動きは小さい(微小変位)', '変位は求めるが、力のかかり方(向き・腕の長さ)は動く前の形で計算する。③ の硬さも1回だけ作る', '項目「形」: 微小変位 ⇔ 大変形(映像4)'],
      ['荷重はゆっくり(静的)', '時間で変わらない。揺れは考えない', '項目「荷重と時間」: 静的 ⇔ 動的(映像7)'],
      ['支え方は変わらない', '離れたり、当たったりしない', '外すと → 接触の解析(補足の地図)'],
      ['だから 硬さ K は一定', '上の約束の結果。荷重と答えが比例する', '座屈は起きない。座屈は別に照査する(映像6)'],
    ];
    return (
      <div className={box}>
        {bar}
        {phase === 0 && (
          <div className={card + ' border-orange-300'}>
            <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
              引く力 ×<span className="num">{load.toFixed(1)}</span>
            </p>
            <p className="text-[12px] leading-snug">変位も応力も ×{load.toFixed(1)}</p>
            <p className="text-[11px] leading-snug">
              例: 穴の縁 <b>{Math.round(80 * peak * load)} N/mm²</b>
              {80 * peak * load > 235 ? <span className="font-bold text-yield">(降伏 235 を超えても比例のまま = 現実にはない値)</span> : null}
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">平均 80 N/mm² で引いた例。⑦ で言えるのは「降伏に届くか」まで</p>
          </div>
        )}
        {phase >= 1 && phase <= 4 && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">線形静的解析の約束(映像2 で、解析の名前の6項目につなぐ)</p>
            <ul className="mt-0.5 space-y-1">
              {A.slice(0, phase >= 4 ? 5 : phase).map(([h, b, n], i) => (
                <li key={h} className={i < (phase >= 4 ? 4 : phase - 1) ? 'hidden sm:block' : ''}>
                  <p className="text-[12px] font-bold leading-tight">{h}</p>
                  <p className="text-[10.5px] leading-tight">{b}</p>
                  <p className="text-[10px] leading-tight text-ink-dim">{n}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {phase >= 5 && (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">足し合わせ(線形だからできる)</p>
            <p className="mt-0.5 text-[13px] font-bold">
              <span className={phase === 5 ? 'text-comp' : ''}>A</span> + <span className={phase === 6 ? 'text-comp' : ''}>B</span> ={' '}
              <span className={phase === 7 ? 'text-comp' : ''}>両方かけた答え</span>
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">動きも応力も足せる(ミーゼス応力どうしは足せない)</p>
          </div>
        )}
      </div>
    );
  }
  return null;
}

/** 足し合わせ・支えの場面の横の欄: K の式を段階に合わせて出す */
export function SideK({ scene, phase }: { scene: number; phase: number }) {
  if (scene === 4) {
    // 列を埋めた順: 節点1 → 0 → 2 → 3
    const cols = phase <= 1 ? [] : phase === 2 ? [1] : phase === 3 ? [1, 0] : phase === 4 ? [1, 0, 2] : [0, 1, 2, 3];
    return (
      <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
        <p className="flex items-center justify-between text-xs font-bold text-ink-dim">
          全体の剛性 K{phase < 6 ? '(列を埋めている途中)' : ''} <DeriveLink id="d1" />
        </p>
        <FitTex className="mt-1 text-[16px]">{String.raw`K=${kTexCols(cols, phase >= 6)}`}</FitTex>
        {phase >= 7 && (
          <FitTex className="mt-1 text-[14px]">{String.raw`${kTexCols([0, 1, 2, 3], true)}\begin{bmatrix} u_0\\u_1\\u_2\\u_3\end{bmatrix}=\begin{bmatrix} R\\0\\0\\P\end{bmatrix}`}</FitTex>
        )}
        <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">
          列 = どの節点を 1 動かしたか、行 = どの節点に要る力か。単位は k₀(③ のバネの硬さ)。色は ①②③ のどのバネから来た力か。{phase >= 7 ? 'R は壁の反力、P は引く力。' : ''}
        </p>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="flex items-center justify-between text-xs font-bold text-ink-dim">
        支えを入れて解く <DeriveLink id="d1" />
      </p>
      <FitTex className="mt-1 text-[16px]">{String.raw`\begin{bmatrix} 5&-2&0\\-2&3&-1\\0&-1&1\end{bmatrix}\begin{bmatrix} u_1\\u_2\\u_3\end{bmatrix}=\begin{bmatrix} 0\\0\\P\end{bmatrix}`}</FitTex>
      <FitTex className="mt-1 text-[15px]">{String.raw`R=3u_0-3u_1=-P`}</FitTex>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">支え(境界条件)を入れないと K は解けません。支えの入れ方で答えが変わるので、報告書でも必ず確かめる所です。</p>
    </div>
  );
}

/** 横の欄(中の場面の番号で)。補足の図からも使う */
export function SidePanel({ inner, phase }: { inner: number; phase: number }) {
  if (inner === 4 || inner === 5) return <SideK scene={inner} phase={phase} />;
  return <>{SIDE[inner]}</>;
}

const SIDE: Record<number, ReactNode> = {
  1: (
    <button onClick={() => openDerivation('mx-mesh')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 面の要素と切り方の決まり
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">何がバネにあたるか・材料の境目・穴のまわりの切り方</span>
    </button>
  ),
  0: <Steps title="手計算の考え方" steps={[['平均の応力', String.raw`\sigma=\dfrac{P}{A}`]]} note="穴のまわりのように形が急に変わる所では、応力がどう分かれるかを手計算では出せません。" />,
  3: (
    <Steps
      title="バネ1本の表(要素の剛性)"
      steps={[
        ['b だけ 1', String.raw`f_a=-k,\;\; f_b=+k`],
        ['a だけ 1', String.raw`f_a=+k,\;\; f_b=-k`],
        ['足すと', String.raw`\begin{bmatrix} f_a\\ f_b\end{bmatrix}=k\begin{bmatrix} 1&-1\\-1&1\end{bmatrix}\begin{bmatrix} u_a\\ u_b\end{bmatrix}`, 'd1'],
      ]}
      note="f は、その動きを保つために外から節点に加える力。押さえた側の力が逆向き(−)になるのは、バネがその節点を引っ張る(押す)から。"
    />
  ),
  2: (
    <Steps
      title="要素 = バネ"
      steps={[
        ['戻す力', String.raw`f=k\times\text{伸び}`],
        ['硬さ', String.raw`k=\dfrac{EA}{L}`, 'd1'],
      ]}
      note="同じ材料・同じ長さなら、断面積が3倍のバネは3倍硬い。"
    />
  ),
  6: (
    <Steps
      title="動き → 伸び → 応力 → 限界"
      steps={[
        ['伸び', String.raw`\text{右の節点の動き}-\text{左の節点の動き}`],
        ['応力', String.raw`\sigma=E\,\dfrac{\text{伸び}}{L}`, 'd1'],
        ['判定', String.raw`\sigma\;\text{と}\;\text{材料の限界}\;\text{を比べる}`],
      ]}
      note="伸び ÷ 長さ をひずみと呼びます。応力は動きから後で計算した値なので、動きよりも粗くなりやすい。"
    />
  ),
  7: (
    <Steps
      title="板で分かること"
      steps={[
        ['未知数', String.raw`\text{節点の数}\times 2`],
        ['応力', String.raw`\sigma_x,\ \sigma_y,\ \tau\ (\text{大きさと向き})`, 'd2'],
      ]}
      note="棒の応力は1つ(引く向き)だけ。板は3つあるので、力がどちらへ曲がって流れるかまで分かります。"
    />
  ),
  8: <SeriesMap on={1} />,
  11: (
    <Steps
      title="④ 解く"
      steps={[
        ['全部の釣り合い', String.raw`K\,u=F`, 'd1'],
        ['出てくるもの', String.raw`u\ (\text{節点の変位}),\ R\ (\text{反力})`],
      ]}
      note="K は ③ で作ったバネの硬さの表。支えがないと K u = F は解けない(答えが1つに決まらない)。"
    />
  ),
};

export default function Stage1() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<Lab1>({ m: 8, d: 0.2, load: 1 });
  const [ov, setOv] = useState({ phase: -1, peak: 0, elems: 0, nodes: 0, dof: 0, load: 1, iter: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const sh = new Stage1Show(c);
      sh.map = MAIN;
      return sh;
    },
    (sh) => {
      const i = sh.info;
      setOv((o) =>
        o.phase === i.phase && Math.abs(o.peak - i.peak) < 0.005 && o.elems === i.elems && o.nodes === i.nodes && o.dof === i.dof && Math.abs(o.load - i.load) < 0.05 && o.iter === i.iter
          ? o
          : { ...i, load: Math.round(i.load * 10) / 10 },
      );
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(MAIN.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const change = (p: Partial<Lab1>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  // 実験室の値(同じ計算を画面の数字のためにもう一度。細かい解は答え合わせ用)
  const res = useMemo(() => {
    const me = meshPlate(lab.m, lab.d);
    const r = solvePlate(me);
    return { peak: r.peak, elems: me.nElems * 4, dof: r.dof };
  }, [lab.m, lab.d]);
  const fine = useMemo(() => solvePlate(meshPlate(24, lab.d)).peak, [lab.d]);
  const inner = MAIN[scene];
  const SIG = 100; // 実験室の「平均の応力」の最大(N/mm²)
  const sig = lab.load * SIG;

  return (
    <StoryShell
      film={1}
      scene={scene}
      total={MAIN.length}
      text={ALL_SCENES[inner]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond="弾性・小さな変形(線形静的)"
      overlay={<Overlay scene={inner} {...ov} />}
      hint="変形は見やすく誇張しています(色と倍率は計算値)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {inner !== 9 && inner !== 8 && <FlowMap on={stepsOf(inner, ov.phase)} compact />}
          {SIDE[inner]}
          {inner === 6 && (
            <button onClick={() => openFormulas('仕組みをくわしく')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
              ▶ 補足: 仕組みをくわしく
              <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">バネの表 → 全体の表 K → 支えて解く</span>
            </button>
          )}
          {inner <= 8 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
              <Chip color="#1f2a44" text="外力(引く力)" />
              {inner === 2 && <Chip color="#0284c7" text="戻す力" />}
              <Chip color="#ea580c" text="引張の応力(濃いほど大きい)" />
              <Chip color="#6d28d9" text="要素・節点・寸法" />
            </div>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="条件">
            <LabSlider label="要素の細かさ" term="element" hint="穴のまわりの分け方の細かさ" value={lab.m} min={2} max={16} step={1} show={`${lab.m}`} color="#6d28d9" onChange={(v) => change({ m: v })} />
            <LabSlider label="穴の大きさ" hint="穴の直径 ÷ 板の幅" value={lab.d} min={0.1} max={0.5} step={0.05} show={lab.d.toFixed(2)} color="#6d28d9" onChange={(v) => change({ d: v })} />
            <LabSlider label="引く力" hint="平均の応力(力 ÷ 板の幅全体の断面積)" value={lab.load} min={0.1} max={1} step={0.05} show={`${Math.round(sig)} N/mm²`} color="#1f2a44" onChange={(v) => change({ load: v })} />
          </Card>
          <Card title="FEM の答え">
            <dl className="space-y-2 text-sm">
              <Row k="要素の数" v={`${res.elems.toLocaleString()} 個`} />
              <Row k="未知数(節点 × 2)" v={`${res.dof.toLocaleString()} 個`} note="対称を使って 4分の1 を解いた数" />
              <Row k="穴の縁の応力" v={`${Math.round(res.peak * sig)} N/mm²`} big />
              <Row k="平均に対する倍率" v={`${res.peak.toFixed(2)} 倍`} />
              <Row k="とても細かい分割の倍率" v={`${fine.toFixed(2)} 倍`} note="要素の細かさ 24 で解いた答え合わせ用の値" />
            </dl>
            <p className="mt-2 text-sm font-bold" style={{ color: Math.abs(res.peak - fine) / fine > 0.03 ? '#e11d48' : '#16a34a' }}>
              {Math.abs(res.peak - fine) / fine > 0.03
                ? `粗い分割です。穴の縁を ${Math.round((1 - res.peak / fine) * 100)}% 小さく見積もっています。`
                : '細かい分割の答えとの差は 3% 以内です。'}
            </p>
            <p className="mt-2 text-xs leading-relaxed text-ink-dim">
              引く力を変えても倍率は変わりません(線形)。穴の縁の応力が鋼の降伏の応力を超えても、線形の計算は比例のまま答えを出します。本当は降伏して力が周りへ回ります(映像3)。
            </p>
          </Card>
        </div>
      }
      note="板: 幅 W・長さ 2.5W の鋼板の中央に円孔。平面応力、E = 205,000 N/mm²、ν = 0.3。4節点の四角形要素(2×2 の積分点)で、節点の応力はまわりの要素の積分点の値を外挿して平均。上下・左右の対称を使って 4分の1 を解き、映して全体を描いています。倍率は板の幅全体で割った平均の応力に対する値で、穴の直径 0.2W では、とても細かい分割で 3.17〜3.18 倍(幅の限られた板の近似式 Roark では 3.13 倍。無限に広い板の理論値は 3 倍)。棒の例: 3つの要素の硬さを 3 : 2 : 1(単位 k₀)、先端を P で引く。変位は P/k₀ を単位にした値。"
    />
  );
}

function Row({ k, v, note, big }: { k: string; v: string; note?: string; big?: boolean }) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <dt>{k}</dt>
        <dd className={`num font-bold ${big ? 'text-2xl' : 'text-lg'}`}>{v}</dd>
      </div>
      {note && <p className="text-[11px] text-ink-dim">{note}</p>}
    </div>
  );
}

function Chip({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {text}
    </span>
  );
}

/** 旧映像1 の実験室(章の映像で使う) */
function Lab1View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab1>({ m: 8, d: 0.2, load: 1 });
  const change = (p: Partial<Lab1>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage1Show).lab = next;
  };
  const res = useMemo(() => {
    const me = meshPlate(lab.m, lab.d);
    const r = solvePlate(me);
    return { peak: r.peak, elems: me.nElems * 4, dof: r.dof };
  }, [lab.m, lab.d]);
  const fine = useMemo(() => solvePlate(meshPlate(24, lab.d)).peak, [lab.d]);
  const sig = lab.load * 100;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="条件">
        <LabSlider label="要素の細かさ" term="element" hint="穴のまわりの分け方の細かさ" value={lab.m} min={2} max={16} step={1} show={`${lab.m}`} color="#6d28d9" onChange={(v) => change({ m: v })} />
        <LabSlider label="穴の大きさ" hint="穴の直径 ÷ 板の幅" value={lab.d} min={0.1} max={0.5} step={0.05} show={lab.d.toFixed(2)} color="#6d28d9" onChange={(v) => change({ d: v })} />
        <LabSlider label="引く力" hint="平均の応力(力 ÷ 板の幅全体の断面積)" value={lab.load} min={0.1} max={1} step={0.05} show={`${Math.round(sig)} N/mm²`} color="#1f2a44" onChange={(v) => change({ load: v })} />
      </Card>
      <Card title="FEM の答え">
        <dl className="space-y-2 text-sm">
          <Row k="要素の数" v={`${res.elems.toLocaleString()} 個`} />
          <Row k="未知数(節点 × 2)" v={`${res.dof.toLocaleString()} 個`} note="対称を使って 4分の1 を解いた数" />
          <Row k="穴の縁の応力" v={`${Math.round(res.peak * sig)} N/mm²`} big />
          <Row k="平均に対する倍率" v={`${res.peak.toFixed(2)} 倍`} />
          <Row k="とても細かい分割の倍率" v={`${fine.toFixed(2)} 倍`} note="要素の細かさ 24 で解いた答え合わせ用の値" />
        </dl>
        <p className="mt-2 text-sm font-bold" style={{ color: Math.abs(res.peak - fine) / fine > 0.03 ? '#e11d48' : '#16a34a' }}>
          {Math.abs(res.peak - fine) / fine > 0.03
            ? `粗い分割です。穴の縁を ${Math.round((1 - res.peak / fine) * 100)}% 小さく見積もっています。`
            : '細かい分割の答えとの差は 3% 以内です。'}
        </p>
        <p className="mt-2 text-xs leading-relaxed text-ink-dim">
          引く力を変えても倍率は変わりません(線形)。穴の縁の応力が鋼の降伏の応力を超えても、線形の計算は比例のまま答えを出します。本当は降伏して力が周りへ回ります(7章)。
        </p>
      </Card>
    </div>
  );
}

type Ov1 = { phase: number; peak: number; elems: number; nodes: number; dof: number; load: number; iter: number };
/**
 * 旧映像1 のアダプター。at は旧映像1 の場面の順(0〜9。MAIN の番号)。
 * 9 は実験室。中の場面の番号は MAIN[at]
 */
export const SEG1: Segment<Ov1> = {
  make: (c) => {
    const sh = new Stage1Show(c);
    sh.map = MAIN;
    return sh;
  },
  setScene: (s, at) => s.setScene(at),
  read: (s) => {
    const i = (s as Stage1Show).info;
    return { ...i, load: Math.round(i.load * 10) / 10, iter: i.iter ?? 0 };
  },
  same: (o, i) => o.phase === i.phase && Math.abs(o.peak - i.peak) < 0.005 && o.elems === i.elems && o.nodes === i.nodes && o.dof === i.dof && Math.abs(o.load - i.load) < 0.05 && o.iter === i.iter,
  info0: { phase: -1, peak: 0, elems: 0, nodes: 0, dof: 0, load: 1, iter: 0 },
  overlay: (at, ov) => <Overlay scene={MAIN[at]} {...ov} />,
  side: (at, ov) => {
    const inner = MAIN[at];
    return (
      <>
        {inner !== 9 && inner !== 8 && <FlowMap on={stepsOf(inner, ov.phase)} compact />}
        {inner !== 8 && SIDE[inner]}
        {inner === 6 && (
          <button onClick={() => openFormulas('仕組みをくわしく')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
            ▶ 補足: 仕組みをくわしく
            <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">バネの表 → 全体の表 K → 支えて解く</span>
          </button>
        )}
        {inner <= 8 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
            <Chip color="#1f2a44" text="外力(引く力)" />
            {inner === 2 && <Chip color="#0284c7" text="戻す力" />}
            <Chip color="#ea580c" text="引張の応力(濃いほど大きい)" />
            <Chip color="#6d28d9" text="要素・節点・寸法" />
          </div>
        )}
      </>
    );
  },
  Lab: ({ show }) => <Lab1View show={show} />,
};
/** 旧映像1 の場面の文(MAIN の順) */
export const SCENES1: SceneText[] = MAIN.map((i) => ALL_SCENES[i]);
