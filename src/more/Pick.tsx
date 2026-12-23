import { useEffect, useState, type ReactNode } from 'react';
import type { How } from '../ui/fig.tsx';
import { Key } from '../ui/Story.tsx';
import { AW, BEAM, GIRDER, NODES, SOLID_MID, shell, slip } from './calc-girder.ts';
import { After, Asks, Bars, Choose, Frame, P, Rule, Table, Term, usePick, type PickDef, type Question } from './PickFrame.tsx';
import { D_MAX, E_MAX, PICK0, PickShow, type Kind } from './PickShow.ts';
import { Fold, nb } from './parts.tsx';
import { Label, Mark, fmt as f, given, how, type GripDef } from './Topic.tsx';

/**
 * 選択肢の題「どの要素で解くか」。
 * 食い違い → なぜ(原理)→ 並べる → 選び方 → 自分で選ぶ、の5段。どの段も、はじめて と同じ桁。
 */
const HEADS = ['同じ桁なのに、答えが違う', '要素は、間の動きを決めつけている', '3つの要素は、決めつける量が違う', '見たいことが、決めつけに隠れていないか', '自分で選ぶ'];
const NAME: Record<Kind, string> = { beam: '梁の要素', shell: 'シェルの要素', solid: 'ソリッドの要素' };
const PK = GIRDER.P / 1000;
const YIELD = 235;

// ---------- 言葉の説明
const WORD: Record<string, [string, string]> = {
  要素: ['要素', '桁を小さく切った1つ1つ。ソフトは、要素ごとの硬さを足し合わせて、全体を解きます。'],
  節点: ['節点', '要素どうしをつなぐ点。ソフトが求めるのは、この点の動きだけです。要素の中の動きは、節点の動きから決まった形でつなぎます。'],
  梁の要素: ['梁の要素', '桁を1本の線で表す要素。断面の大きさや硬さは、形ではなく数字で持ちます。'],
  シェル: ['シェルの要素', '板を、厚さの真ん中の面で表す要素。厚さは数字で持ちます。H形の桁なら、3枚の面を組み合わせます。'],
  ソリッド: ['ソリッドの要素', '立体のまま、さいころのように切る要素。厚さも形で表します。'],
  フランジ: ['フランジ', 'H形の桁の、上と下の水平な板。まん中の立った板は、ウェブと呼びます。'],
  ずれ: ['ずれ(せん断変形)', '断面どうしが、トランプの束のように上下にすべって下がる動き。曲がって下がる動きとは別に起きます。'],
  降伏: ['降伏', '鋼が元に戻らなくなり、力が増えなくなること。この鋼では、応力 235 N/mm² で始まります。'],
};

