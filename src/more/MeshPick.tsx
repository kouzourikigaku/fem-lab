import { useEffect, useState, type ReactNode } from 'react';
import type { How } from '../ui/fig.tsx';
import { Key } from '../ui/Story.tsx';
import { CORNER, POWER, corner } from './calc-fem.ts';
import { BEAM, GIRDER, shell } from './calc-girder.ts';
import { BENT, FINE, NXS, ROUND, ROUND_32, ROUND_64, TRUE_MID, bent, enough, girder, type Order } from './calc-mesh.ts';
import { KINDS, MESH0, MeshShow, Q1, type Pickd } from './MeshShow.ts';
import { After, Asks, Bars, Choose, Frame, P, Rule, Table, Term, usePick, type PickDef, type Question } from './PickFrame.tsx';
import { Fold, nb } from './parts.tsx';
import { Label, Mark, fmt as f, given, how, type GripDef } from './Topic.tsx';

/** 選択肢の題「どのくらい細かく切るか」。細かさと、1次・2次の要素 */
const DEF: PickDef = {
  id: 'mesh',
  name: 'どのくらい細かく切るか',
  heads: ['切る数を増やすと、答えが変わる', '1次の要素は、まっすぐなまま', '曲がれる要素なら、少なくて済む', '細かくすれば、必ず落ち着くか', '自分で選ぶ'],
  cond: [
    'H-600×300×12×20、両端固定、真ん中に 450 kN。たわみは 120 倍に誇張。点線 = 初めの粗い答え',
    '桁の 1.5 m 分。傾きは 300 倍に誇張。青い線 = 本当の曲がり方',
    'たわみは 120 倍に誇張。青い線 = 細かく切った答え',
    '幅が急に変わる板の、隅のまわりだけを描く(上半分)。色が赤いほど応力が大きい',
    '桁のたわみは 120 倍に誇張。板は、色が赤いほど応力が大きい',
  ],
};
const WORD: Record<string, [string, string]> = {
  要素: ['要素', '物を小さく切った1つ1つ。ここでは、桁を横から見た面を、四角に切っています。'],
  節点: ['節点', '要素の角などにある点。ソフトが求めるのは、この点の動きです。点の間の動きは、要素ごとの決まった形でつなぎます。'],
  '1次': ['1次の要素', '角にだけ節点がある要素。角と角の間は、まっすぐな線でつなぎます。'],
  '2次': ['2次の要素', '辺の真ん中にも節点がある要素。辺が曲線になれます。'],
  改良: ['改良した1次の要素', '節点は角だけのまま、要素の中に「曲がり」を1つ足したもの。非適合モード、拡張ひずみなどの名前で、多くのソフトに入っています。'],
  ずれ: ['ずれ(せん断変形)', '四角の直角がくずれて、ひし形のようになる動き。'],
};
const NAME: Record<Order, string> = { q4: '1次', q6: '改良した1次', q8: '2次' };
const pct = (x: number) => `${f((x / TRUE_MID) * 100)}%`;

