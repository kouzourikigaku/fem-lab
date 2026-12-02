import { useState, type RefObject } from 'react';
import { CHAPTERS } from '../chapters.ts';
import { CASE, caseGeneral } from '../physics/case.ts';
import { Ch16Show, alphaF, type Lab16 } from '../three/ch16.ts';
import type { ShowBase } from '../three/kit.ts';
import { Card, LabSlider, openDerivation } from '../ui/Story.tsx';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type Info16 = { phase: number; sigma: number; fix: number; dead: boolean; ok: boolean; pad: boolean };

/** 応力の目盛り(許容値の線つき) */
function Gauge({ i }: { i: Info16 }) {
  const max = 200;
  const w = Math.min(100, (i.sigma / max) * 100);
  const a = (CASE.allow / max) * 100;
  const sup = i.fix >= 0.999 ? '固定' : i.fix <= 0.001 ? 'ピン' : '回転ばね';
  return (
    <div className={box}>
      <div className={`${card} ${i.ok ? 'border-emerald-300' : 'border-rose-300'}`}>
        <p className="text-[11px] font-bold text-ink">下フランジの応力(計算値)</p>
        <div className="relative mt-1 h-3 rounded-full bg-studio-700">
          <div className="h-3 rounded-full" style={{ width: `${w}%`, background: i.ok ? '#16a34a' : '#e11d48' }} />
          <div className="absolute top-[-3px] h-[18px] w-[2px] bg-ink" style={{ left: `${a}%` }} />
        </div>
        <p className="mt-0.5 flex justify-between text-[11.5px]">
          <span className="num font-bold" style={{ color: i.ok ? '#15803d' : '#e11d48' }}>
            {i.sigma.toFixed(0)} N/mm² {i.ok ? 'OK' : 'NG'}
          </span>
          <span className="text-ink-dim">許容 {CASE.allow.toFixed(0)}</span>
        </p>
        <p className="text-[11px] leading-snug text-ink-dim">
          支え: {sup} / 既設の重さ: {i.dead ? 'あり' : 'なし'}
        </p>
      </div>
    </div>
  );
}

function Lab16View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab16>(() => ({ ...((show.current as Ch16Show | null)?.lab ?? { fix: 0, dead: true }) }));
  const change = (p: Partial<Lab16>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Ch16Show).lab = next;
  };
  const r = caseGeneral({ alpha: alphaF(lab.fix), dead: lab.dead });
  const a = alphaF(lab.fix);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="条件">
        <LabSlider
          label="端の接合の回転の硬さ"
          hint="左 = ピン(回転を止めない)、右 = 固定(回転を止める)。途中は回転ばね(対数の目盛り)"
          value={lab.fix}
          min={0}
          max={1}
          step={0.02}
          show={a <= 0 ? 'ピン' : Number.isFinite(a) ? `α = ${a < 1 ? a.toFixed(2) : a.toFixed(0)}` : '固定'}
          color="#6d28d9"
          onChange={(v) => change({ fix: v })}
        />
        <label className="mt-3 flex items-center gap-2 text-base font-bold">
          <input type="checkbox" checked={lab.dead} onChange={(e) => change({ dead: e.target.checked })} />
          既設の床と梁の重さ({CASE.w} kN/m)を入れる
        </label>
      </Card>
      <Card title="答え">
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between">
            <dt>真ん中の曲げ</dt>
            <dd className="num text-lg font-bold">{r.Mmid.toFixed(0)} kN·m</dd>
          </div>
          <div className="flex justify-between">
            <dt>端の曲げ</dt>
            <dd className="num text-lg font-bold">{r.Mend.toFixed(0)} kN·m</dd>
          </div>
          <div className="flex justify-between" style={{ color: r.ok ? '#15803d' : '#e11d48' }}>
            <dt>最大の縁の応力({r.where === 'mid' ? '真ん中' : '端'})</dt>
            <dd className="num text-lg font-bold">
              {r.sigma.toFixed(0)} N/mm² {r.ok ? 'OK' : 'NG'}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs leading-relaxed text-ink-dim">
          許容応力 {CASE.allow.toFixed(0)} N/mm²(説明用。横倒れ座屈による低減は含まない)。どの硬さで結論が入れ替わるかを見ると、接合の硬さの根拠がどれだけ大事かが分かります(感度の確かめ、15章)。
        </p>
      </Card>
    </div>
  );
}

const SEG16: Segment<Info16> = {
  make: (c) => new Ch16Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch16Show).info }),
  same: nearlySame,
  info0: { phase: -1, sigma: 0, fix: 1, dead: false, ok: true, pad: false },
  overlay: (at, i) => (i.phase < 0 || at === 1 || at === 3 || at === 4 ? null : <Gauge i={i} />),
  Lab: ({ show }) => <Lab16View show={show} />,
};

const sideBox = 'rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug';
const ReadReport = ({ id, label }: { id: string; label: string }) => (
  <button onClick={() => openDerivation(id)} className="w-full rounded-lg bg-gold/20 px-3 py-1.5 text-left text-[12.5px] font-bold text-ink">
    通しの事例: {label} ▶
  </button>
);