// ---------- 数の求め方
const hLoad = given(`荷重 ${f(PK)} kN`, 'はじめて と同じ機械の重さ。真ん中の長さ 300 mm に載せる');
const hBeam = (p: number) => how(`梁の要素 ${f(BEAM.bend * p, 1)} mm`, [
  ['両端を固定した梁の式', '荷重 × 長さ³ ÷ (192 × 鋼の硬さ × 断面の曲がりにくさ)'],
  ['450 kN のとき', `450,000 × 6,000³ ÷ (192 × 205,000 × 11.85 × 10⁸) = ${f(BEAM.bend, 2)} mm`],
], '曲がる分だけのたわみです。「はじめて」の 2.1 mm と同じ計算です。');
const hShell = (p: number) => how(`シェルの要素 ${f(shell(0).mid * p, 1)} mm`, [
  ['解き方', `桁の 3 枚の板を、75 mm おきの四角い要素に切って解いた値(節点 ${f(NODES.shell)} 個)`],
  ['手計算と比べる', `曲がる分 ${f(BEAM.bend, 2)} + ずれる分 ${f(BEAM.shear, 2)} = ${f(BEAM.bend + BEAM.shear, 2)} mm。差は約 3%`],
], '板の厚さの真ん中の面で、桁の中ほどの高さの下がりを読みました。');
const slope = slip(D_MAX);
const hForce = (kind: 'beam' | 'real', d: number) => {
  const s = slip(d);
  return kind === 'beam'
    ? how(`要る力 ${f(s.beam / 1000)} kN`, [['S の字に曲げる力', '12 × 鋼の硬さ × 断面の曲がりにくさ ÷ 長さ³ × 下げた量'], ['計算', `12 × 205,000 × 11.85 × 10⁸ ÷ 600³ × ${f(d, 2)} = ${f(s.beam / 1000)} kN`]])
    : how(`要る力 ${f(s.real / 1000)} kN`, [['ずれる硬さ', `せん断の硬さ 78,800 × ウェブの面積 ${f(AW)} ÷ 長さ 600 = ${f(s.ks / 1000)} kN/mm`], ['曲がる分も足す', `ほんの少し曲がる分も合わせて、${f(d, 2)} mm 下げるのに ${f(s.real / 1000)} kN`]], '図の形は、この式で描いています。');
};
const rootAt = (e: number) => Math.max(0, shell(e).sz(3000, 300, GIRDER.tw / 2));
const hRoot = (e: number) => how(`板の付け根 ${f(rootAt(e))} N/mm²`, [
  ['解き方', `脚を、ウェブの真ん中から ${f(e)} mm の所に置いて、シェルで解いた値。上の面の、板の幅の向きの応力`],
  ['降伏と比べる', `この鋼が降伏する ${YIELD} の ${f(rootAt(e) / YIELD, 1)} 倍`],
], `降伏を入れない計算なので、${YIELD} を超えた値は「この大きさの力が出る」ではなく「もたない」という印です。`);
const hSigma = how(`いちばん大きい応力 ${f(BEAM.sigma)} N/mm²`, [['端の曲げ', '荷重 × 長さ ÷ 8 = 450 × 6 ÷ 8 = 338 kN·m'], ['応力', `曲げ ÷ 断面係数 3.95 × 10⁶ mm³ = ${f(BEAM.sigma)} N/mm²`]], '脚を左右のどこに置いたかは、この式のどこにも出てきません。');
const hNodes = (k: Kind) => how(`節点 ${f(NODES[k])} 個`, [['切り方', k === 'beam' ? '長さ 6 m を 60 cm ずつ、10 個に切ったとき' : k === 'shell' ? '長さの向きに 75 mm、板の幅と高さの向きに 8 個ずつ切ったとき' : '長さの向きに 75 mm、板の厚さの向きに 2 層で切ったとき']], k === 'beam' ? undefined : '左右と手前奥が同じ形なので、実際に解いたのは 4 分の 1 だけです。');