const hLoad = given(`荷重 ${GIRDER.P / 1000} kN`, 'はじめて と同じ機械の重さ。真ん中の長さ 300 mm に載せる');
const hMid = (nx: number, o: Order) => {
  const s = girder(nx, o);
  return how(`真ん中の下がり ${f(s.mid, 2)} mm`, [
    ['解き方', `桁を横から見た面を、片側 ${nx} 個、立った板の高さを ${s.ny} 個に切り、${NAME[o]}の要素で解いた値(節点 ${f(s.nodes)} 個)`],
    ['比べる値', `細かく切ると ${f(TRUE_MID, 2)} mm。いまは、その ${pct(s.mid)}`],
  ]);
};
const hBend = (n: number, o: Order) => {
  const s = bent(n, o);
  return how(`曲げるのに要る力は ${f(s.reaction / BENT, 2)} 倍`, [
    ['手計算', `鋼の硬さ × 断面の曲がりにくさ × 傾きの合計 ÷ 長さ = 205,000 × 11.85 × 10⁸ × 0.002 ÷ 1,500 = ${f(BENT / 1e6)} kN·m`],
    [`${NAME[o]}の要素 ${n} 個`, `要素で解くと ${f(s.reaction / 1e6)} kN·m。${f(s.reaction / 1e6)} ÷ ${f(BENT / 1e6)} = ${f(s.reaction / BENT, 2)}`],
  ], '長さ 1.5 m の桁の両端を、平らなまま 1,000 分の 1 ずつ傾けたときの値です。');
};
const hRound = (h: number) => how(`丸い隅の応力は、平均の ${f(ROUND[h][1], 2)} 倍`, [['1 とするもの', '細い方の、力 ÷ 面積'], ['いま', `半径 20 mm の丸みを ${ROUND[h][0]} 個の要素で切って解いた値`], ...(h ? [['前の段から', `${f(ROUND[h - 1][1], 2)} → ${f(ROUND[h][1], 2)}(+${f((ROUND[h][1] / ROUND[h - 1][1] - 1) * 100)}%)`] as [string, string]] : [])]);
const hSharp = (h: number) => how(`直角の隅の応力は、平均の ${f(CORNER[h][1], 2)} 倍`, [['1 とするもの', '細い方の、力 ÷ 面積'], ['いま', `隅のまわりを ${f(CORNER[h][0], 2)} mm の要素で解いた値`], ['理論', `要素を半分にするたびに、約 ${f(2 ** POWER, 2)} 倍になり続ける`]], '直角の隅の応力には、決まった値がありません。画面の値は、要素の大きさが決めたものです。');

// ---------- 段5
const q1 = (k: Pickd) => girder(...Q1[k]);
const QUIZ: Question<Pickd>[] = [
  {
    q: '桁のたわみを、3% くらいの正しさで知りたい。',
    ok: 'y',
    opts: [
      { k: 'x', label: '1次で粗く', say: ['小さく出ます', nb(`${f(q1('x').mid, 2)} mm。正しい値の ${pct(q1('x').mid)} しか出ません。桁を実物より硬く見積もるので、「たわみは小さい、問題なし」と読み違えます。危ない側の間違いです。`)] },
      { k: 'y', label: '2次で粗く', say: ['これで足ります', nb(`${f(q1('y').mid, 2)} mm(${pct(q1('y').mid)})。片側 4 個、節点 ${q1('y').nodes} 個で足ります。桁の曲がり方は、なめらかな曲線です。曲がれる要素なら、数個でなぞれます。`)] },
      { k: 'z', label: '1次で細かく', say: ['出ますが、重すぎます', nb(`${f(q1('z').mid, 2)} mm(${pct(q1('z').mid)})。正しい値ですが、節点は ${f(q1('z').nodes)} 個。同じ正しさに、2次の粗い切り方の約 ${f(q1('z').nodes / q1('y').nodes)} 倍の節点を使っています。`)] },
    ],
  },
  {
    q: '半径 20 mm の丸い隅で、いちばん大きい応力を知りたい。',
    ok: 'y',
    opts: [
      { k: 'x', label: 'どこも粗く', say: ['小さく出ます', nb(`平均の ${f(ROUND[0][1], 2)} 倍。細かく切った答えの ${f(ROUND[3][1], 2)} 倍より、約 20% 小さい値です。隅で急に大きくなる形を、大きな要素ではなぞれません。`)] },
      { k: 'y', label: '隅だけ細かく', say: ['これで足ります', nb(`平均の ${f(ROUND[2][1], 2)} 倍。さらに半分に切っても +${f((ROUND[3][1] / ROUND[2][1] - 1) * 100)}% しか変わらないので、使える値です。応力が急に変わる所だけ細かく、ほかは粗くします。`)] },
      { k: 'z', label: 'どこも細かく', say: ['出ますが、重すぎます', nb(`答えは同じです。隅から遠い所は応力がゆるやかなので、細かくしても答えは良くなりません。節点は約 ${f(Math.round(FINE / 1000) * 1000)} 個。隅だけなら約 370 個で済みます。`)] },
    ],
  },
  {
    q: '報告書に「直角の隅の応力が 256 N/mm² で、降伏する 235 を超えた」とある。どう頼む?',
    ok: 'y',
    opts: [
      { k: 'x', label: 'もっと細かく切る', say: ['決まりません', nb(`要素を半分にすると約 ${f(corner(3.125) * 100)}、さらに半分で約 ${f(corner(1.5625) * 100)} N/mm²。細かくするほど増えるので、「正しい最大値」には、いつまでも着きません。`)] },
      { k: 'y', label: '隅の丸みを形に入れる', say: ['これが要ります', nb('実物の隅には、溶接や切り出しの丸みがあります。それを形に入れて細かく切れば、値は落ち着きます。半径 20 mm なら約 249 N/mm²。溶接の部分なら、隅から少し離れた決まった位置の応力で確かめる方法もあります。')] },
      { k: 'z', label: '粗く切り直す', say: ['数字が小さくなるだけです', nb('50 mm の要素なら 112 N/mm² と出ます。物は何も変わっていません。要素の大きさで合格にも不合格にもできる値は、判断に使えません。')] },
    ],
  },
];
/** 図の中の答えの札 */
const OUT: Record<Pickd, string>[] = [
  { x: `${f(q1('x').mid, 2)} mm(${pct(q1('x').mid)})`, y: `${f(q1('y').mid, 2)} mm(${pct(q1('y').mid)})`, z: `${f(q1('z').mid, 2)} mm(${pct(q1('z').mid)})` },
  { x: `${f(ROUND[0][1], 2)} 倍`, y: `${f(ROUND[2][1], 2)} 倍`, z: `${f(ROUND[3][1], 2)} 倍` },
  { x: '256 → 351 → …', y: '約 249 で落ち着く', z: '112' },
];
const SPOT = ['見たい所: たわみ', '見たい所: 丸い隅', '256 N/mm²'];

