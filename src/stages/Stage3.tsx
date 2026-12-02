import { useMemo, useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import type { ReactNode } from 'react';
import { FY, MY_KNM, P_MY_KN, SHAPE, fiberStress, fibers, curvatureOf } from '../physics/hbeam.ts';
import { PAR_FIRST, PAR_ULT, beamCurve, beamDefl, newton } from '../physics/plastic.ts';
import { NT_STEPS, Stage3Show } from '../three/stage3.ts';
import type { Lab3 } from '../three/stage3.ts';
import { Card, LabMore, LabSlider, Readout, Steps, openDerivation } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

const SCENES: SceneText[] = [
  {
    kicker: '線形の限界',
    head: '線形の解析は、「降伏」を知らない',
    body: '同じ梁を、線形の材料(奥)と、鋼に近い弾塑性の材料(手前)で押し比べます。降伏までは同じ答え。その先、線形は「応力 200% でも持つ」と答えますが、弾塑性の梁は真ん中が折れ曲がって止まりません。',
  },
  {
    kicker: '鋼の性質',
    head: 'バネが途中で「伸びるだけ」に変わる',
    body: '鋼を引くと、はじめはバネのように力に比例して伸びます。降伏すると、力は増えずに伸びだけが進みます。力を抜くと、伸びの一部が残ります。',
  },
  {
    kicker: '力が回る',
    head: '1か所が降伏しても、「まだ壊れない」',
    body: '真ん中だけ硬いバネを3本並べて引きます。硬い真ん中が先に限界になりますが、まだ壊れません。増えた分は、残りのバネが受け持ちます。',
  },
  {
    kicker: '梁でも同じ',
    head: '初めての降伏と、「耐力」は違う',
    body: '梁を押すと、外側から降伏が始まり、内側へ広がります。断面の全部が降伏した所が耐力です。その後は、力は増えずに曲がりだけが増えます。',
  },
  {
    kicker: '解き方',
    head: '荷重を「刻んで」、釣り合うまで繰り返す',
    body: '降伏すると硬さが変わるので、一度では解けません。荷重を少しずつ増やし、そのたびに「解く → 直す」を繰り返します。紫の点が1回の計算です。',
  },
  {
    kicker: '注意',
    head: '弾塑性だけでは、「座屈」は出てこない',
    body: '弾塑性だけで細長い柱を押すと、「つぶれるまで真っすぐ」という答えが出ます。実際は、もっと手前で曲がって壊れます(座屈)。これには形の非線形も要ります。',
  },
  {
    kicker: '実験室',
    head: '線形と弾塑性で、同じ梁を押し比べる',
    body: '荷重を上げて、線形と弾塑性を切り替えてみてください。降伏を超えると、答えの差が広がります。',
  },
];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

/** 小さなグラフ(SVG)。xs・ys は軸の最大、lines は折れ線、dot は今の点 */
export function MiniPlot(props: {
  xs: number;
  ys: number;
  xl: string;
  yl: string;
  lines: { pts: [number, number][]; color: string; dash?: boolean; w?: number }[];
  dot?: [number, number];
  dotColor?: string;
  marks?: { at: [number, number]; text: string; color: string; dx?: number; dy?: number }[];
  /** 縦軸の目盛り(点線を横に引き、軸の左に名前) */
  yTicks?: { v: number; label: string; color: string; dy?: number }[];
  /** 点を打つ(r = 半径) */
  dots?: { at: [number, number]; r: number; color: string; hollow?: boolean }[];
  /** いまの点(dot)の横に出す値 */
  dotLabel?: string;
  /** 横軸の目盛り(軸の下に数字) */
  xTicks?: { v: number; label: string }[];
  /** 図の大きさ(viewBox)。横に広い所では広くして、文字を大きくしすぎない */
  w?: number;
  h?: number;
}) {
  const W = props.w ?? 220;
  const H = props.h ?? 120;
  // 目盛りの数字があるときは、軸の名前をその下に置く(重ならないように)
  const B = props.xTicks ? 24 : 18;
  const X = (v: number) => 26 + (v / props.xs) * (W - 34);
  const Y = (v: number) => H - B - (v / props.ys) * (H - B - 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full">
      <line x1={X(0)} y1={Y(0)} x2={X(props.xs)} y2={Y(0)} stroke="#94a3b8" />
      <line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(props.ys)} stroke="#94a3b8" />
      <text x={X(props.xs)} y={Y(0) + (props.xTicks ? 21 : 13)} textAnchor="end" fontSize="9" fill="#55637b">
        {props.xl}
      </text>
      <text x={X(0) + 4} y={Y(props.ys) + 4} fontSize="9" fill="#55637b">
        {props.yl}
      </text>
      {props.yTicks?.map((t) => (
        <g key={t.label}>
          <line x1={X(0)} y1={Y(t.v)} x2={X(props.xs)} y2={Y(t.v)} stroke={t.color} strokeWidth="0.8" strokeDasharray="2 3" opacity="0.7" />
          <text x={X(0) - 3} y={Y(t.v) + 3 + (t.dy ?? 0)} textAnchor="end" fontSize="9" fontWeight="bold" fill={t.color}>
            {t.label}
          </text>
        </g>
      ))}
      {props.lines.map((l, i) => (
        <polyline
          key={i}
          points={l.pts.map(([x, y]) => `${X(Math.min(x, props.xs)).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}
          fill="none"
          stroke={l.color}
          strokeWidth={l.w ?? 2}
          strokeDasharray={l.dash ? '4 3' : undefined}
        />
      ))}
      {props.marks?.map((m, i) => (
        <g key={i}>
          <circle cx={X(m.at[0])} cy={Y(m.at[1])} r="2.5" fill={m.color} />
          <text x={X(m.at[0]) + (m.dx ?? 4)} y={Y(m.at[1]) + (m.dy ?? -4)} fontSize="9" fill={m.color}>
            {m.text}
          </text>
        </g>
      ))}
      {props.dots?.map((d, i) => (
        <circle key={`d${i}`} cx={X(Math.min(d.at[0], props.xs))} cy={Y(d.at[1])} r={d.r} fill={d.hollow ? '#fff' : d.color} stroke={d.color} strokeWidth="1.2" />
      ))}
      {props.dot && <circle cx={X(Math.min(props.dot[0], props.xs))} cy={Y(props.dot[1])} r="4.5" fill={props.dotColor ?? '#0284c7'} stroke="#fff" strokeWidth="1.5" />}
      {props.xTicks?.map((t) => (
        <g key={`x${t.label}`}>
          <line x1={X(t.v)} y1={Y(0)} x2={X(t.v)} y2={Y(0) + 2.5} stroke="#94a3b8" />
          <text x={X(t.v)} y={Y(0) + 9} textAnchor="middle" fontSize="7.5" fill="#55637b">
            {t.label}
          </text>
        </g>
      ))}
      {props.dot && props.dotLabel && (
        <text
          x={X(Math.min(props.dot[0], props.xs)) + (props.dot[0] > props.xs * 0.6 ? -6 : 6)}
          y={Y(props.dot[1]) + 11}
          textAnchor={props.dot[0] > props.xs * 0.6 ? 'end' : 'start'}
          fontSize="9"
          fontWeight="bold"
          fill={props.dotColor ?? '#0284c7'}
          stroke="#fff"
          strokeWidth="2.5"
          paintOrder="stroke"
        >
          {props.dotLabel}
        </text>
      )}
    </svg>
  );
}

const CURVE = beamCurve();

function Overlay({ scene, info }: { scene: number; info: Stage3Show['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    if (ph < 1) return null;
    const lin = Math.round(info.lin * 100);
    const pl = Math.round(Math.min(info.p, 1) * 100);
    const broke = info.hinge > 0.01;
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">
            荷重 <span className="num">{lin}%</span>
            <span className="font-normal text-ink-dim">(縁が降伏する荷重を 100%)</span>
          </p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody>
              <tr>
                <td className="whitespace-nowrap pr-1 align-top font-bold">線形</td>
                <td>
                  いちばん外の応力 <b className={`num ${lin > 100 ? 'text-yield' : ''}`}>{lin}%</b>
                  {lin > 100 && <span className="hidden text-[10.5px] sm:block font-bold text-yield">鋼では起きない値。それでも「持つ」と答える</span>}
                </td>
              </tr>
              <tr className="border-t border-studio-700">
                <td className="whitespace-nowrap pr-1 align-top font-bold">弾塑性</td>
                <td>
                  {broke ? (
                    <span className="font-bold text-yield">耐力(約 {Math.round(SHAPE * 100)}%)を超えた → 支えきれず、真ん中が折れ曲がる(崩壊)</span>
                  ) : (
                    <>
                      いちばん外の応力 <b className="num">{pl}%</b>
                      {info.lin > 1 && <span className="block text-[10.5px]">100% で頭打ち。降伏(赤)が内側へ広がる</span>}
                    </>
                  )}
                </td>
              </tr>
            </tbody>
          </table>
          {broke && <p className="mt-0.5 hidden text-[10px] leading-tight text-ink-dim sm:block">耐力を超える荷重では、計算は答えを出せない(絵は模式図)</p>}
        </div>
      </div>
    );
  }
  if (scene === 1) {
    const e = info.e;
    const s = info.s;
    const up: [number, number][] = [
      [0, 0],
      [1, 1],
      [3, 1],
    ];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">力と伸び</p>
          <MiniPlot
            xs={3.4}
            ys={1.3}
            xl="伸び"
            yl="力"
            lines={[
              { pts: up, color: '#1f2a44' },
              ...(info.back > 0
                ? [
                    {
                      pts: [
                        [3, 1],
                        [2, 0],
                      ] as [number, number][],
                      color: '#a855f7',
                      dash: true,
                    },
                  ]
                : []),
            ]}
            marks={[{ at: [1, 1], text: '降伏', color: '#e11d48', dx: -14, dy: -6 }, ...(ph >= 2 ? [{ at: [2, 0] as [number, number], text: '残る伸び', color: '#a855f7', dx: -18, dy: -6 }] : [])]}
            dot={[e, s]}
            dotColor={s >= 0.999 ? '#e11d48' : '#0284c7'}
          />
        </div>
      </div>
    );
  }
  if (scene === 2) {
    const pts: [number, number][] = [
      [0, 0],
      [0.5, 2],
      [1, 3],
      [2.6, 3],
    ];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">引く力と、板の動き</p>
          <MiniPlot
            xs={2.6}
            ys={4.2}
            xl="動き"
            yl="引く力"
            lines={[
              { pts: [[0, 0], [1.05, 4.2]], color: '#94a3b8', dash: true, w: 1.5 },
              { pts: pts.map(([x, y]) => [Math.min(x, Math.max(1, info.u)), y] as [number, number]), color: '#1f2a44' },
            ]}
            marks={[
              { at: [0.5, PAR_FIRST], text: '1本目が限界', color: '#e11d48', dx: 5, dy: 10 },
              { at: [1, PAR_ULT], text: '耐力', color: '#e11d48', dx: -6, dy: -6 },
            ]}
            dot={[Math.min(2.6, info.u), info.P]}
          />
          <p className="text-[10px] leading-tight text-ink-dim">点線: 線形の答え(どこまでも比例)</p>
          {ph >= 4 && <p className="text-[10.5px] font-bold leading-tight text-yield">力は 3 のまま、動きだけが増え続ける</p>}
        </div>
      </div>
    );
  }
  if (scene === 3 || scene === 4) {
    const lin: [number, number][] = [
      [0, 0],
      [1.6, 1.6],
    ];
    const n = Math.max(1, Math.floor(info.ntFrac * (NT.path.length - 1)) + 1);
    // 計算した回数(曲線に戻った点の数)と、釣り合った段の数
    const solves = Math.floor((n - 1) / 2);
    let stepsDone = 0;
    let acc = 0;
    for (const it of NT.iters) {
      if (acc + it > solves) break;
      acc += it;
      stepsDone++;
    }
    const dPl = beamDefl(1.116, true);
    const after = scene === 3 && ph >= 3;
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">{scene === 3 ? '荷重と、真ん中のたわみ' : '荷重を刻んで解く(ニュートン法)'}</p>
          <MiniPlot
            xs={scene === 3 ? 3.2 : 2.4}
            ys={scene === 3 ? 1.5 : 1.3}
            xl="たわみ"
            yl={scene === 3 ? '真ん中の曲げ' : '荷重'}
            yTicks={
              scene === 3
                ? [
                    { v: 1, label: 'My', color: '#e11d48', dy: 5 },
                    { v: SHAPE, label: 'Mp', color: '#7f1d1d', dy: -4 },
                  ]
                : undefined
            }
            lines={[
              { pts: lin, color: '#94a3b8', dash: true, w: 1.5 },
              { pts: CURVE, color: scene === 3 ? '#1f2a44' : '#cbd5e1', w: scene === 3 ? 2 : 3 },
              ...(scene === 4 ? [{ pts: NT.path.slice(0, n), color: '#6d28d9', w: 1.2 }] : []),
              ...(after ? [{ pts: [[dPl, 1.116], [Math.max(dPl, info.d), 1.116]] as [number, number][], color: '#e11d48', w: 2.5 }] : []),
            ]}
            dots={
              scene === 4
                ? [
                    ...NT_SOLVE.slice(0, solves).map((at) => ({ at, r: 1.8, color: '#6d28d9' })),
                    ...NT_DONE.slice(0, stepsDone).map((at) => ({ at, r: 3, color: '#0284c7', hollow: true })),
                  ]
                : undefined
            }
            marks={
              scene === 3
                ? [
                    { at: [1, 1], text: '縁が降伏し始める', color: '#e11d48', dx: 5, dy: 10 },
                    { at: [beamDefl(SHAPE * 0.999, true), SHAPE], text: '全部が降伏 = 耐力', color: '#7f1d1d', dx: -70, dy: -6 },
                    ...(after ? [{ at: [3.05, 1.116] as [number, number], text: 'たわみだけ増える', color: '#e11d48', dx: -62, dy: -6 }] : []),
                  ]
                : []
            }
            dot={scene === 3 ? [info.d, info.p] : (NT.path[n - 1] as [number, number])}
            dotColor={scene === 3 && info.p >= 1 ? '#e11d48' : '#0284c7'}
          />
          {after && <p className="hidden text-[10.5px] font-bold leading-tight text-yield sm:block">耐力の後は、荷重は増えずにたわみだけが増える</p>}
          {scene === 3 && !after && (
            <p className="text-[10px] leading-tight text-ink-dim">
              My = 縁が初めて降伏する曲げ、Mp = 断面の全部が降伏する曲げ(Mp ≒ {SHAPE.toFixed(2)} My)。点線: 線形の答え
            </p>
          )}
          {scene === 4 && (
            <>
              <p className="text-[12px] font-bold leading-snug">
                荷重の段 <span className="num text-comp">{stepsDone}</span> / {NT.iters.length} ・ 計算した回数 <span className="num text-gold">{solves}</span> 回
              </p>
              <p className="text-[10px] leading-tight text-ink-dim">紫の点 = 1回の計算、白い丸 = その段の答え</p>
            </>
          )}
        </div>
      </div>
    );
  }
  if (scene === 5) {
    return (
      <div className={box}>
        <div className={`${card} ${ph >= 1 ? 'border-rose-300' : 'border-studio-600'}`}>
          <p className="text-[11px] font-bold text-ink">弾塑性の解析で</p>
          <p className="text-[12px] leading-snug">○ 降伏と、力の回り方</p>
          <p className="text-[12px] font-bold leading-snug text-yield">× 形が変わることで増える力(座屈)</p>
          {ph >= 2 && <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">座屈まで見るには、形の非線形(8章の前半)も入れる。両方入れた解析は8章の後半</p>}
        </div>
      </div>
    );
  }
  return null;
}
const NT = newton(CURVE, NT_STEPS);
/** 1回の計算(繰り返し)ごとの点(path の奇数番目以外の、曲線に戻った点)と、各段が釣り合った点 */
const NT_SOLVE = NT.path.filter((_, i) => i > 0 && i % 2 === 0);
const NT_DONE: [number, number][] = (() => {
  const out: [number, number][] = [];
  let k = 0;
  for (const n of NT.iters) {
    k += n;
    out.push(NT_SOLVE[k - 1]);
  }
  return out;
})();

const SIDE: Record<number, ReactNode> = {
  0: (
    <Steps
      title="線形と実際"
      steps={[
        ['線形', String.raw`\sigma=\dfrac{M}{Z}\ \ (\text{どこまでも比例})`],
        ['実際の鋼', String.raw`|\sigma|\le\sigma_y`],
      ]}
      note="Z は断面係数 = 断面2次モーメント ÷ 中心から縁までの距離。曲げモーメントを縁の応力に換算する、断面の形で決まる数です(この梁で約 3,950 cm³)。σy を超える答えは、線形の解析の中でしか起きない値です。"
    />
  ),
  2: (
    <Steps
      title="並んだバネ(限界の力 Fy)"
      steps={[
        ['1本目が限界', String.raw`P=2F_y`],
        ['全部が限界(耐力)', String.raw`P=3F_y`],
      ]}
      note="線形の解析なら、真ん中が限界に達した P = 2Fy で「もう持たない」と読める。実際は 1.5 倍まで持つ。"
    />
  ),
  3: (
    <Steps
      title="この梁(H形・強軸)"
      steps={[
        ['初めの降伏', String.raw`M_y=\sigma_y Z`],
        ['耐力', String.raw`M_p=\sigma_y Z_p\approx 1.12\,M_y`],
      ]}
      note="1か所で支える梁は、真ん中の断面が全部降伏すると終わり。骨組みのように支えが多い構造では、力がさらに別の所へ回り、余裕がもっと大きくなることがあります。この映像の梁は残留応力を入れていないので、上(圧縮)と下(引張)の縁が同時に降伏します。実際の溶接 H形鋼はフランジの先に圧縮の残留応力があり、圧縮側のフランジの先から先に降伏します(残留応力は8章)。"
    />
  ),
  4: (
    <Steps
      title="弾塑性の解き方"
      steps={[
        ['刻む', String.raw`P_1\to P_2\to P_3\to\cdots`],
        ['各段', String.raw`\text{今の硬さで解く}\to\text{ずれを直す}`, 'd3'],
      ]}
      note="ずれが十分小さくなったら次の段へ。答えが出ない(収束しない)ときは、刻みを細かくする。"
    />
  ),
};

function More() {
  return (
    <button onClick={() => openDerivation('mx-pl')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 弾塑性の中身をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">降伏の判定・硬化・収束・報告書で見る所</span>
    </button>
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

/** 旧映像3 の実験室(章の映像で使う) */
/** 実験室の初期値(3D の舞台の初期値と同じ)。p は真ん中の曲げ ÷ My */
const LAB3_0: Lab3 = { p: 0.8, plastic: true };
/** 弾塑性で解ける上限(全塑性モーメントの手前) */
const P_PL = 1.116;
function Lab3View({ show }: { show: RefObject<ShowBase | null> }) {
  // 荷重(p)は、線形 ⇔ 弾塑性を切り替えてもそのまま持つ。耐力を超えた分は、弾塑性の舞台へは耐力の手前で渡す
  const [lab, setLab] = useState<Lab3>(() => ({ ...((show.current as Stage3Show | null)?.lab ?? LAB3_0) }));
  const change = (p: Partial<Lab3>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage3Show).lab = { ...next, p: next.plastic ? Math.min(next.p, P_PL) : next.p };
  };
  const over = lab.plastic && lab.p > P_PL;
  const pp = lab.plastic ? Math.min(lab.p, P_PL) : lab.p;
  const res = useMemo(() => {
    const k = lab.plastic ? curvatureOf(pp) : pp;
    const fs = fibers(24, 8, 120);
    let a = 0;
    let y = 0;
    for (const f of fs) {
      a += f.a;
      if (Math.abs(fiberStress(k, f.y)) >= 0.999) y += f.a;
    }
    return { outer: lab.plastic ? Math.min(pp, 1) : pp, yieldShare: lab.plastic ? y / a : 0, d: beamDefl(pp, lab.plastic) };
  }, [lab.plastic, pp]);
  const P = lab.p * P_MY_KN;
  return (
    <Card title="同じ梁を、線形と弾塑性で解く" onReset={() => change(LAB3_0)}>
      <div className="grid grid-cols-2 gap-1.5">
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            onClick={() => change({ plastic: v })}
            aria-pressed={lab.plastic === v}
            className={`rounded-lg border px-2 py-1.5 text-sm font-bold ${lab.plastic === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
          >
            {v ? '弾塑性の解析' : '線形の解析'}
          </button>
        ))}
      </div>
      <div className="mt-2">
        <LabSlider
          label="真ん中の荷重 P"
          hint="解き方を変えても、この荷重のまま"
          value={Math.round(P / 5) * 5}
          min={60}
          max={Math.floor((1.5 * P_MY_KN) / 5) * 5}
          step={5}
          show={`${Math.round(P)} kN`}
          color="#1f2a44"
          onChange={(v) => change({ p: v / P_MY_KN })}
        />
      </div>
      {over ? (
        <p className="mt-2 rounded-lg bg-yield/10 px-2 py-1.5 text-[13px] font-bold text-yield">
          耐力(約 {Math.round(P_PL * P_MY_KN)} kN)を超えています。弾塑性の解析は、この荷重では釣り合う答えがありません(図は耐力の手前で止めています)。線形の解析は、この荷重でも答えを出します。
        </p>
      ) : (
        <Readout
          cols={4}
          items={[
            { label: '真ん中の曲げ ÷ My', value: `${Math.round(lab.p * 100)}%`, sub: `${Math.round(lab.p * MY_KNM)} kN·m` },
            { label: 'いちばん外の応力 ÷ 降伏', value: `${Math.round(res.outer * 100)}%`, sub: `${Math.round(res.outer * FY)} N/mm²`, big: true, color: res.outer > 1 ? '#e11d48' : undefined },
            { label: '断面のうち降伏した割合', value: lab.plastic ? `${Math.round(res.yieldShare * 100)}%` : '—', sub: lab.plastic ? undefined : '線形は降伏を知らない' },
            { label: 'たわみ(線形に対して)', value: `${(res.d / pp).toFixed(2)} 倍` },
          ]}
        />
      )}
      {!over && (
        <p className={`mt-1.5 text-[13px] font-bold ${lab.p > 1 ? 'text-yield' : ''}`}>
          {lab.p <= 1
            ? 'まだ降伏していません。線形と弾塑性は同じ答えです。'
            : lab.plastic
              ? lab.p > 1.1
                ? '断面のほとんどが降伏し、たわみが急に増えています。耐力(約 1.12 倍)の直前です。'
                : '外側から降伏が広がっています。それでも、まだ荷重を増やせます。'
              : '線形の答えは降伏の応力を超えています。実際の鋼では起きない値です。'}
        </p>
      )}
      <LabMore>
        <p>
          kN と N/mm² は、H-600×300×12×20・長さ 6 m の梁で、鋼の降伏点を {FY} N/mm²(SS400 相当)としたときの値(My = {Math.round(MY_KNM)} kN·m、初めて降伏する荷重 {Math.round(P_MY_KN)} kN)。計算は My に対する比で、降伏点の値によりません。
        </p>
      </LabMore>
    </Card>
  );
}

type Info3 = Stage3Show['info'];
/** 旧映像3 のアダプター。at は旧映像3 の場面の順(0〜6。6 が実験室) */
export const SEG3: Segment<Info3> = {
  make: (c) => new Stage3Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Stage3Show).info }),
  same: (o, i) =>
    o.phase === i.phase &&
    Math.abs(o.p - i.p) < 0.004 &&
    Math.abs(o.d - i.d) < 0.01 &&
    Math.abs(o.P - i.P) < 0.01 &&
    Math.abs(o.e - i.e) < 0.01 &&
    Math.abs(o.back - i.back) < 0.01 &&
    Math.abs(o.ntFrac - i.ntFrac) < 0.01 &&
    Math.abs(o.lin - i.lin) < 0.01 &&
    Math.abs(o.hinge - i.hinge) < 0.01 &&
    o.plastic === i.plastic,
  info0: { phase: -1, p: 0, d: 0, plastic: false, P: 0, u: 0, e: 0, s: 0, back: 0, ntFrac: 0, colLoad: 0, lin: 0, hinge: 0 },
  overlay: (at, info) => <Overlay scene={at} info={info} />,
  side: (at) => (
    <>
      {SIDE[at]}
      {at <= 5 && <More />}
      {at <= 5 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
          <Chip color="#1f2a44" text="外力(押す・引く力)" />
          <Chip color="#0284c7" text="圧縮" />
          <Chip color="#ea580c" text="引張" />
          <Chip color="#e11d48" text="降伏・限界" />
        </div>
      )}
    </>
  ),
  Lab: ({ show }) => <Lab3View show={show} />,
};
/** 旧映像3 の場面の文 */
export const SCENES3: SceneText[] = SCENES;