// ---------- 段5 の問い
interface Quiz { q: string; spot: string; out: Partial<Record<Kind, string>>; ok: Kind; say: Record<Kind, [string, string]> }
const SHORT: Record<Kind, string> = { beam: '梁', shell: 'シェル', solid: 'ソリッド' };
const QUIZ: Quiz[] = [
  {
    q: '桁のたわみが、決められた 20 mm より小さいかを知りたい。',
    spot: '見たい所: たわみ',
    out: { beam: `たわみ ${f(BEAM.bend + BEAM.shear, 1)} mm`, shell: `たわみ ${f(shell(0).mid, 1)} mm`, solid: `たわみ ${f(SOLID_MID, 1)} mm` },
    ok: 'beam',
    say: {
      beam: ['これで足ります', 'たわみは、桁全体の曲がりとずれで決まります。断面の形が変わらないと決めつけても、困りません。ずれも入れる梁の要素なら 3.4 mm。シェルとほぼ同じ答えが、節点 11 個で出ます。'],
      shell: ['出ますが、重すぎます', `答えは 3.3 mm。梁の要素とほぼ同じ答えのために、節点が 11 個から ${f(NODES.shell)} 個に増えました。桁が何十本もある建物では、差が大きくなります。`],
      solid: ['出ますが、重すぎます', `答えは 3.3 mm。梁の要素とほぼ同じ答えのために、節点が 11 個から ${f(NODES.solid)} 個に増えました。`],
    },
  },
  {
    q: '機械の脚が、上の板の端に載る。板が曲がって壊れないかを知りたい。',
    spot: '見たい所: 上の板の付け根',
    out: { shell: `板の付け根 約 ${f(Math.round(rootAt(100) / 10) * 10)} N/mm²`, solid: '板の付け根 約 720 N/mm²' },
    ok: 'shell',
    say: {
      beam: ['答えが出ません', '梁の要素は「断面の形は変わらない」と決めつけています。板の曲がりは、何度解いても、どれだけ細かく切っても出ません。85 N/mm² のままで、一見もちそうに見えるのが怖い所です。'],
      shell: ['これで足ります', `板の付け根に約 ${f(Math.round(rootAt(100) / 10) * 10)} N/mm² が出ました。降伏する 235 を大きく超えるので、このままではもちません。脚の下に補強の板を入れる、という判断ができます。`],
      solid: ['出ますが、重すぎます', 'ソリッドでも、降伏する 235 を大きく超えると分かります。ただし、薄い板の曲がりを正しく出すには、厚さの中を何層にも切る必要があり、節点が大きく増えます。'],
    },
  },
  {
    q: '桁と柱の溶接のすみで、板の厚さの中の応力の変わり方を知りたい。',
    spot: '見たい所: 溶接のすみ',
    out: { solid: '厚さの中にも節点がある' },
    ok: 'solid',
    say: {
      beam: ['答えが出ません', '梁の要素が出すのは、断面全体の曲げだけです。溶接のすみは、線の端の1点にまとまっています。'],
      shell: ['答えが出ません', 'シェルは「厚さの中は、まっすぐ変わる」と決めつけています。すみで急に大きくなる形は、決めつけの中に隠れます。板そのものの応力までなら、シェルで足ります。'],
      solid: ['これが要ります', '厚さの中も節点で切るので、すみの変わり方が出ます。ただし、この図の粗さではまだ足りません。溶接の形まで作り、すみだけを細かく切ります。桁全体は梁かシェルで解き、すみだけをソリッドにするのがふつうです。'],
    },
  },
];

const COND = [
  'H-600×300×12×20、両端は断面ごと固定。たわみは 120 倍に誇張',
  '桁の 60 cm 分。下げる量は 650 倍に誇張',
  '板の厚さは 2 倍に描く。曲がり方は模式図',
  '桁を真ん中で切った断面。変形は 40 倍に誇張、板の厚さは 2 倍に描く',
  'たわみは 60 倍に誇張。赤い輪 = 見たい所。色が濃いほど応力が大きい',
];
const ASKED: Question<Kind>[] = QUIZ.map(({ q, ok, say }) => ({ q, ok, opts: (['beam', 'shell', 'solid'] as const).map((k) => ({ k, label: SHORT[k], say: [`${NAME[k]}: ${say[k][0]}`, nb(say[k][1])] })) }));
const DEF: PickDef = { id: 'elem', name: 'どの要素で解くか', heads: HEADS, cond: COND };