/** 試した切り方と、出た答えの記録。まだ試していない段は描かない */
/** more = まだ先の段(lines の y の残り)を、点線で足す */
function Trend({ title, ticks, end, max, goal, goalName, lines, at, more = false }: { title: string; ticks: string[]; end: [string, string]; max: number; goal?: number; goalName?: string; lines: { name: string; color: string; y: number[] }[]; at: number; more?: boolean }) {
  const [seen, setSeen] = useState([at]);
  useEffect(() => setSeen((o) => (o.includes(at) ? o : [...o, at].sort((a, b) => a - b))), [at]);
  const [w, h] = [340, 168];
  const X = (i: number) => 26 + (i / (ticks.length - 1)) * (w - 116);
  const Y = (v: number) => h - 38 - (v / max) * (h - 52);
  const last = more ? ticks.length - 1 : seen[seen.length - 1];
  // 右の名前が重ならないように、下から順に押し上げる
  const tags = lines.map((l) => ({ ...l, ty: Y(l.y[last]) })).sort((a, b) => b.ty - a.ty);
  tags.forEach((t, i) => i && (t.ty = Math.min(t.ty, tags[i - 1].ty - 16)));
  return (
    <div className="rounded-xl border border-studio-600 bg-white px-3 py-2.5">
      <p className="text-[13px] font-bold text-ink-dim">{title}</p>
      <svg viewBox={`0 0 ${w} ${h}`} className="block w-full max-w-[400px]" role="img" aria-label={`${title}。${lines.map((l) => `${l.name} ${f(l.y[at], 2)}`).join('、')}`}>
        <line x1={18} x2={w - 84} y1={Y(0)} y2={Y(0)} stroke="#94a3b8" />
        {goal !== undefined && (
          <g>
            <line x1={18} x2={w - 84} y1={Y(goal)} y2={Y(goal)} stroke="#0b6bbf" strokeDasharray="5 4" />
            <text x={20} y={Y(goal) - 5} fontSize={12.5} fill="#0b6bbf">{goalName}</text>
          </g>
        )}
        {ticks.map((t, i) => <text key={t} x={X(i)} y={h - 22} textAnchor="middle" fontSize={13} fontWeight={i === at ? 700 : 400} fill={i === at ? '#1e293b' : '#55637b'}>{t}</text>)}
        <text x={18} y={h - 5} fontSize={12.5} fill="#55637b">{end[0]}</text>
        <text x={w - 84} y={h - 5} textAnchor="end" fontSize={12.5} fill="#55637b">{end[1]}</text>
        {lines.map((l) => (
          <g key={l.name}>
            <polyline points={seen.map((i) => `${X(i)},${Y(l.y[i])}`).join(' ')} fill="none" stroke={l.color} strokeWidth={2.5} />
            {more && <polyline points={l.y.map((y, i) => [i, y]).slice(3).map(([i, y]) => `${X(i)},${Y(y)}`).join(' ')} fill="none" stroke={l.color} strokeWidth={2} strokeDasharray="4 4" />}
            {seen.map((i) => <circle key={i} cx={X(i)} cy={Y(l.y[i])} r={i === at ? 5.5 : 3.5} fill={l.color} />)}
          </g>
        ))}
        {tags.map((l) => <text key={l.name} x={X(last) + 10} y={l.ty + 4.5} fontSize={13} fontWeight={700} fill={l.color}>{l.name}</text>)}
      </svg>
    </div>
  );
}
const COLOR: Record<Order, string> = { q4: '#c2410c', q6: '#6d28d9', q8: '#0f766e' };
const step3 = (t: number) => Math.max(0, Math.min(3, Math.round(Math.log2(1 / Math.max(0.05, 1 - t)))));

