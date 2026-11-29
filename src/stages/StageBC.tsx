import { useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import type { ReactNode } from 'react';
import { beamBC, thermalStress } from '../physics/support.ts';
import { StageBCShow, alphaOf } from '../three/stageBC.ts';
import type { EndKind, LabBC } from '../three/stageBC.ts';
import { Card, LabSlider, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

/**
 * 4章「境界条件」。支え方と荷重のかけ方。3D は three/stageBC.ts、計算は physics/support.ts。
 */

const SCENES: SceneText[] = [
  {
    kicker: '支えとは',
    head: '支え = 節点の「どの動きを止めるか」',
    body: '支えは「どの動きを止めるか」の約束です。固定は全部止め、ピンは回転だけ自由、ローラーは1つの向きだけを止めます。支え方で、たわみは 4 倍も変わります。',
  },
  {
    kicker: '止め方の過不足',
    head: '止め足りないと解けない。止めすぎると「力がこもる」',
    body: '止める所が足りないと、梁が丸ごと動いてしまい、解けません。止めすぎると、温度で伸びたい梁が逃げられず、大きな力がこもります。',
  },
  {
    kicker: '実物の支え',
    head: '実物の支えは、「ピンと固定の間」',
    body: '実物の支えは、ピンと固定の中間のことが多いです。「回転ばね」で表すと、答えはその間を動きます。ばねなら、硬さの根拠を確かめます。',
  },
  {
    kicker: '対称条件',
    head: '左右対称なら、「半分だけ」解ける',
    body: '形も支えも荷重も左右対称なら、半分だけ解けます。ただし、座屈や揺れの形は対称とは限りません。',
  },
  {
    kicker: '荷重のかけ方',
    head: '荷重も「境界条件」。どこに、どう広げてかけるか',
    body: '荷重を1点にかけると、そこに応力が集まりすぎます。実物の荷重は面に広がっていることが多く、水圧は深いほど大きくなります。',
  },
  {
    kicker: '確かめ方',
    head: '「反力」・反力の向き・変形図で確かめる',
    body: '反力の合計は荷重と同じか。引っぱる向きの反力はないか。変形図は思ったとおりか。この3つで、支えの入れ方を確かめます。',
  },
  {
    kicker: '実験室',
    head: '両端の支え方を選んで、答えを比べる',
    body: '左右の端の支え方を選ぶと、たわみや曲げがどう変わるか見られます。温度で伸ばす場合も試してください。',
  },
];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

/** 支えの種類と、止める動き */
const KIND: [string, string, string, string][] = [
  ['固定', '止', '止', '止'],
  ['ピン', '止', '止', '自由'],
  ['ローラー', '止', '自由', '自由'],
];

function KindTable({ hi }: { hi?: number }) {
  return (
    <table className="mt-0.5 w-full text-[11px] leading-snug">
      <thead>
        <tr className="text-[10px] text-ink-dim">
          <th className="text-left font-normal" />
          <th className="font-normal">縦</th>
          <th className="font-normal">横</th>
          <th className="font-normal">回転</th>
        </tr>
      </thead>
      <tbody>
        {KIND.map(([n, ...c], i) => (
          <tr key={n} className={`border-t border-studio-700 ${hi === i ? 'bg-comp/10 font-bold' : ''}`}>
            <td className="whitespace-nowrap pr-1 font-bold">{n}</td>
            {c.map((v, k) => (
              <td key={k} className={`whitespace-nowrap text-center ${v === '自由' ? 'text-ink-dim' : ''}`}>
                {v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Overlay({ scene, info }: { scene: number; info: StageBCShow['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">支えの種類と、止める動き</p>
          <KindTable hi={ph === 1 ? 0 : undefined} />
          <p className="mt-0.5 text-[11px] leading-snug">
            真ん中のたわみ(両端ピンを 1): <b className="num text-gold">{info.mid.toFixed(2)}</b>
          </p>
        </div>
      </div>
    );
  }
  if (scene === 1) {
    const T: [string, string, string][] = [
      ['止め足りない', '横に止める所がない → 棒ごと動ける → 解けない(特異)', '#e11d48'],
      ['止めすぎ', `両端の横を止めて温度 +30℃ → 支えが押し返し、圧縮の応力 約 ${Math.round(thermalStress(30))} N/mm²`, '#e11d48'],
      ['逃がす', '本当に動ける所はローラーに。伸びて逃げ、力はこもらない', '#6d28d9'],
    ];
    const [h, b, c] = T[Math.min(2, ph)];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold" style={{ color: c }}>
            {h}
          </p>
          <p className="text-[12px] leading-snug">{b}</p>
        </div>
      </div>
    );
  }
  if (scene === 2) {
    const a = info.a;
    const label = a <= 0 ? '0(ピン)' : Number.isFinite(a) ? a.toFixed(a < 1 ? 2 : 1) : '∞(固定)';
    return (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            回転ばねの硬さ(kL/EI)
          </p>
          <p className="num text-[14px] font-bold">{label}</p>
          <p className="text-[11px]">真ん中のたわみ(両端ピンを 1)</p>
          <div className="h-3 w-full overflow-hidden rounded bg-studio-700">
            <div className="h-full bg-gold" style={{ width: `${Math.round(info.mid * 100)}%` }} />
          </div>
          <p className="num text-right text-[11px] font-bold">{info.mid.toFixed(2)}</p>
        </div>
      </div>
    );
  }
  if (scene === 3) {
    return (
      <div className={box}>
        <div className={`${card} ${ph >= 2 ? 'border-rose-300' : 'border-violet-300'}`}>
          <p className="text-[11px] font-bold" style={{ color: ph >= 2 ? '#e11d48' : '#6d28d9' }}>
            {ph >= 2 ? '注意' : '対称の条件(切り口)'}
          </p>
          <p className="text-[12px] leading-snug">{ph >= 2 ? '座屈や揺れの形は非対称のことがある。対称で切ると、その形が出ない' : '切り口を横切る動きと回転を止める。切り口に沿う動きは自由'}</p>
        </div>
      </div>
    );
  }
  if (scene === 4) {
    const T = ['1点にかける: そこに応力が集まる(細かく切るほど大きくなる)', '面に分布させてかける(合計は同じ P。真ん中のたわみは集中荷重の 5/8)', '片側ほど大きい(水圧のように深さに比例): たわみの山は、わずかに重い側へ寄る'];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">荷重のかけ方</p>
          <p className="text-[12px] leading-snug">{T[Math.min(2, ph)]}</p>
        </div>
      </div>
    );
  }
  if (scene === 5) {
    const Q = ['反力の合計 = 荷重の合計', '反力の向き(引っぱる反力 → 離れる所かも = 接触)', '変形図(止めた所・回る所・動く所)'];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">確かめる3つ</p>
          <ol className="mt-0.5 list-decimal pl-4 text-[11.5px] leading-snug">
            {Q.map((q, i) => (
              <li key={q} className={i === ph ? 'font-bold text-comp' : i > ph ? 'text-ink-dim' : ''}>
                {q}
              </li>
            ))}
          </ol>
          {ph === 0 && (
            <p className="num mt-0.5 text-[11px]">
              {info.rL.toFixed(2)} P + {info.rR.toFixed(2)} P = {(info.rL + info.rR).toFixed(2)} P
            </p>
          )}
        </div>
      </div>
    );
  }
  return null;
}

/** 報告書で確かめる表 */
function CheckTable() {
  const rows: [string, string][] = [
    ['支えの種類', 'どこを固定・ピン・ローラー・ばねにしたか。実物の支え(支承・アンカー・基礎)と合っているか'],
    ['ばねの硬さ', 'ばねで表したなら、硬さの根拠(計算・試験・基準)'],
    ['動ける所', '温度や荷重で動ける所を止めていないか(力がこもる)'],
    ['当たる・離れる', '浮き上がる基礎や支承のように片側だけ効く所を「くっついたまま」にしていないか(接触)'],
    ['対称', '半分で解いたなら、座屈・揺れの形を見逃していないか'],
    ['荷重', 'どこに、どう広げてかけたか。水圧の分布、点の荷重の所の値を読んでいないか'],
    ['確かめ', '反力の合計、反力の向き、変形図'],
  ];
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="text-xs font-bold text-ink-dim">報告書・協議で確かめる境界条件</p>
      <table className="mt-1 w-full text-[12px] leading-snug">
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a} className="border-t border-studio-700 first:border-t-0">
              <td className="whitespace-nowrap py-0.5 pr-2 align-top font-bold">{a}</td>
              <td className="py-0.5">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SIDE: Record<number, ReactNode> = {
  5: <CheckTable />,
};

const KINDS: [EndKind, string][] = [
  ['fix', '固定'],
  ['pin', 'ピン'],
  ['roller', 'ローラー'],
  ['spring', '回転ばね'],
];

function Seg({ label, value, onChange }: { label: string; value: EndKind; onChange: (v: EndKind) => void }) {
  return (
    <div className="mt-2 first:mt-0">
      <p className="text-sm font-bold">{label}</p>
      <div className="mt-1 grid grid-cols-4 gap-1">
        {KINDS.map(([v, l]) => (
          <button
            key={v}
            onClick={() => onChange(v)}
            aria-pressed={value === v}
            className={`rounded-lg border px-1 py-1.5 text-[13px] font-bold ${value === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function StageBC() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<LabBC>({ left: 'pin', right: 'roller', a: 2, temp: false });
  const [info, setInfo] = useState<StageBCShow['info']>({ phase: -1, mid: 1, mL: 0, mR: 0, a: 0, rL: 0.5, rR: 0.5 });
  const { canvasRef, capRef, show } = useShow(
    (c) => new StageBCShow(c),
    (sh) => {
      const i = sh.info;
      setInfo((o) => (o.phase === i.phase && Math.abs(o.mid - i.mid) < 0.005 && o.a === i.a ? o : { ...i }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const change = (p: Partial<LabBC>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  const unstable = lab.left === 'roller' && lab.right === 'roller';
  const r = beamBC(alphaOf(lab.left, lab.a), alphaOf(lab.right, lab.a));
  const locked = lab.left !== 'roller' && lab.right !== 'roller';
  return (
    <StoryShell
      film={8}
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond={
        scene === 4 && info.phase === 1
          ? '弾性の梁、両端ピン(単純支持)、全体に一様な分布荷重(合計 P)'
          : scene === 4 && info.phase === 2
            ? '弾性の梁、両端ピン(単純支持)、右ほど大きい分布荷重(合計 P)'
            : scene === 1 && info.phase >= 1
              ? '弾性の梁(鋼)、荷重なしで温度 +30℃'
              : '弾性の梁、真ん中に集中荷重'
      }
      overlay={<Overlay scene={scene} info={info} />}
      hint="たわみ・伸びは見やすく誇張しています(比は計算値)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {SIDE[scene]}
          {scene <= 5 && (
            <button onClick={() => openDerivation('map')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
              ▶ 補足: 知識体系の地図
              <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">6項目の外で決めること(支え方・接触)</span>
            </button>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="支え方">
            <Seg label="左の端" value={lab.left} onChange={(v) => change({ left: v })} />
            <Seg label="右の端" value={lab.right} onChange={(v) => change({ right: v })} />
            {(lab.left === 'spring' || lab.right === 'spring') && (
              <div className="mt-3">
                <LabSlider label="回転ばねの硬さ kL/EI" hint="0 でピン、大きいほど固定に近い" value={lab.a} min={0.1} max={50} step={0.1} show={lab.a.toFixed(1)} color="#6d28d9" onChange={(v) => change({ a: v })} />
              </div>
            )}
            <div className="mt-3 grid grid-cols-2 gap-1.5">
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => change({ temp: v })}
                  aria-pressed={lab.temp === v}
                  className={`rounded-lg border px-2 py-1.5 text-[13px] font-bold ${lab.temp === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                >
                  {v ? '温度 +30℃' : '温度はそのまま'}
                </button>
              ))}
            </div>
          </Card>
          <Card title="答え(真ん中を押す)">
            {unstable ? (
              <p className="text-base font-bold text-yield">横に止める所がないので、梁が棒ごと動けます。ソフトは「解けない(特異)」と言います。</p>
            ) : (
              <dl className="space-y-2 text-sm">
                <Row k="真ん中のたわみ(両端ピンを 1)" v={r.mid.toFixed(2)} big />
                <Row k="真ん中の曲げ(PL を 1)" v={r.mMid.toFixed(3)} />
                <Row k="左の端の曲げ" v={r.mL.toFixed(3)} />
                <Row k="右の端の曲げ" v={r.mR.toFixed(3)} />
                <Row k="反力(左 / 右、P を 1)" v={`${r.rL.toFixed(2)} / ${r.rR.toFixed(2)}`} />
              </dl>
            )}
            {lab.temp && !unstable && (
              <p className={`mt-2 text-sm font-bold ${locked ? 'text-yield' : ''}`}>
                {locked ? `両端の横を止めているので、温度で伸びられず、約 ${Math.round(thermalStress(30))} N/mm² の力がこもります。` : 'ローラーの側へ伸びて逃げるので、力はこもりません。'}
              </p>
            )}
          </Card>
        </div>
      }
      note="梁は一様な断面の弾性の梁(長さ L・曲げの硬さ EI)。両端で縦に支え、真ん中に集中荷重 P。端の回転ばねの硬さは kL/EI で表し、0 がピン、∞ が固定。端の曲げはたわみ角のつり合いで解いた厳密な値。温度でこもる圧縮の応力は、両端の横を完全に止めた鋼(E = 205,000 N/mm²、線膨張係数 12×10⁻⁶/℃)の値 = E × 線膨張係数 × 温度差。曲げと温度の力は別々に示しています。"
    />
  );
}

function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt>{k}</dt>
      <dd className={`num font-bold ${big ? 'text-2xl' : 'text-lg'}`}>{v}</dd>
    </div>
  );
}

/** 旧映像8 の実験室(章の映像で使う) */
function LabBCView({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<LabBC>({ left: 'pin', right: 'roller', a: 2, temp: false });
  const change = (p: Partial<LabBC>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as StageBCShow).lab = next;
  };
  const unstable = lab.left === 'roller' && lab.right === 'roller';
  const r = beamBC(alphaOf(lab.left, lab.a), alphaOf(lab.right, lab.a));
  const locked = lab.left !== 'roller' && lab.right !== 'roller';
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="支え方">
        <Seg label="左の端" value={lab.left} onChange={(v) => change({ left: v })} />
        <Seg label="右の端" value={lab.right} onChange={(v) => change({ right: v })} />
        {(lab.left === 'spring' || lab.right === 'spring') && (
          <div className="mt-3">
            <LabSlider label="回転ばねの硬さ kL/EI" hint="0 でピン、大きいほど固定に近い" value={lab.a} min={0.1} max={50} step={0.1} show={lab.a.toFixed(1)} color="#6d28d9" onChange={(v) => change({ a: v })} />
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {([false, true] as const).map((v) => (
            <button
              key={String(v)}
              onClick={() => change({ temp: v })}
              aria-pressed={lab.temp === v}
              className={`rounded-lg border px-2 py-1.5 text-[13px] font-bold ${lab.temp === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
            >
              {v ? '温度 +30℃' : '温度はそのまま'}
            </button>
          ))}
        </div>
      </Card>
      <Card title="答え(真ん中を押す)">
        {unstable ? (
          <p className="text-base font-bold text-yield">横に止める所がないので、梁が棒ごと動けます。ソフトは「解けない(特異)」と言います。</p>
        ) : (
          <dl className="space-y-2 text-sm">
            <Row k="真ん中のたわみ(両端ピンを 1)" v={r.mid.toFixed(2)} big />
            <Row k="真ん中の曲げ(PL を 1)" v={r.mMid.toFixed(3)} />
            <Row k="左の端の曲げ" v={r.mL.toFixed(3)} />
            <Row k="右の端の曲げ" v={r.mR.toFixed(3)} />
            <Row k="反力(左 / 右、P を 1)" v={`${r.rL.toFixed(2)} / ${r.rR.toFixed(2)}`} />
          </dl>
        )}
        {lab.temp && !unstable && (
          <p className={`mt-2 text-sm font-bold ${locked ? 'text-yield' : ''}`}>
            {locked ? `両端の横を止めているので、温度で伸びられず、約 ${Math.round(thermalStress(30))} N/mm² の力がこもります。` : 'ローラーの側へ伸びて逃げるので、力はこもりません。'}
          </p>
        )}
      </Card>
    </div>
  );
}

type InfoBC = StageBCShow['info'];
/** 旧映像8 のアダプター。at は旧映像8 の場面の順(0〜6。6 が実験室) */
export const SEGBC: Segment<InfoBC> = {
  make: (c) => new StageBCShow(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as StageBCShow).info }),
  same: (o, i) => o.phase === i.phase && Math.abs(o.mid - i.mid) < 0.005 && o.a === i.a,
  info0: { phase: -1, mid: 1, mL: 0, mR: 0, a: 0, rL: 0.5, rR: 0.5 },
  overlay: (at, info) => <Overlay scene={at} info={info} />,
  side: (at) => <>{SIDE[at]}</>,
  Lab: ({ show }) => <LabBCView show={show} />,
};
/** 旧映像8 の場面の文 */
export const SCENESBC: SceneText[] = SCENES;
/** 旧映像8 の場面ごとの条件の表示(場面の中の段階で変わる) */
export function condBC(at: number, phase: number) {
  return at === 4 && phase === 1
    ? '弾性の梁、両端ピン(単純支持)、全体に一様な分布荷重(合計 P)'
    : at === 4 && phase === 2
      ? '弾性の梁、両端ピン(単純支持)、右ほど大きい分布荷重(合計 P)'
      : at === 1 && phase >= 1
        ? '弾性の梁(鋼)、荷重なしで温度 +30℃'
        : '弾性の梁、真ん中に集中荷重';
}
