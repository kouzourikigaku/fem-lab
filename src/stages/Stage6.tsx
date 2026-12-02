import { useMemo, useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import { DT, sdofMax, spectrum, srssTop, tower, towerHistory, epHistory } from '../physics/dyn.ts';
import { Stage6Show } from '../three/stage6.ts';
import type { Lab6 } from '../three/stage6.ts';
import { Card, LabMore, LabSlider, Readout, Steps, openDerivation } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

const SCENES: SceneText[] = [
  {
    kicker: '静的と動的',
    head: '揺れでは、「質量が力を生む」',
    body: 'ゆっくり押すなら、力をかけた分だけ動いて止まります。地面が揺れると、質量が揺れについていけず、それが力になります(慣性力 = 質量 × 加速度)。揺れの解析は、質量と時間を入れて解きます。',
  },
  {
    kicker: '固有周期',
    head: '揺れやすい形と「周期」は、構造ごとに決まっている',
    body: 'どの構造物にも、揺れやすい形と、1往復の時間(固有周期)があります。固有値解析で、これを求めます。地震の解析の出発点です。',
  },
  {
    kicker: '応答スペクトル',
    head: '周期ごとの「最大の揺れ」を、早見表で読む',
    body: '応答スペクトルは、周期ごとの最大の揺れの早見表です。揺れの形ごとに最大を読み、組み合わせます。軽い計算ですが、いつの値かは分かりません。',
  },
  {
    kicker: '時刻歴',
    head: '揺れの記録を、「時間ごとに」追う',
    body: '時刻歴応答解析は、地震の記録に合わせて、少しずつ時間を進めて解きます。いつ、どこが、どう揺れたかまで分かります。そのかわり計算は重くなります。',
  },
  {
    kicker: '降伏まで',
    head: '降伏まで追うなら、「非線形の時刻歴」',
    body: '大地震で部材が降伏するなら、降伏を入れた時刻歴が要ります。揺れのエネルギーを吸う様子や、揺れた後に残る傾きが分かります。',
  },
  {
    kicker: '水と揺れる',
    head: '水の中では、「質量が増えた」ように揺れる',
    body: '水に接する構造(水槽の壁、水の中の橋脚など)は、揺れると水も一緒に動き、重くなったように揺れます。周期が長くなり、水が押す力も加わります。',
  },
  {
    kicker: '実験室',
    head: '周期と減衰を変えて、最大の揺れを読む',
    body: '固有周期と減衰を変えて、最大の揺れがどう変わるか見てください。',
  },
];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

/** 正と負のある小さなグラフ */
function Plot2(props: { x0: number; x1: number; y0: number; y1: number; xl: string; yl: string; lines: { pts: [number, number][]; color: string; dash?: boolean; w?: number }[]; dot?: [number, number]; marks?: { at: [number, number]; text: string; color: string }[]; xTicks?: number[]; dotLabel?: string; w?: number; h?: number }) {
  const W = props.w ?? 220;
  const H = props.h ?? 120;
  // 目盛りの数字があるときは、軸の名前をその下に置く(重ならないように)
  const B = props.xTicks ? 22 : 16;
  const X = (v: number) => 24 + ((v - props.x0) / (props.x1 - props.x0)) * (W - 32);
  const Y = (v: number) => H - B - ((v - props.y0) / (props.y1 - props.y0)) * (H - B - 12);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full">
      <line x1={X(props.x0)} y1={Y(0)} x2={X(props.x1)} y2={Y(0)} stroke="#94a3b8" />
      <line x1={X(props.x0)} y1={Y(props.y0)} x2={X(props.x0)} y2={Y(props.y1)} stroke="#94a3b8" />
      <text x={X(props.x1)} y={Y(0) + (props.xTicks ? 19 : 11)} textAnchor="end" fontSize="9" fill="#55637b">
        {props.xl}
      </text>
      <text x={X(props.x0) + 4} y={Y(props.y1) + 6} fontSize="9" fill="#55637b">
        {props.yl}
      </text>
      {props.lines.map((l, i) => (
        <polyline key={i} points={l.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')} fill="none" stroke={l.color} strokeWidth={l.w ?? 1.6} strokeDasharray={l.dash ? '4 3' : undefined} />
      ))}
      {props.marks?.map((m, i) => (
        <g key={i}>
          <circle cx={X(m.at[0])} cy={Y(m.at[1])} r="3" fill={m.color} />
          <text x={X(m.at[0]) + 4} y={Y(m.at[1]) - 4} fontSize="9" fill={m.color}>
            {m.text}
          </text>
        </g>
      ))}
      {props.xTicks?.map((v) => (
        <text key={v} x={X(v)} y={Y(0) + 9} textAnchor="middle" fontSize="7.5" fill="#55637b">
          {v}
        </text>
      ))}
      {props.dot && <line x1={X(props.dot[0])} y1={Y(0)} x2={X(props.dot[0])} y2={Y(props.dot[1])} stroke="#0284c7" strokeWidth="0.8" strokeDasharray="2 2" />}
      {props.dot && <circle cx={X(props.dot[0])} cy={Y(props.dot[1])} r="4" fill="#0284c7" stroke="#fff" strokeWidth="1.5" />}
      {props.dot && props.dotLabel && (
        <text
          x={X(props.dot[0]) + (props.dot[0] > (props.x0 + props.x1) / 2 ? -7 : 7)}
          y={Y(props.dot[1]) - 6}
          textAnchor={props.dot[0] > (props.x0 + props.x1) / 2 ? 'end' : 'start'}
          fontSize="9"
          fontWeight="bold"
          fill="#0284c7"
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

const TW = tower(0.5);
const SR = srssTop(0.5);
const TS = Array.from({ length: 50 }, (_, i) => 0.06 + i * 0.04);
const SPEC = spectrum(TS);
const TH = towerHistory(0.5);
const TOP: [number, number][] = TH.u.filter((_, i) => i % 3 === 0).map((r, i) => [i * 3 * DT, r[2]]);
const EP = epHistory(0.5, 0.05, 0.6);
const EP_MAX = Math.max(...EP.us.map(Math.abs));

function Overlay({ scene, info }: { scene: number; info: Stage6Show['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 1) {
    return (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            固有周期(固有値解析)
          </p>
          {TW.T.map((T, i) => (
            <p key={i} className={`text-[12px] ${i === info.mode ? 'font-bold' : 'text-ink-dim'}`}>
              {i + 1}次: {T.toFixed(2)} 秒
            </p>
          ))}
        </div>
      </div>
    );
  }
  if (scene === 2) {
    const mx = Math.max(...SPEC.map((s) => s.sd));
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">この揺れの応答スペクトル(減衰 5%)</p>
          <Plot2
            x0={0}
            x1={2}
            y0={0}
            y1={mx * 1.15}
            xl="周期(秒)"
            yl="最大の揺れ"
            lines={[{ pts: SPEC.map((s) => [s.T, s.sd]), color: '#1f2a44' }]}
            marks={ph >= 1 ? TW.T.map((T, i) => ({ at: [T, sdofMax(T, 0.05)] as [number, number], text: `${i + 1}次`, color: '#6d28d9' })) : []}
          />
          {ph >= 1 && (
            <p className="text-[10.5px] leading-tight">
              上の階の最大: 1次 {SR.modal[0].toFixed(4)}・2次 {SR.modal[1].toFixed(4)}・3次 {SR.modal[2].toFixed(4)} → 組み合わせ {SR.srss.toFixed(4)}
            </p>
          )}
          {ph >= 2 && <p className="text-[10px] leading-tight text-yield">同じ時刻の値ではない。向きも分からない</p>}
        </div>
      </div>
    );
  }
  if (scene === 3) {
    const mx = Math.max(...TOP.map(([, v]) => Math.abs(v)));
    const k = Math.min(TH.u.length - 1, info.k);
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">上の階の揺れ(時刻歴)</p>
          <Plot2
            x0={0}
            x1={12}
            y0={-mx * 1.2}
            y1={mx * 1.2}
            xl="時間(秒)"
            yl="ずれ"
            lines={[
              { pts: TOP.filter(([t]) => t <= k * DT), color: '#1f2a44', w: 1.2 },
              { pts: [[0, SR.srss], [12, SR.srss]], color: '#6d28d9', dash: true, w: 1 },
              { pts: [[0, -SR.srss], [12, -SR.srss]], color: '#6d28d9', dash: true, w: 1 },
            ]}
            dot={[k * DT, TH.u[k][2]]}
          />
          <p className="text-[10px] leading-tight text-ink-dim">紫の点線: 応答スペクトルの見積もり。時刻歴の最大 {mx.toFixed(4)}、見積もり {SR.srss.toFixed(4)}</p>
        </div>
      </div>
    );
  }
  if (scene === 4) {
    const k = Math.min(EP.us.length - 1, info.k);
    const umax = Math.max(...EP.us.map(Math.abs)) * 1.15;
    const pts: [number, number][] = [];
    for (let i = 0; i <= k; i += 2) pts.push([EP.us[i], EP.fs[i]]);
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">バネの力とずれ</p>
          <Plot2 x0={-umax} x1={umax} y0={-EP.fy * 1.3} y1={EP.fy * 1.3} xl="ずれ" yl="力" lines={[{ pts, color: '#1f2a44', w: 1.1 }, { pts: [[-umax, EP.fy], [umax, EP.fy]], color: '#e11d48', dash: true, w: 1 }]} dot={[EP.us[k], EP.fs[k]]} />
          {ph >= 2 && <p className="text-[10.5px] font-bold leading-tight text-yield">静止した後に残ったずれ: {Math.abs(EP.residual).toFixed(4)}(最大のずれの約 {Math.round((Math.abs(EP.residual) / EP_MAX) * 100)}%)</p>}
        </div>
      </div>
    );
  }
  if (scene === 5) {
    const wet = tower(0.5, [0.5, 0.5, 0]);
    return (
      <div className={box}>
        <div className={`${card} border-sky-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#0284c7' }}>
            1次の固有周期
          </p>
          <p className="text-[12px]">水なし {TW.T[0].toFixed(2)} 秒 → 水あり {wet.T[0].toFixed(2)} 秒</p>
          <p className="text-[10px] leading-tight text-ink-dim">下の2階に、それぞれの質量の半分の水が付いた、とした例</p>
        </div>
      </div>
    );
  }
  return null;
}

function More() {
  return (
    <button onClick={() => openDerivation('mx-dyn')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 揺れの解析をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">減衰・組み合わせ方・記録の選び方・水が押す力</span>
    </button>
  );
}


/** 旧映像7 の実験室(章の映像で使う) */
/** 実験室の初期値(3D の舞台の初期値と同じ) */
const LAB7_0: Lab6 = { T: 0.5, h: 0.05 };
function Lab7View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab6>(() => ({ ...((show.current as Stage6Show | null)?.lab ?? LAB7_0) }));
  const change = (p: Partial<Lab6>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage6Show).lab = next;
  };
  const spec = useMemo(() => spectrum(TS, lab.h), [lab.h]);
  const sd = useMemo(() => sdofMax(lab.T, lab.h), [lab.T, lab.h]);
  const sd0 = useMemo(() => sdofMax(LAB7_0.T, LAB7_0.h), []);
  const mx = Math.max(...spec.map((s) => s.sd));
  const peakT = spec.reduce((a, b) => (b.sd > a.sd ? b : a)).T;
  return (
    <Card title="周期と減衰を変えて、同じ揺れで解く" onReset={() => change(LAB7_0)}>
      <div className="grid gap-x-4 @md:grid-cols-2">
        <LabSlider label="固有周期" value={lab.T} min={0.1} max={2} step={0.02} show={`${lab.T.toFixed(2)} 秒`} color="#6d28d9" onChange={(v) => change({ T: v })} />
        <LabSlider label="減衰" hint="鋼の構造物で 2〜5% ほど" value={lab.h} min={0.02} max={0.1} step={0.01} show={`${Math.round(lab.h * 100)}%`} color="#6d28d9" onChange={(v) => change({ h: v })} />
      </div>
      <p className="mt-1 text-[12px] font-bold">この揺れの記録に対する最大の揺れ(応答スペクトル)</p>
      <Plot2
        x0={0}
        x1={2}
        y0={0}
        y1={mx * 1.15}
        w={330}
        h={140}
        xl="周期(秒)"
        yl="最大の揺れ"
        xTicks={[0.5, 1, 1.5, 2]}
        lines={[{ pts: spec.map((s) => [s.T, s.sd]), color: '#1f2a44' }]}
        dot={[lab.T, sd]}
        dotLabel={`${lab.T.toFixed(2)} 秒 → ${(sd / sd0).toFixed(2)}`}
      />
      <Readout
        items={[
          { label: '最大の揺れ(初期値の条件 = 1)', value: `${(sd / sd0).toFixed(2)}`, sub: '周期 0.50 秒・減衰 5% を 1', big: true },
          { label: 'この記録でいちばん揺れる周期', value: `${peakT.toFixed(2)} 秒`, sub: `減衰 ${Math.round(lab.h * 100)}% のとき` },
        ]}
      />
      <LabMore>
        <p>曲線は、周期を少しずつ変えて同じ記録で時刻歴を解いた最大の値の並び。これが応答スペクトルの正体です。揺れの記録は説明用に作ったもので、大きさは比で示します(実際の地震や設計用の揺れではないので、cm などの値は出しません)。</p>
        <p>グラフと数値は質量1つ・バネ1本(早見表と同じ)。上の塔の動きは、1次の周期と減衰をこの値にした3階の塔を、同じ記録で解き直したもの(大きすぎる揺れは絵の中で縮めます)。</p>
      </LabMore>
    </Card>
  );
}

type Info7 = Stage6Show['info'];
/** 旧映像7 のアダプター。at は旧映像7 の場面の順(0〜5。6 が実験室) */
export const SEG7: Segment<Info7> = {
  make: (c) => new Stage6Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Stage6Show).info }),
  same: (o, i) => o.phase === i.phase && o.mode === i.mode && Math.abs(o.k - i.k) < 8,
  info0: { phase: -1, t: 0, k: 0, mode: 0 },
  overlay: (at, info) => <Overlay scene={at} info={info} />,
  side: (at) => (
    <>
      {at === 1 && <Steps title="固有値解析" steps={[['式', String.raw`(K-\omega^2M)\,\phi=0`, 'd5'], ['周期', String.raw`T=\dfrac{2\pi}{\omega}`]]} note="K は硬さ、M は質量、φ は振動の形。" />}
      {at <= 5 && <More />}
      {at === 3 && <Steps title="時刻歴応答" steps={[['式', String.raw`M\ddot u+C\dot u+Ku=-M\,\ddot u_g`, 'd6']]} note="u は地面に対するずれ、üg は地面の加速度、C は減衰。0.01 秒ずつ解く。" />}
    </>
  ),
  Lab: ({ show }) => <Lab7View show={show} />,
};
/** 旧映像7 の場面の文 */
export const SCENES7: SceneText[] = SCENES;