export default function Pick({ step }: { step: number }) {
  const fig = usePick(DEF, step, (c) => new PickShow(c), PICK0);
  const { v, set, ask } = fig;
  const [ans, setAns] = useState<Record<number, Kind>>({});
  useEffect(() => setAns({}), [step]);
  const done = fig.useDone(step === 1 ? v.p >= 0.98 : step === 2 ? v.d >= D_MAX * 0.95 : step === 3 ? v.w >= 0.9 : step === 4 ? v.e >= E_MAX * 0.95 : Object.keys(ans).length === QUIZ.length);
  const T = ({ k, children }: { k: string; children?: ReactNode }) => <Term word={WORD[k]} ask={ask}>{children ?? k}</Term>;

  const grips: Record<number, GripDef> = {
    1: { vertical: true, label: '荷重', text: `${f(PK * v.p)} kN`, t: v.p, hintText: '上へ伸ばす', onMove: (p) => set({ p }) },
    2: { vertical: true, label: '右の端を下げた量', text: `${f(v.d, 2)} mm`, t: v.d / D_MAX, hintText: 'つかんで下げる', onMove: (t) => set({ d: t * D_MAX }) },
    3: { vertical: true, label: '板の端', text: `${f(v.w * 100)}% 下げた`, t: v.w, hintText: '板の端を下げる', onMove: (w) => set({ w }) },
    4: { label: '脚の位置', text: `真ん中から ${f(v.e)} mm`, t: (v.e - 10) / (E_MAX - 10), hintText: '外へ動かす', onMove: (t) => set({ e: 10 + t * (E_MAX - 10) }) },
  };
  const s2 = slip(v.d);
  const root = rootAt(v.e);

  const tags = [
    <>
      <Label id="na" dx={52}>梁の要素で解く</Label>
      <Label id="nb" dx={60}>シェルの要素で解く</Label>
      <Mark id="P" h={hLoad} ask={ask} dx={68}>{f(PK * v.p)} kN</Mark>
      <Mark id="va" h={hBeam(v.p)} ask={ask} tone="ink" big dy={24}>{f(BEAM.bend * v.p, 1)} mm</Mark>
      <Mark id="vb" h={hShell(v.p)} ask={ask} tone="ink" big dy={24}>{f(shell(0).mid * v.p, 1)} mm</Mark>
    </>,
    <>
      <Label id="na">梁の要素</Label>
      <Label id="nb">シェルの要素</Label>
      <Mark id="fa" h={hForce('beam', v.d)} ask={ask} tone="yield" big>要る力 {f(s2.beam / 1000)} kN</Mark>
      <Mark id="fb" h={hForce('real', v.d)} ask={ask} tone="comp" big>要る力 {f(s2.real / 1000)} kN</Mark>
      {v.d > 0.1 && <Label id="ra" dx={0} dy={-46} tone="yield">直角のまま</Label>}
      {v.d > 0.1 && <Label id="rb" dx={0} dy={-46} tone="comp">直角でなくなる</Label>}
    </>,
    <>
      <Label id="na">梁</Label>
      <Label id="nb">シェル</Label>
      <Label id="nc">ソリッド</Label>
      {v.w > 0.25 && <Label id="none" dx={0} dy={26} tone="yield">節点がない</Label>}
    </>,
    <>
      <Label id="na">梁の答え</Label>
      <Label id="nb">シェルの答え</Label>
      <Mark id="sa" h={hSigma} ask={ask} tone="ink" big>応力 {f(BEAM.sigma)}</Mark>
      <Mark id="sb" h={hRoot(v.e)} ask={ask} tone={root > YIELD ? 'yield' : 'tens'} big dx={56} dy={34}>板の付け根 {f(root)}</Mark>
    </>,
    <Label id="spot" tone={v.kind && !QUIZ[v.q].out[v.kind] ? 'ink' : 'yield'} dy={v.q === 0 ? 14 : 0}>{v.kind ? QUIZ[v.q].out[v.kind] ?? 'この要素では、答えなし' : QUIZ[v.q].spot}</Label>,
  ][step - 1];

  const body = [
    <>
      <P>「はじめて」と同じ桁です。上は<T k="梁の要素" />、下は<T k="シェル">シェルの要素</T>で解きます。<T k="要素" />の種類のほかは、大きさも支え方も荷重も同じです。</P>
      <P>荷重の矢印をつかんで、450 kN まで伸ばしてください。</P>
      <After done={done}>
        <P><Key text={nb(`梁の要素では 2.1 mm、シェルの要素では 3.3 mm。「1.6 倍」も違います。`)} /></P>
        <P>計算の間違いではありません。違うのは、解く前に人が選んだ「要素の種類」だけです。種類で答えが変わる理由を、次で確かめます。</P>
      </After>
    </>,
    <>
      <P>桁を 60 cm だけ切り出しました。ソフトが求めるのは、紫の点(<T k="節点" />)の動きだけです。<Key text="点と点の間がどんな形で動くかは、要素の種類ごとに「先に決めつけて」あります。" /></P>
      <P>右の端をつかんで、傾けずに下げてください。左の梁も、同じだけ下がります。</P>
      <Bars rows={[['梁の要素', s2.beam / slope.beam, `${f(s2.beam / 1000)} kN`, 'bg-yield'], ['シェルの要素', s2.real / slope.beam, `${f(s2.real / 1000)} kN`, 'bg-comp']]} title="下げるのに要る力" />
      <After done={done}>
        <P><Key text="梁の要素は、「断面は軸に直角のまま」と決めつけています。" />直角を守って下がるには、S の字に無理に曲げるしかありません。だから 16 倍の力が要ります。つまり、実物より硬い桁になります。</P>
        <P>シェルは板の角ごとに節点があるので、直角がくずれて、トランプの束のように<T k="ずれ">ずれる</T>ことができます。</P>
        <P>450 kN を載せた桁では、この 1 切れが約 0.25 mm ずれます。端から真ん中まで 5 切れで約 1.3 mm。<Key text={nb('「2.1 と 3.3 の差」は、ほぼこのずれです。')} /></P>
      </After>
    </>,
    <>
      <P>同じ桁を、3つの要素で作って並べました。紫の点が節点です。</P>
      <P>シェルの、上の板(<T k="フランジ" />)の端をつかんで下げてください。3つとも、同じ所を同じ力の向きに押します。</P>
      <After done={done}>
        <P><Key text="梁の要素だけ、「何も起きません」。" />板の端に節点がないからです。シェルとソリッドは、そこに節点があるので板が曲がります。</P>
        <P><Key text="「節点のない所の動きは、答えに出てこない」。" />これが、要素を選ぶときの全部のもとになります。表で、3つを比べます。</P>
      </After>
    </>,
    <>
      <P>桁を真ん中で切って、切り口を見ています。同じ機械が、2列の脚で載っています。</P>
      <P>右の脚をつかんで、外へ動かしてください。左の桁の脚も、同じだけ動きます。</P>
      <Bars rows={[['梁: いちばん大きい応力', BEAM.sigma / 900, f(BEAM.sigma), 'bg-comp'], ['シェル: 板の付け根', root / 900, f(root), root > YIELD ? 'bg-yield' : 'bg-tens']]} title="応力(N/mm²)" limit={[YIELD / 900, `降伏 ${YIELD}`]} />
      <After done={done}>
        <P>左の答えは、脚をどこに置いても 85 のままです。「断面の形は変わらない」と決めつけたので、板の曲がりは計算の外にあります。</P>
        <P>右では、板の付け根が<T k="降伏" />する値を大きく超えました。<Key text="梁の答えだけを見ると、「こわれない」と読み違えます。" /></P>
        <Rule>見たいことが、その要素の決めつけの中に入っていないか。入っていたら、何度解いても出てきません。入っていない要素のうち、いちばん軽いものを選びます。</Rule>
      </After>
    </>,
    <Choose quiz={ASKED} lead="どの要素で解きますか。選ぶと、その要素の答えが図に出ます。" q={v.q} ans={ans} onPick={(kind) => { setAns((o) => ({ ...o, [v.q]: kind })); set({ kind }); }} onNext={(q) => set({ q, kind: ans[q] ?? null })} />,
  ][step - 1];

  return (
    <Frame def={DEF} step={step} done={done} fig={fig} tags={tags} grip={grips[step]} report={<Report ask={ask} />}
      table={step === 3 ? { wide: <Compare ask={ask} />, narrow: <Compare ask={ask} cards />, wait: '板の端を下げると、ここに3つを比べる表が出ます。' } : undefined}>
      {body}
    </Frame>
  );
}