export default function MeshPick({ step }: { step: number }) {
  const fig = usePick(DEF, step, (c) => new MeshShow(c), MESH0);
  const { v, set, ask } = fig;
  const [ans, setAns] = useState<Record<number, Pickd>>({});
  useEffect(() => setAns({}), [step]);
  const done = fig.useDone(step === 1 || step === 3 ? v.c >= 3 : step === 2 ? v.b >= 0.95 : step === 4 ? v.h >= 3 : Object.keys(ans).length === QUIZ.length);
  const T = ({ k, children }: { k: string; children?: ReactNode }) => <Term word={WORD[k]} ask={ask}>{children ?? k}</Term>;
  const nx = NXS[v.c];
  const parts = [1, 2, 4, 8][v.n];
  const [ra, rb] = [bent(parts, 'q4').reaction / BENT, bent(1, 'q8').reaction / BENT];

  const cutGrip: GripDef = {
    label: '切れ目の位置',
    text: `片側を ${nx} 個に切る`,
    t: 1 - 2 / nx,
    hintText: '切れ目を左へ',
    onMove: (t) => set({ c: step3(t) }),
    onStep: (d) => set({ c: Math.max(0, Math.min(3, v.c + d)) }),
  };
  const grips: Record<number, GripDef> = {
    1: cutGrip,
    2: { label: '端の傾き', text: `${f(v.b * 100)}% 傾けた`, t: v.b, hintText: '左へ傾ける', onMove: (b) => set({ b }) },
    3: cutGrip,
    4: {
      label: '隅の要素の大きさ',
      text: `${f(50 / 2 ** v.h, 2)} mm`,
      t: 1 - 1 / 2 ** v.h,
      hintText: '隅へ寄せる',
      onMove: (t) => set({ h: step3(t) }),
      onStep: (d) => set({ h: Math.max(0, Math.min(3, v.h + d)) }),
    },
  };

  const tags = [
    <>
      <Mark id="P" h={hLoad} ask={ask} dx={58}>{GIRDER.P / 1000} kN</Mark>
      <Mark id="v" h={hMid(nx, 'q4')} ask={ask} big dy={26}>{f(girder(nx, 'q4').mid, 2)} mm</Mark>
    </>,
    <>
      <Label id="na">1次の要素 {parts} 個</Label>
      <Label id="nb">2次の要素 1 個</Label>
      {v.b > 0.05 && <Mark id="fa" h={hBend(parts, 'q4')} ask={ask} tone="yield" big>要る力 {f(ra, 2)} 倍</Mark>}
      {v.b > 0.05 && <Mark id="fb" h={hBend(1, 'q8')} ask={ask} tone="comp" big>要る力 {f(rb, 2)} 倍</Mark>}
      {v.b > 0.4 && <Label id="ra" dx={62} dy={-20} tone="yield">{v.n ? '直角に近づく' : '直角がくずれる'}</Label>}
      {v.b > 0.4 && <Label id="rb" dx={56} dy={-20} tone="comp">直角のまま</Label>}
    </>,
    <>
      {KINDS.map((o, i) => <Label key={o} id={`n${i}`}>{NAME[o]}</Label>)}
      {KINDS.map((o, i) => <Mark key={o} id={`v${i}`} h={hMid(nx, o)} ask={ask}>{f(girder(nx, o).mid, 2)} mm({pct(girder(nx, o).mid)})</Mark>)}
    </>,
    <>
      <Label id="na">丸い隅(半径 20 mm)</Label>
      <Label id="nb">直角の隅</Label>
      <Mark id="va" h={hRound(v.h)} ask={ask} tone="comp" big>{f(ROUND[v.h][1], 2)} 倍</Mark>
      <Mark id="vb" h={hSharp(v.h)} ask={ask} tone="yield" big>{f(CORNER[v.h][1], 2)} 倍</Mark>
    </>,
    <Label id="spot" tone="yield" dx={v.q ? 18 : 0}>{v.a ? OUT[v.q][v.a] : SPOT[v.q]}</Label>,
  ][step - 1];

  const body = [
    <>
      <P>前の題と同じ桁です。横から見た面を、四角い<T k="要素" />に切って解きます。いまは片側 2 個です。荷重は、初めから 450 kN 載せてあります。</P>
      <P>紫の切れ目をつかんで、左へ寄せてください。寄せるほど、桁全体が細かく切れます。</P>
      <Trend key="1" title="真ん中の下がり(mm)" ticks={NXS.map(String)} end={['粗い', '片側の切る数']} max={3.6} at={v.c} lines={[{ name: `${f(girder(nx, 'q4').mid, 2)}`, color: COLOR.q4, y: NXS.map((n) => girder(n, 'q4').mid) }]} />
      <After done={done}>
        <P><Key text={nb(`桁も荷重も同じなのに、1.24 mm が 3.14 mm になりました。「粗く切ると、たわみは小さく出ます」。`)} /></P>
        <P>粗い答えは、桁を実物より硬く見積もっています。たわみの確認では、危ない側の間違いです。切る数だけで、なぜ硬くなるのでしょうか。1つの要素に寄って確かめます。</P>
      </After>
    </>,
    <>
      <P>段1で、いちばん粗く切ったときの要素1つ分、1.5 m です。上の<T k="1次">1次の要素</T>は、<T k="節点" />が角だけ。下の<T k="2次">2次の要素</T>は、辺の真ん中にもあります。</P>
      <P>上の右端の板をつかんで、左へ傾けてください。4つの端が、同じだけ傾きます。</P>
      {done && (
        <div className="telop rounded-xl border-2 border-gold bg-white px-3 py-2.5">
          <p className="text-[14px] font-bold text-gold">上の要素を切ってみる</p>
          <div className="mt-1.5 grid grid-cols-4 gap-2">
            {[1, 2, 4, 8].map((n, i) => <button key={n} data-split={n} aria-pressed={v.n === i} onClick={() => set({ n: i, b: Math.max(v.b, 1) })} className={`num h-11 rounded-lg border text-[15px] font-bold ${v.n === i ? 'border-gold bg-gold text-white' : 'border-studio-600 bg-white text-ink'}`}>{n} 個</button>)}
          </div>
        </div>
      )}
      <Bars rows={[[`1次の要素 ${parts} 個`, v.b > 0.05 ? (ra * v.b) / 2.2 : 0, v.b > 0.05 ? `${f(ra, 2)} 倍` : '0', 'bg-yield'], ['2次の要素 1 個', v.b > 0.05 ? (rb * v.b) / 2.2 : 0, v.b > 0.05 ? `${f(rb, 2)} 倍` : '0', 'bg-comp']]} title="曲げるのに要る力(手計算 = 1)" />
      <After done={done}>
        <P><Key text="1次の要素は、「点と点の間は、まっすぐ」と決めつけています。" />端を傾けても、上下の辺は曲がれません。真ん中も下がれません。かわりに四角の直角がくずれます。</P>
        <P>これは、実物の曲げでは起きない<T k="ずれ" />です。ソフトはその分も力が要ると数えるので、<Key text={nb('「2.15 倍」硬い桁になります。')} />2次の要素は辺が曲がれるので、1つで手計算と同じ答えです。</P>
        <P>上のボタンで、1次の要素を切ってみてください。短いまっすぐな線をつないで、青い曲線に近づきます。<Key text="「細かく切る」とは、決めつけを1つずつ小さくすることです。" /></P>
      </After>
    </>,
    <>
      <P>同じ桁を、3種類の要素で解きます。真ん中の<T k="改良">改良した1次</T>は、節点は角だけのまま、要素の中に曲がりを足したものです。</P>
      <P>紫の切れ目を左へ寄せてください。3つとも、同じ数に切れます。</P>
      <Trend key="2" title="真ん中の下がり(mm)" ticks={NXS.map(String)} end={['粗い', '片側の切る数']} max={3.9} goal={TRUE_MID} goalName={`細かく切った答え ${f(TRUE_MID, 2)}`} at={v.c} lines={KINDS.map((o) => ({ name: NAME[o], color: COLOR[o], y: NXS.map((n) => girder(n, o).mid) }))} />
      <After done={done}>
        <P><Key text="行き着く答えは、「どれも同じ」です。" />違うのは、着くまでに要る数です。2次は片側 4 個で足り、1次は {enough('q4').nx} 個要ります。</P>
        <P>ソフトの画面では、どれも「四角の要素」としか見えないことがあります。粗い切り方の報告書では、どの種類かで答えの信用が変わります。</P>
      </After>
    </>,
    <>
      <P>幅が急に変わる板を、左右に引いています。桁につなぐ板の端などにある形です。左は隅が丸く、右は直角です。</P>
      <P>右の隅の、要素の角をつかんで、隅へ寄せてください。両方の隅が、半分ずつ細かくなります。</P>
      <Trend key="3" title="隅の応力(細い方の平均の何倍か)" ticks={['50', '25', '12', '6', '3', '1.5']} end={['粗い', '隅の要素の大きさ(mm)']} max={5.2} at={v.h} more={done} lines={[{ name: '丸い隅', color: '#0b6bbf', y: [...ROUND.map((x) => x[1]), ROUND_32, ROUND_64] }, { name: '直角の隅', color: '#be123c', y: [...CORNER.map((x) => x[1]), corner(3.125), corner(1.5625)] }]} />
      <After done={done}>
        <P>丸い隅は、最後の半分で +{f((ROUND[3][1] / ROUND[2][1] - 1) * 100)}%。落ち着いたので、使える値です。</P>
        <P><Key text="直角の隅は、半分にするたびに約 3 割ずつ増え、「落ち着きません」。" />グラフの点線は、さらに半分、また半分と切ったときの値です。角がとがった所の応力は、計算の上では限りなく大きくなるからです。出てくる数字は、要素の大きさが決めています。</P>
        <Rule>見たい場所の要素を半分に切って、もう一度解きます。答えがほとんど変わらなければ、その粗さで足ります。変わるなら、そこだけさらに細かくします。変わり続けるなら、その点の値は使いません。</Rule>
      </After>
    </>,
    <Choose quiz={QUIZ} lead="どうしますか。選ぶと、その答えが図に出ます。" q={v.q} ans={ans} onPick={(a) => { setAns((o) => ({ ...o, [v.q]: a })); set({ a }); }} onNext={(q) => set({ q, a: ans[q] ?? null })} />,
  ][step - 1];

  return (
    <Frame def={DEF} step={step} done={done} fig={fig} tags={tags} grip={grips[step]} report={<Report ask={ask} />}
      table={step === 3 ? { wide: <Compare ask={ask} />, narrow: <Compare ask={ask} cards />, wait: '切れ目を寄せきると、ここに3つを比べる表が出ます。' } : undefined}>
      {body}
    </Frame>
  );
}

