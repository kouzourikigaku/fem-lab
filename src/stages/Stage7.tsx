import { useMemo, useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import { cornerPeak, holePeak } from '../physics/check.ts';
import { Stage7Show } from '../three/stage7.ts';
import type { Lab7 } from '../three/stage7.ts';
import { Card, LabSlider, Steps, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

/** 中の場面。2「支え方」は4章「境界条件」へ移したので、映像では MAIN だけを見せる */
const ALL_SCENES: SceneText[] = [
  {
    kicker: 'メッシュ',
    head: '要素の「細かさ」で、答えは変わる',
    body: '要素を細かくしていくと、答えは変わり、やがて落ち着きます。報告書の値が落ち着いた値かは、細かさを変えて比べた記録で確かめます。',
  },
  {
    kicker: '特異点',
    head: '細かくするほど「増え続ける」場所がある',
    body: '内側に折れた鋭い角では、細かくするほど値が増え続けます(特異点)。ここの最大値は、そのまま使えません。決まった読み方をします。',
  },
  {
    kicker: '支え方',
    head: '支えの入れ方で、答えは「何倍も」変わる',
    body: '支え方で、答えは何倍も変わります。どう仮定したかを確かめます。',
  },
  {
    kicker: '荷重のかけ方',
    head: '1点に集めた荷重も、「特異点」になる',
    body: '荷重を1つの節点に集めると、その真下も値が増え続けます。荷重は幅に広げてかけるか、真下の値は読みません。',
  },
  {
    kicker: '手計算',
    head: '最後は、手計算と「桁が合うか」を見る',
    body: '反力の合計や、簡単な所のたわみを、手計算と比べます。桁が合わなければ、入力を疑います。',
  },
  {
    kicker: '実験室',
    head: '細かくして、落ち着くか・増え続けるかを見る',
    body: '細かさを変えて、落ち着く値と、増え続ける値を比べてみてください。',
  },
];
const MAIN = [0, 1, 3, 4, 5];
const SCENES = MAIN.map((i) => ALL_SCENES[i]);

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';
const SEQ = [2, 3, 4, 6, 8, 12, 16];

/** 細かさと最大の値の小さなグラフ */
function Conv(props: { lines: { pts: [number, number][]; color: string; label: string }[]; upto?: number; y1: number }) {
  const W = 220;
  const H = 120;
  const X = (m: number) => 26 + ((m - 2) / 14) * (W - 40);
  const Y = (v: number) => H - 18 - (v / props.y1) * (H - 30);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full">
      <line x1={X(2)} y1={Y(0)} x2={X(16)} y2={Y(0)} stroke="#94a3b8" />
      <line x1={X(2)} y1={Y(0)} x2={X(2)} y2={Y(props.y1)} stroke="#94a3b8" />
      <text x={X(16)} y={Y(0) + 12} textAnchor="end" fontSize="9" fill="#55637b">
        細かさ →
      </text>
      <text x={X(2) + 4} y={Y(props.y1) + 6} fontSize="9" fill="#55637b">
        最大の値
      </text>
      {props.lines.map((l, i) => {
        const pts = l.pts.filter(([m]) => props.upto === undefined || m <= props.upto);
        const last = pts[pts.length - 1];
        return (
          <g key={i}>
            <polyline points={pts.map(([m, v]) => `${X(m).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')} fill="none" stroke={l.color} strokeWidth="1.6" />
            {pts.map(([m, v]) => (
              <circle key={m} cx={X(m)} cy={Y(v)} r="2.5" fill={l.color} />
            ))}
            {last && (
              <text x={X(last[0]) - 3} y={Y(last[1]) - 6} textAnchor="end" fontSize="9" fill={l.color}>
                {l.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function Overlay({ scene, info, hole }: { scene: number; info: Stage7Show['info']; hole: [number, number][] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">穴の縁の値(本物の FEM)</p>
          <Conv lines={[{ pts: hole, color: '#1f2a44', label: '落ち着く' }]} upto={info.m} y1={3.6} />
          {ph >= 1 && <p className="text-[10.5px] font-bold leading-tight text-comp">細かさ 8 と 16 でほぼ同じ → 読んでよい値</p>}
        </div>
      </div>
    );
  }
  if (scene === 1) {
    const cp: [number, number][] = SEQ.map((m) => [m, cornerPeak(m)]);
    return (
      <div className={box}>
        <div className={`${card} border-rose-300`}>
          <p className="text-[11px] font-bold text-yield">内側の角の値(理論の増え方)</p>
          <Conv lines={[{ pts: cp, color: '#e11d48', label: '増え続ける' }]} upto={info.m} y1={3.6} />
          <p className="text-[10px] leading-tight text-ink-dim">細かさ 2 を 1 とした比。要素を半分にするたび約 1.4 倍</p>
          {ph >= 1 && <p className="text-[10.5px] font-bold leading-tight text-yield">落ち着かない → この最大値は許容値と比べない</p>}
        </div>
      </div>
    );
  }
  if (scene === 2) {
    return (
      <div className="pointer-events-none absolute left-4 top-[var(--hdr,64px)] hidden w-[46%] max-w-[300px] flex-col gap-1.5 sm:flex">
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            真ん中に同じ荷重
          </p>
          <table className="w-full text-[11px]">
            <thead>
              <tr className="text-ink-dim">
                <th className="text-left font-normal"></th>
                <th className="whitespace-nowrap font-normal">両端ピン</th>
                <th className="whitespace-nowrap font-normal">両端固定</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>たわみ</td>
                <td className="text-center">1</td>
                <td className="text-center font-bold">1/4</td>
              </tr>
              {ph >= 1 && (
                <>
                  <tr>
                    <td className="whitespace-nowrap">真ん中の曲げ</td>
                    <td className="text-center">1</td>
                    <td className="text-center font-bold">1/2</td>
                  </tr>
                  <tr>
                    <td>端の曲げ</td>
                    <td className="text-center">0</td>
                    <td className="text-center font-bold">1/2(逆向き)</td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
          {ph >= 1 && <p className="text-[10px] leading-tight text-ink-dim">オレンジの面は曲げの分布。実際の支えは多くがこの間</p>}
        </div>
      </div>
    );
  }
  if (scene === 3) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">荷重の下の値</p>
          <p className="text-[11.5px]">
            点で押す: <span className="font-bold text-yield">細かくするほど増える</span>
          </p>
          <p className="text-[11.5px]">
            幅で押す: <span className="font-bold text-comp">落ち着く</span>
          </p>
          {ph >= 1 && <p className="text-[10px] leading-tight text-ink-dim">柱の高さは増え方を示す模式図</p>}
        </div>
      </div>
    );
  }
  if (scene === 4) {
    const items = ['反力の合計 = 荷重の合計', '単純な所は手計算と桁が合う', '合わなければ入力(単位・支え・荷重)を疑う'];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">確かめること</p>
          {items.slice(0, ph + 1).map((t, i) => (
            <p key={i} className="text-[11.5px] leading-snug">
              ✓ {t}
            </p>
          ))}
        </div>
      </div>
    );
  }
  return null;
}

function More() {
  return (
    <button onClick={() => openDerivation('mx-check')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 答えの確かめ方をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">収束の確かめ方・特異点の読み方・支えと荷重のモデル化</span>
    </button>
  );
}

export default function Stage7() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<Lab7>({ m: 8, which: 'hole' });
  const [info, setInfo] = useState<Stage7Show['info']>({ phase: -1, m: 0, step: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => new Stage7Show(c),
    (sh) => {
      const i = sh.info;
      setInfo((o) => (o.phase === i.phase && o.m === i.m ? o : { ...i }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const inner = MAIN[scene];
  const change = (p: Partial<Lab7>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  // 穴の縁の値(本物の FEM)。細かさの並びごとに一度だけ解く
  const hole = useMemo<[number, number][]>(() => SEQ.map((m) => [m, holePeak(m)]), []);
  const labHole = useMemo(() => holePeak(lab.m), [lab.m]);
  return (
    <StoryShell
      film={9}
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond="穴の縁は FEM の値。内側の角と点の荷重は理論の増え方の模式図"
      overlay={<Overlay scene={inner} info={info} hole={hole} />}
      hint="穴の板の色と値は計算値。内側の角と点の荷重の柱の高さは、理論の増え方に合わせた模式図。梁のたわみは誇張・なぞると回転・2本指で移動と拡大縮小"
      side={
        <>
          {inner === 0 && <Steps title="収束の確かめ方" steps={[['手順', String.raw`\ell \to \tfrac{\ell}{2} \to \tfrac{\ell}{4}`], ['判断', String.raw`\text{値の変化が数\%以内}`]]} note="ℓ は要素の大きさ。細かさを2〜3通り変えて、値がほとんど変わらなければ落ち着いた、とみる。" />}
          {inner === 1 && <Steps title="内側の角の応力" steps={[['角からの距離 r', String.raw`\sigma \propto r^{-0.46}`]]} note="270° の角(弾性の理論)。r → 0 で無限大。要素が小さいほど角に近い所を読むので、値が増え続ける。" />}
          {inner === 2 && <Steps title="梁の式" steps={[['両端ピン', String.raw`\delta=\dfrac{PL^3}{48EI}`], ['両端固定', String.raw`\delta=\dfrac{PL^3}{192EI}`]]} note="真ん中に集中荷重 P、長さ L。" />}
          {inner === 4 && <Steps title="手計算の例" steps={[['反力', String.raw`R_1+R_2=P`], ['曲げ', String.raw`M=\dfrac{PL}{4}`], ['応力', String.raw`\sigma=\dfrac{M}{Z}`]]} note="両端ピンの梁の真ん中に集中荷重。Z は断面係数。" />}
          {inner <= 4 && <More />}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="条件">
            <div className="mb-2 flex gap-2">
              {(['hole', 'corner'] as const).map((w) => (
                <button key={w} onClick={() => change({ which: w })} className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${lab.which === w ? 'border-gold bg-gold/15 text-ink' : 'border-studio-600 text-ink-dim'}`}>
                  {w === 'hole' ? '穴の縁' : '内側の角'}
                </button>
              ))}
            </div>
            <LabSlider label="要素の細かさ" hint="板の幅の半分を何個に分けるか" value={lab.m} min={2} max={16} step={1} show={`${lab.m}`} color="#6d28d9" onChange={(v) => change({ m: Math.round(v) })} />
          </Card>
          <Card title="細かさと最大の値">
            <Conv
              lines={[
                { pts: hole, color: '#1f2a44', label: '穴の縁' },
                { pts: SEQ.map((m) => [m, cornerPeak(m)]), color: '#e11d48', label: '内側の角' },
              ]}
              y1={3.6}
            />
            <p className="mt-1 text-sm">
              穴の縁: <span className="num text-lg font-bold">{labHole.toFixed(2)}</span> 倍(平均の応力に対して)
            </p>
            <p className="text-sm">
              内側の角: <span className="num text-lg font-bold text-yield">{cornerPeak(lab.m).toFixed(2)}</span>(細かさ 2 を 1 とした比)
            </p>
            <p className="mt-1 text-xs text-ink-dim">穴の縁は 3.2 ほどで止まる。内側の角は、細かくするほど上がり続ける。</p>
          </Card>
        </div>
      }
      note="穴の板: 2章と同じ平面応力の4節点要素で解いた値(穴の直径は幅の 0.2、4分の1 を対称で解く)。内側の角: 270° の角の近くの応力は 距離^(−0.456)(ウィリアムズの解)で大きくなるので、要素の大きさで読む最大値も同じ割合で増える、とした模式図(FEM で解いた値ではない)。梁: 真ん中の集中荷重、たわみと曲げは梁の式の厳密な値の比。"
    />
  );
}

const HOLE: [number, number][] = SEQ.map((m) => [m, holePeak(m)]);

/** 旧映像9 の実験室(章の映像で使う) */
function Lab9View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab7>({ m: 8, which: 'hole' });
  const change = (p: Partial<Lab7>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage7Show).lab = next;
  };
  const labHole = useMemo(() => holePeak(lab.m), [lab.m]);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="条件">
        <div className="mb-2 flex gap-2">
          {(['hole', 'corner'] as const).map((w) => (
            <button key={w} onClick={() => change({ which: w })} className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${lab.which === w ? 'border-gold bg-gold/15 text-ink' : 'border-studio-600 text-ink-dim'}`}>
              {w === 'hole' ? '穴の縁' : '内側の角'}
            </button>
          ))}
        </div>
        <LabSlider label="要素の細かさ" hint="板の幅の半分を何個に分けるか" value={lab.m} min={2} max={16} step={1} show={`${lab.m}`} color="#6d28d9" onChange={(v) => change({ m: Math.round(v) })} />
      </Card>
      <Card title="細かさと最大の値">
        <Conv
          lines={[
            { pts: HOLE, color: '#1f2a44', label: '穴の縁' },
            { pts: SEQ.map((m) => [m, cornerPeak(m)]), color: '#e11d48', label: '内側の角' },
          ]}
          y1={3.6}
        />
        <p className="mt-1 text-sm">
          穴の縁: <span className="num text-lg font-bold">{labHole.toFixed(2)}</span> 倍(平均の応力に対して)
        </p>
        <p className="text-sm">
          内側の角: <span className="num text-lg font-bold text-yield">{cornerPeak(lab.m).toFixed(2)}</span>(細かさ 2 を 1 とした比)
        </p>
        <p className="mt-1 text-xs text-ink-dim">穴の縁は 3.2 ほどで止まる。内側の角は、細かくするほど上がり続ける(内側の角は理論の増え方の模式図)。</p>
      </Card>
    </div>
  );
}

type Info9 = Stage7Show['info'];
/** 旧映像9 のアダプター。at は旧映像9 の場面の順(0 細かさ・1 特異点・2 1点の荷重・3 手計算・4 実験室)。中の番号は MAIN[at] */
export const SEG9: Segment<Info9> = {
  make: (c) => new Stage7Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Stage7Show).info }),
  same: (o, i) => o.phase === i.phase && o.m === i.m,
  info0: { phase: -1, m: 0, step: 0 },
  overlay: (at, info) => <Overlay scene={MAIN[at]} info={info} hole={HOLE} />,
  side: (at) => {
    const inner = MAIN[at];
    return (
      <>
        {inner === 0 && <Steps title="収束の確かめ方" steps={[['手順', String.raw`\ell \to \tfrac{\ell}{2} \to \tfrac{\ell}{4}`], ['判断', String.raw`\text{値の変化が数\%以内}`]]} note="ℓ は要素の大きさ。細かさを2〜3通り変えて、値がほとんど変わらなければ落ち着いた、とみる。" />}
        {inner === 1 && <Steps title="内側の角の応力" steps={[['角からの距離 r', String.raw`\sigma \propto r^{-0.46}`]]} note="270° の角(弾性の理論)。r → 0 で無限大。要素が小さいほど角に近い所を読むので、値が増え続ける。" />}
        {inner === 4 && <Steps title="手計算の例" steps={[['反力', String.raw`R_1+R_2=P`], ['曲げ', String.raw`M=\dfrac{PL}{4}`], ['応力', String.raw`\sigma=\dfrac{M}{Z}`]]} note="両端ピンの梁の真ん中に集中荷重。Z は断面係数。" />}
      </>
    );
  },
  Lab: ({ show }) => <Lab9View show={show} />,
};
/** 旧映像9 の場面の文(MAIN の順) */
export const SCENES9: SceneText[] = SCENES;