/** 段3 の比べる表。列は、図の並びと同じ */
function Compare({ ask, cards = false }: { ask: (h: How) => void; cards?: boolean }) {
  const n = (h: How, t: string) => <button onClick={() => ask(h)} className="num border-b border-dotted border-current font-bold">{t}</button>;
  const hs = how(`ソリッドの要素 ${SOLID_MID} mm`, [['解き方', `立体のまま、板の厚さを 2 層に切って解いた値(節点 ${f(NODES.solid)} 個)`], ['シェルと比べる', `シェルの ${f(shell(0).mid, 2)} mm とほぼ同じ`]]);
  const rows: [string, ReactNode, ReactNode, ReactNode][] = [
    ['形', '線。断面は数字で持つ', '面。厚さは数字で持つ', '立体のまま'],
    ['決めつけていること', '断面の形は変わらず、平らなまま動く', '板の厚さの中は、まっすぐ変わる', '要素1つの中だけ、決まった形で動く'],
    ['出る答え', 'たわみ、断面全体の曲げと応力', '梁で出る答えと、板ごとの応力と曲がり', 'シェルで出る答えと、厚さの中や溶接のすみ'],
    ['出ない答え', '板の曲がり、接合部の細かい応力', '厚さの中の急な変わり方', 'ほぼないが、細かく切らないと正しく出ない'],
    ['この桁のたわみ', <>{n(hBeam(1), '2.1 mm')}<span className="block text-[13px] text-ink-dim">ずれも入れる種類なら {f(BEAM.bend + BEAM.shear, 1)}</span></>, n(hShell(1), '3.3 mm'), n(hs, '3.3 mm')],
    ['節点の数', n(hNodes('beam'), '11'), n(hNodes('shell'), f(NODES.shell)), n(hNodes('solid'), f(NODES.solid))],
  ];
  return <Table names={Object.values(NAME)} short={Object.values(SHORT)} rows={rows} hot={1} cards={cards} />;
}