function Compare({ ask, cards = false }: { ask: (h: How) => void; cards?: boolean }) {
  const e = KINDS.map(enough);
  const n = (i: number, t: string) => <button onClick={() => ask(hMid(e[i].nx, KINDS[i]))} className="num border-b border-dotted border-current font-bold">{t}</button>;
  const rows: [string, ReactNode, ReactNode, ReactNode][] = [
    ['節点の場所', '角だけ', '角だけ', '角と、辺の真ん中'],
    ['決めつけていること', '点の間は、まっすぐ', '辺はまっすぐ。中だけは曲がれる', '点の間は、ゆるい曲線'],
    ['粗く切ると', '実物より硬くなる', '曲げには強い。ゆがんだ形に切ると、硬くなる', '硬くなりにくい'],
    ['3% 以内に入る数', n(0, `片側 ${e[0].nx} 個`), n(1, `片側 ${e[1].nx} 個`), n(2, `片側 ${e[2].nx} 個`)],
    ['そのときの節点', `${e[0].nodes} 個`, `${e[1].nodes} 個`, `${e[2].nodes} 個`],
  ];
  return <Table names={KINDS.map((o) => `${NAME[o]}の要素`)} short={['1次', '改良', '2次']} rows={rows} hot={1} cards={cards} />;
}

