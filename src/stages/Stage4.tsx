import { useState } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ReactNode } from 'react';
import { amp, baseMoment, sideStiffness } from '../physics/geom.ts';
import { Stage4Show } from '../three/stage4.ts';
import type { Lab4 } from '../three/stage4.ts';
import { Card, LabSlider, Steps, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import { MiniPlot } from './Stage3.tsx';
import type { SceneText } from '../ui/Story.tsx';

const SCENES: SceneText[] = [
  {
    kicker: '同じ柱を2通りで',
    head: '同じ柱でも、「微小変位と大変形」で答えが違う',
    body: '同じ柱を2本並べます。左は微小変位、右は大変形の解析です。横に押すだけなら同じ。上からも押すと、右だけずれが増えます。',
  },
  {
    kicker: 'なぜ増える',
    head: '上がずれると、押す力が「根元を回し」始める',
    body: '右の柱は、上がずれた分、押す力の通り道が根元からずれます。それで根元に「押す力 × ずれ」の曲げが足されます。左は動く前の形で計算するので、この曲げが入りません。',
  },
  {
    kicker: '増え続ける',
    head: '曲がる → 曲げが増える → 「もっと曲がる」',
    body: '足された曲げで柱はさらに曲がり、曲げがまた増えます。押す力が小さければ、やがて落ち着きます。大きいと止まらず、これが座屈です。',
  },
  {
    kicker: '押すほどずれやすい',
    head: '押されている柱は、横の力で「ずれやすい」',
    body: '横の力は同じまま、上から押す力を強くします。右の柱のずれは、どんどん増えていきます。押されている柱は、横の力でずれやすいのです。',
  },
  {
    kicker: '解析への影響',
    head: '微小変位の解析は、ずれも曲げも「小さく見積もる」',
    body: '微小変位の解析は、この増える曲げを入れません。だから、ずれも曲げも小さめに出ます(危険側)。押す力が大きく、細長い部材ほど差が開きます。',
  },
  {
    kicker: '呼び名',
    head: '報告書の「P-Δ効果を考慮」は、この曲げを入れたこと',
    body: '報告書の「P-Δ効果を考慮」は、この増える曲げを入れた、という意味です。骨組み全体の傾きによる分を P-Δ、部材のたわみによる分を P-δ と呼びます。',
  },
  {
    kicker: '実験室',
    head: '押す力を変えて、2つの解析の答えを比べる',
    body: '上から押す力を変えてみてください。座屈の力に近づくほど、左と右の差が大きくなります。',
  },
];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

/** 根元の曲げの内訳(H×L と P×Δ)の帯 */
function MomentBar({ p, nonlinear }: { p: number; nonlinear: boolean }) {
  const m = baseMoment(p, nonlinear);
  const max = 3;
  return (
    <div>
      <div className="flex h-4 w-full overflow-hidden rounded bg-studio-700">
        <div className="h-full bg-orange-300" style={{ width: `${(1 / max) * 100}%` }} />
        {nonlinear && <div className="h-full bg-orange-600" style={{ width: `${(Math.min(max, m) - 1) / max * 100}%` }} />}
      </div>
      <p className="mt-0.5 flex justify-between text-[10.5px]">
        <span className="text-orange-700">H × L = 1</span>
        {nonlinear && <span className="font-bold text-orange-700">+ P × Δ = {(m - 1).toFixed(2)}</span>}
        <span className="num font-bold">合計 {m.toFixed(2)}</span>
      </p>
    </div>
  );
}

/** 2つの解析の答えを並べる表(ずれ・根元の曲げ。線形を 1) */
function Compare({ p }: { p: number }) {
  return (
    <table className="mt-0.5 w-full text-[11.5px] leading-snug">
      <thead>
        <tr className="text-[10px] text-ink-dim">
          <th className="text-left font-normal" />
          <th className="text-right font-normal">微小変位</th>
          <th className="text-right font-normal">大変形</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-t border-studio-700">
          <td>上のずれ</td>
          <td className="num text-right">1.00</td>
          <td className="num text-right font-bold text-gold">{amp(p).toFixed(2)}</td>
        </tr>
        <tr className="border-t border-studio-700">
          <td>根元の曲げ</td>
          <td className="num text-right">1.00</td>
          <td className="num text-right font-bold text-gold">{baseMoment(p).toFixed(2)}</td>
        </tr>
      </tbody>
    </table>
  );
}

function Overlay({ scene, info }: { scene: number; info: Stage4Show['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    if (ph < 2) return null;
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">押す力 = 座屈の力の 50%(横の力だけのときを 1)</p>
          <Compare p={0.5} />
        </div>
      </div>
    );
  }
  if (scene === 1) {
    return (
      <div className={box}>
        <div className={`${card} border-orange-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#ea580c' }}>
            根元を回す力(曲げモーメント)
          </p>
          <p className="text-[11px] leading-snug">
            微小変位: <b>H × L</b>(腕 0)
          </p>
          <p className="text-[11px] leading-snug">
            大変形: <b>H × L</b>
            {ph >= 1 && <b className="text-gold"> + P × Δ</b>}
          </p>
          {ph >= 1 && <MomentBar p={0.5} nonlinear />}
        </div>
      </div>
    );
  }
  if (scene === 2) {
    const run = ph === 1;
    return (
      <div className={box}>
        <div className={`${card} ${run ? 'border-rose-300' : 'border-violet-300'}`}>
          <p className="text-[11px] font-bold" style={{ color: run ? '#e11d48' : '#6d28d9' }}>
            右の柱の上のずれ(はじめを 1){run ? ': 押す力が座屈の力より大きい' : ': 押す力は座屈の力の半分'}
          </p>
          <p className="num mt-0.5 text-[13px] font-bold leading-snug">{info.it.map((v) => v.toFixed(2)).join(' → ')}</p>
          <p className="text-[10.5px] leading-tight text-ink-dim">{run ? '増え続けて止まらない(座屈)' : '2 に落ち着く。倍率の目安 = 1 ÷ (1 − 押す力 ÷ 座屈の力)'}</p>
        </div>
      </div>
    );
  }
  if (scene === 3) {
    const curve: [number, number][] = [];
    for (let i = 0; i <= 40; i++) {
      const q = (0.84 * i) / 40;
      curve.push([q, Math.min(6, amp(q))]);
    }
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">ずれの倍率(横の力だけのときを 1)</p>
          <MiniPlot
            xs={1}
            ys={6}
            xl="押す力 ÷ 座屈の力"
            yl="倍率"
            lines={[
              { pts: [[0, 1], [1, 1]], color: '#334155', dash: true, w: 1.5 },
              { pts: curve, color: '#6d28d9' },
            ]}
            marks={[
              { at: [0.98, 1], text: '微小変位', color: '#334155', dx: -40, dy: 11 },
              { at: [0.84, 6], text: '大変形', color: '#6d28d9', dx: -38, dy: 4 },
            ]}
            dot={[info.p, Math.min(6, info.amp)]}
            dotColor="#6d28d9"
          />
          <p className="text-[11px]">
            押す力 <b className="num">{Math.round(info.p * 100)}%</b> → 右のずれ <b className="num text-gold">{info.amp.toFixed(2)} 倍</b>
          </p>
        </div>
      </div>
    );
  }
  if (scene === 4) {
    return (
      <div className={box}>
        <div className={`${card} ${ph >= 1 ? 'border-rose-300' : 'border-studio-600'}`}>
          <p className="text-[11px] font-bold text-ink">同じ柱・同じ力(押す力 = 座屈の力の 50%)</p>
          <Compare p={0.5} />
          {ph >= 1 && <p className="mt-0.5 text-[11px] font-bold leading-snug text-yield">微小変位の答えは、ずれも曲げも小さい = 危険側</p>}
          {ph >= 2 && <p className="text-[10.5px] leading-tight text-ink-dim">押す力が座屈の力の 10% なら、差は ずれ {((amp(0.1) - 1) * 100).toFixed(0)}%・曲げ {((baseMoment(0.1) - 1) * 100).toFixed(0)}% ほど</p>}
        </div>
      </div>
    );
  }
  if (scene === 5) {
    const T: [string, string, string][] = [
      ['報告書の「P-Δ効果を考慮」', 'P × Δ の曲げを入れた = 形の非線形を入れた。P-Δ は骨組み全体が傾く分', '#6d28d9'],
      ['P-δ(ピー・小さいデルタ)', '部材がたわみ、押す力の通り道がずれる分。部材を細かく分けないと入らないことがある', '#6d28d9'],
      ['形の非線形だけでは', '材料は弾性のまま。降伏は出ない。両方入れるのは8章', '#e11d48'],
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
  return null;
}

const SIDE: Record<number, ReactNode> = {
  1: <Steps title="根元を回す力" steps={[['微小変位', String.raw`M=H\,L`], ['大変形', String.raw`M=H\,L+P\,\Delta`]]} note="Δ は上のずれ。形が変わる効果は、押す力が大きく、柱が細長いほど大きい。" />,
  2: (
    <Steps
      title="ずれの倍率の目安"
      steps={[['倍率', String.raw`\dfrac{1}{1-P/P_{cr}}`]]}
      note="Pcr は座屈の力。押す力が半分なら 2 倍、8 割なら 5 倍。この映像の数字は、はりの式の厳密な解で計算しています。"
    />
  ),
  3: (
    <Steps
      title="横の力に対する硬さ"
      steps={[['目安', String.raw`\text{元の硬さ}\times\left(1-\dfrac{P}{P_{cr}}\right)`]]}
      note="同じ横の力でずれが増える = 横に柔らかくなった、とも言います。FEM の大変形の解析は、押す力によるこの効果(幾何剛性)を硬さに入れて、変形した形で釣り合いを取り直します(くわしくは補足)。"
    />
  ),
};

function More() {
  return (
    <button onClick={() => openDerivation('mx-geo')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 形の非線形の中身をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">幾何剛性・大変形・報告書で見る所</span>
    </button>
  );
}

export default function Stage4() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<Lab4>({ p: 0.5, h: 1 });
  const [info, setInfo] = useState<Stage4Show['info']>({ phase: -1, p: 0, it: [], n: 0, amp: 1, stiff: 1 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const s = new Stage4Show(c);
      return s;
    },
    (sh) => {
      const i = sh.info;
      setInfo((o) => (o.phase === i.phase && o.n === i.n && Math.abs(o.p - i.p) < 0.01 ? o : { ...i, it: [...i.it] }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const change = (p: Partial<Lab4>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  const a = amp(lab.p);
  return (
    <StoryShell
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond="片持ちの柱の弾性の厳密な式。降伏は入れていない"
      overlay={<Overlay scene={scene} info={info} />}
      hint="ずれは見やすく誇張しています(倍率と曲げは計算値。大きなずれは縮めて描いています)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {SIDE[scene]}
          {scene <= 5 && <More />}
          {scene <= 5 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
              <Chip color="#1f2a44" text="外力(押す力・横の力)" />
              <Chip color="#ea580c" text="根元を回す力" />
              <Chip color="#6d28d9" text="ずれ・腕の長さ" />
            </div>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="条件">
            <LabSlider label="上から押す力" hint="座屈の力(Pcr)に対する割合" value={lab.p} min={0} max={0.95} step={0.01} show={`${Math.round(lab.p * 100)}%`} color="#1f2a44" onChange={(v) => change({ p: v })} />
            <LabSlider label="横の力" hint="大きさの比(1 が既定)" value={lab.h} min={0.2} max={1.5} step={0.05} show={`${lab.h.toFixed(2)}`} color="#1f2a44" onChange={(v) => change({ h: v })} />
          </Card>
          <Card title="微小変位(左)と大変形(右)">
            <dl className="space-y-2 text-sm">
              <Row k="右のずれ(左を 1)" v={`${a.toFixed(2)} 倍`} big />
              <Row k="右の根元の曲げ(左を 1)" v={`${baseMoment(lab.p).toFixed(2)} 倍`} />
              <Row k="右の横の硬さ(押さないときを 100%)" v={`${Math.round(sideStiffness(lab.p) * 100)}%`} />
            </dl>
            <p className={`mt-2 text-sm font-bold ${a > 3 ? 'text-yield' : ''}`}>
              {lab.p < 0.1 ? '押す力が小さいので、2つの答えはほとんど同じです。' : a > 3 ? '座屈の力に近く、微小変位の答えは大きく外れます。' : '押す力の分だけ、微小変位の答えよりずれも曲げも大きくなっています。'}
            </p>
            <p className="mt-2 text-xs text-ink-dim">比は横の力によりません(弾性なので、横の力が2倍ならどちらの答えも2倍)。</p>
          </Card>
        </div>
      }
      note="柱は根元固定・上は自由(片持ち)、曲げの硬さは一定の弾性。上に横の力 H と押す力 P。ずれの倍率は f = 3(tan kL − kL)/(kL)³(kL = (π/2)√(P/Pcr))、根元の曲げは HL + PΔ、座屈の力は Pcr = π²EI/(4L²)。繰り返しの場面の数字は考え方を示す近似(Δn+1 = Δ0 + (P/Pcr)Δn)。"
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

function Chip({ color, text }: { color: string; text: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {text}
    </span>
  );
}

type Info4 = Stage4Show['info'];
/** 旧映像4 のアダプター。at は旧映像4 の場面の順(0〜5。6 が実験室) */
export const SEG4: Segment<Info4> = {
  make: (c) => new Stage4Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => {
    const i = (s as Stage4Show).info;
    return { ...i, it: [...i.it] };
  },
  same: (o, i) => o.phase === i.phase && o.n === i.n && Math.abs(o.p - i.p) < 0.01,
  info0: { phase: -1, p: 0, it: [], n: 0, amp: 1, stiff: 1 },
  overlay: (at, info) => <Overlay scene={at} info={info} />,
  side: (at) => (
    <>
      {SIDE[at]}
      {at <= 5 && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
          <Chip color="#1f2a44" text="外力(押す力・横の力)" />
          <Chip color="#ea580c" text="根元を回す力" />
          <Chip color="#6d28d9" text="ずれ・腕の長さ" />
        </div>
      )}
    </>
  ),
};
/** 旧映像4 の場面の文 */
export const SCENES4: SceneText[] = SCENES;