function Report({ ask }: { ask: (h: How) => void }) {
  return (
    <Asks title="報告書で要素の種類を見たら、3つ聞く" items={[
      ['この解析で、何を知りたかったのか。', 'たわみなのか、板の曲がりなのか、溶接のすみなのか。'],
      ['それは、選んだ要素で出る答えか。', '梁の要素の報告書に、板の曲がりの心配は書かれていません。書かれていないことに気づくのは、読む側の仕事です。'],
      ['出ない分は、どうやって確かめたか。', '手計算、別の細かい模型、補強など。'],
    ]}>
      <Fold title="計算の確かめと、入れていないこと">
        <ul className="list-disc space-y-2 pl-5">
          <li>シェルとソリッドは、このページの中で本当に解いています。真ん中の下がりは、シェル {f(shell(0).mid, 2)} mm、ソリッド {SOLID_MID} mm。要素の大きさを半分にしても、変わりは 0.01 mm 以内です。</li>
          <li>手計算の {f(BEAM.bend + BEAM.shear, 2)} mm(曲がる分 + ずれる分)との差は約 3% です。</li>
          <li>板の付け根の応力は、シェルとソリッドで違います。脚がウェブの真ん中から 25〜100 mm なら 1〜3 割。10 mm では 65 と 11 で、大きく違います。シェルはウェブの厚さを形で持たないので、付け根のすぐ近くは正しく出ません。</li>
          <li>固定した端のすみの応力は、要素を細かくすると増え続ける所なので、図の値を設計に使えません。</li>
        </ul>
        <p className="font-bold">入れていないこと: 桁の自重、降伏、溶接で残る応力、板の座屈。</p>
        <button onClick={() => ask(hShell(1))} className="border-b border-dotted border-comp font-bold text-comp">シェルの 3.3 mm の求め方</button>
      </Fold>
    </Asks>
  );
}