function Report({ ask }: { ask: (h: How) => void }) {
  return (
    <Asks title="報告書で要素の切り方を見たら、3つ聞く" items={[
      ['細かさを変えて、答えを比べたか。', '「要素を半分にして、差が何 %」と書かれていれば、確かめた証拠です。「十分に細かい」という言葉だけでは分かりません。'],
      ['要素は1次か、2次か、改良した1次か。', '1次で、曲がる向きに1〜2個しか切っていないなら、たわみは小さく出ています。'],
      ['いちばん大きい応力は、どんな場所の値か。', '直角の隅や、1点に載せた荷重の真下なら、要素の大きさで変わる値です。'],
    ]}>
      <Fold title="計算の確かめと、入れていないこと">
        <ul className="list-disc space-y-2 pl-5">
          <li>桁も板も、このページの中で本当に解いています。桁は、横から見た面の模型です。上下の板は幅 300 mm、立った板は厚さ 12 mm の面として解きました。</li>
          <li>細かく切った答え {f(TRUE_MID, 2)} mm は、前の題のシェルの {f(shell(0).mid, 2)} mm、手計算(曲がる分 + ずれる分)の {f(BEAM.bend + BEAM.shear, 2)} mm と、4% 以内で合います。</li>
          <li>直角の隅の値は、要素を 50 mm から 6.25 mm まで、実際に解いた値です。その先(点線)は、理論の増え方で延ばしました。丸い隅の点線は、実際に解いた値です。</li>
          <li>三角形の1次の要素は、四角の1次よりさらに硬く出ます。ここでは扱っていません。</li>
        </ul>
        <p className="font-bold">入れていないこと: 桁の自重、降伏、溶接の形、要素のゆがみ。</p>
        <button onClick={() => ask(hMid(4, 'q8'))} className="border-b border-dotted border-comp font-bold text-comp">2次・片側 4 個の求め方</button>
      </Fold>
    </Asks>
  );
}