const COND = '架空の事例。曲げ・応力・たわみは梁の式の計算値(たわみは誇張)。荷重点の集中は模式図';
const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '報告書',
      head: '報告書の結論は「補強は不要」。これを「4つの問い」で読む',
      body: '既設の鋼の梁の真ん中に、機器(450 kN)を載せる検討の、架空の報告書です。両端は固定、荷重は真ん中の1点、結果は 85 N/mm² で許容応力の内。まず報告書を自分で読んでから、映像で一緒に確かめます。',
    },
    seg: 0,
    at: 0,
    cond: COND,
    side: (
      <div className="space-y-2">
        <ReadReport id="cs" label="報告書を先に読む(§1〜§9)" />
        <p className={sideBox}>この章は、0〜15章で学んだことを1本の報告書に当てはめる演習です。各章の語りの欄の下(「事例の報告書 §…」)から、その章で読む節へも飛べます。</p>
      </div>
    ),
  },
  {
    text: {
      kicker: '問1 目的',
      head: '何を確かめる解析か。「壊れ方」を並べる',
      body: '報告書が確かめたのは、下フランジの曲げの応力だけです。横倒れ座屈・荷重点のウェブの局部・接合部・たわみや揺れも、この梁の壊れ方です。どれを解析で扱い、どれを別の照査にするかを最初に決めてもらいます。',
    },
    seg: 0,
    at: 1,
    cond: COND,
    side: <ReadReport id="cs-1" label="§1 目的・§8 照査を読む" />,
  },
  {
    text: {
      kicker: '問2 模型',
      head: '模型は実物を表しているか。「支え」と「荷重」を直す',
      body: '接合はウェブだけのボルト留めで、回転をほとんど止めません。支えをピンに近づけると応力は 85 → 171 N/mm²、抜けていた既設の重さを足すと 185 N/mm² で、許容応力 156 N/mm² を超えます。',
    },
    seg: 0,
    at: 2,
    cond: COND,
    side: <ReadReport id="cs-4" label="§4 モデル・§5 荷重を読む" />,
  },
  {
    text: {
      kicker: '問3 確かめ',
      head: '正しく解けているか。「解き方」と「仮定」を分けて見る',
      body: '反力の合計は荷重と合い、梁の式の手計算(85 N/mm²)とも合います。解き方は正しく、問題は仮定の方です。ただし、要素の細かさを変えた比べがないので、それは求めます。',
    },
    seg: 0,
    at: 3,
    cond: COND,
    side: <ReadReport id="cs-6" label="§6 解析の確かめを読む" />,
  },
  {
    text: {
      kicker: '問4 使い方',
      head: '答えを正しく使っているか。「除外」した値の代わりを聞く',
      body: '荷重点の 310 N/mm² は、要素の大きさで変わる値です。除外するだけでなく、台座の範囲に荷重を分けてかけ、ウェブの局部を照査してもらいます。照査は色の図ではなく、断面力と縁の応力で。',
    },
    seg: 0,
    at: 4,
    cond: COND,
    side: <ReadReport id="cs-7" label="§7 結果を読む" />,
  },
  {
    text: {
      kicker: '結論',
      head: '解き方は正しくても、「仮定」で結論が入れ替わる',
      body: '仮定を実物に近づけると、「補強は不要」は「補強が要る(または詳しい検討が要る)」に変わります。指摘をまとめ、再解析を依頼します。良い点(反力・手計算・線形の選び方)も伝えます。',
    },
    seg: 0,
    at: 5,
    cond: COND,
    side: (
      <div className="space-y-2">
        <div className={sideBox}>
          <p className="font-bold">再解析の依頼(要点)</p>
          <ol className="mt-1 list-decimal space-y-0.5 pl-4">
            <li>照査する壊れ方の一覧と扱い方</li>
            <li>支えを実物の接合に合わせる(固定との差も)</li>
            <li>既設の重さを加え、機器は台座の範囲に分布</li>
            <li>細かさを変えた比べと、梁の式との比べ</li>
            <li>荷重点のウェブの局部と、横倒れ座屈の照査</li>
          </ol>
        </div>
        <ReadReport id="cs-sum" label="指摘のまとめと依頼の文" />
      </div>
    ),
  },
];

/** 16章 レビュー演習(通しの事例) */
export default function Ch16({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[15]}
      segments={[SEG16]}
      scenes={scenes}
      lab={{
        seg: 0,
        at: 6,
        text: { kicker: '実験室', head: '仮定を動かして、「結論が入れ替わる所」を探す', body: '端の接合の回転の硬さと、既設の重さを変えます。どの硬さで許容応力を超えるかを見ると、接合の硬さの根拠を求める理由が分かります。' },
        cond: COND,
      }}
      hint="架空の事例です。曲げ・応力・たわみは梁の式の計算値(たわみは誇張)。荷重点の集中は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={`教材用の架空の事例。既設の鋼の梁 H-600×300×12×20(断面係数 約 3,950 cm³)、スパン 6 m、真ん中に機器 ${CASE.P} kN、既設の床と梁の重さ ${CASE.w} kN/m。曲げは梁の式: 両端の回転の硬さ α = kL/EI のとき、端の曲げ = (PL/8 + wL²/12)·α/(α + 2)、真ん中の曲げ = PL/4 + wL²/8 − 端の曲げ。応力 = 最大の曲げ ÷ 断面係数。許容応力 ${CASE.allow.toFixed(0)} N/mm² は説明用(降伏 235 ÷ 1.5 ≒ 156)で、横倒れ座屈による低減を含みません。荷重点の 310 N/mm² は細かさで変わる値の例として置いた架空の値です。`}
    />
  );
}
