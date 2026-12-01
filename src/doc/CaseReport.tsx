import { useState, type ReactNode } from 'react';
import { CHAPTERS, REVIEW_Q } from '../chapters.ts';
import { CASE, caseResult } from '../physics/case.ts';
import { PrioBadge } from '../ui/PrioBadge.tsx';
import { Callout, P, Section, Toc } from './ui.tsx';

/**
 * 補足「通しの事例」(節の id は cs…): 教材用の架空の解析の報告書1本。節ごとに「報告書の記載」と「レビューの視点」。
 * 各章の頭の帯から、その章で読む節へ飛ぶ。16章(レビュー演習)は、この報告書を通しで読む映像。
 * 数値は physics/case.ts(梁の式)の計算値。
 */

type Go = { onStage: (n: number, part?: number) => void };

const R0 = caseResult({ fixed: true, dead: false });
const RP = caseResult({ fixed: false, dead: false });
const R1 = caseResult({ fixed: false, dead: true });
const f0 = (x: number) => x.toFixed(0);
const f1 = (x: number) => x.toFixed(1);

/** 章 → 報告書の節(その章の知識で読む所) */
export const CASE_SEC: Record<number, string> = {
  1: 'cs-2',
  2: 'cs-3',
  3: 'cs-3',
  4: 'cs-4',
  5: 'cs-5',
  6: 'cs-6',
  7: 'cs-3',
  8: 'cs-8',
  9: 'cs-5',
  10: 'cs-3',
  11: 'cs-5',
  12: 'cs-4',
  13: 'cs-1',
  14: 'cs-7',
  15: 'cs-9',
};

type Kind = '指摘' | '良い点' | '確認';
interface Item {
  kind: Kind;
  /** レビューの問い(1〜4) */
  q: number;
  chs: number[];
  text: ReactNode;
}
interface Sec {
  id: string;
  no: string;
  title: string;
  /** 報告書の記載(担当者が書いた文) */
  doc: ReactNode;
  items: Item[];
}

export const SECS: Sec[] = [
  {
    id: 'cs-1',
    no: '§1',
    title: '目的',
    doc: <>既設の床を支える鋼の梁(H-600×300×12×20、スパン 6.0 m)の中央に、新しく機器(重さ {CASE.P} kN)を据え付ける。そのときに梁が安全であることを確認する。</>,
    items: [
      {
        kind: '指摘',
        q: 1,
        chs: [13, 1],
        text: '「安全」の中身(どの壊れ方を、どの限界で判断するか)が書かれていない。曲げの応力のほか、横倒れ座屈・荷重点のウェブの局部的な壊れ・端の接合部・たわみ(使用性)・機器の振動を並べ、どれを解析で扱い、どれを別の照査にするかを最初に決めてもらう。',
      },
    ],
  },
  {
    id: 'cs-2',
    no: '§2',
    title: '対象と荷重の流れ',
    doc: <>機器の重さは、梁の上フランジ → 梁 → 両端の接合(梁のウェブだけを柱のプレートにボルトで留めた接合)→ 柱へ流れる。</>,
    items: [
      { kind: '良い点', q: 2, chs: [1], text: '荷重の流れが書かれている。どこに力が集まるかを予想する土台になる。' },
      {
        kind: '確認',
        q: 2,
        chs: [4],
        text: 'ウェブだけをボルトで留めた接合は、梁の端の回転をほとんど止めない(ピンに近い)。§4 の支え(両端固定)と食い違っていないか。',
      },
    ],
  },
  {
    id: 'cs-3',
    no: '§3',
    title: '解析の方法',
    doc: <>シェル要素による線形静的解析(弾性・微小変位)。</>,
    items: [
      { kind: '良い点', q: 2, chs: [2, 7], text: '許容応力で照査する(降伏させない範囲を確かめる)目的なら、線形で足りることが多い。降伏の後の粘りを当てにするなら、材料の非線形が要る。' },
      { kind: '確認', q: 2, chs: [8], text: '形の非線形を入れていないので、横倒れ座屈は解析の答えに出てこない。座屈は別の照査で確かめる必要がある(§8)。' },
      { kind: '確認', q: 2, chs: [3], text: 'シェル要素は板の局部の座屈やウェブの局部も表せるが、それを見るには荷重のかけ方(§5)と非線形の設定が要る。線形のままなら、シェルにした利点は局部の応力の分布だけ。' },
      { kind: '確認', q: 3, chs: [10], text: '線形静的なので、荷重の刻み・反復・収束の話はない。非線形で解き直すなら、刻み方と収束の記録を出してもらう。' },
    ],
  },
  {
    id: 'cs-4',
    no: '§4',
    title: 'モデル',
    doc: (
      <>
        要素: 4節点のシェル要素、大きさ 50 mm。支え: 両端の端面の全節点を固定(移動と回転を止める)。材料: SS400 相当、E = 205,000 N/mm²、ν = 0.3、線形弾性。
      </>
    ),
    items: [
      {
        kind: '指摘',
        q: 2,
        chs: [4],
        text: (
          <>
            両端固定は、実物の接合(§2: ピンに近い)と合わない。真ん中の曲げは、固定なら PL/8 = {f1(R0.Mmax)} kN·m、ピンなら PL/4 = {f1(RP.Mmax)} kN·m で 2 倍違う。固定は危険側。ピン、または接合の回転の硬さの根拠を示して解き直してもらう。
          </>
        ),
      },
      { kind: '確認', q: 2, chs: [12], text: '既設の梁の腐食による板厚の減り(断面の欠け)を、現地で確かめたか。図面の寸法のままでよいかの根拠。' },
    ],
  },
  {
    id: 'cs-5',
    no: '§5',
    title: '荷重',
    doc: <>機器の重さ {CASE.P} kN を、梁の中央の上フランジの1節点に集中荷重として載荷。</>,
    items: [
      {
        kind: '指摘',
        q: 2,
        chs: [5, 12],
        text: <>既設の床と梁の重さ(約 {CASE.w} kN/m)が入っていない。既設の梁は、機器を載せる前からこの重さを受けている。足し合わせて照査してもらう(線形なので足してよい)。</>,
      },
      {
        kind: '指摘',
        q: 2,
        chs: [5, 6],
        text: '1節点への集中荷重は、荷重点の応力が要素を細かくするほど大きくなる(特異点)。機器の脚の台座が当たる範囲に、分布させてかけてもらう。',
      },
      { kind: '確認', q: 2, chs: [9], text: '機器の台座と上フランジを一体にしている。実物は台座が載っているだけなら、当たる範囲だけで力を伝える。分布の範囲の根拠。' },
      { kind: '確認', q: 1, chs: [11], text: '機器の運転の振動や、地震のときの水平の力は扱うか。扱わないなら、その理由(目的の範囲外か、別の検討か)。' },
    ],
  },
  {
    id: 'cs-6',
    no: '§6',
    title: '解析の確かめ',
    doc: <>反力の合計は {f1(CASE.P)} kN で、載荷した荷重と一致した。要素の大きさは 50 mm の1通り。</>,
    items: [
      { kind: '良い点', q: 3, chs: [14, 15], text: '反力の合計の確認がある。荷重の入れ間違い・支えの抜けを見つける、いちばん手軽な確かめ。' },
      { kind: '指摘', q: 3, chs: [6], text: '細かさを変えた比べがない。照査に使う値(下フランジの応力)で、要素の大きさを2〜3通りにして、値が落ち着くことを示してもらう。' },
      {
        kind: '確認',
        q: 3,
        chs: [2, 14],
        text: (
          <>
            手計算との比べ。梁の式で、両端固定なら σ = PL/8 ÷ Z = {f1(R0.sigma)} N/mm²。報告書の値(§7)と合う。つまり「解き方」は正しく、問題は「仮定」(支え・荷重)の方にある。
          </>
        ),
      },
    ],
  },
  {
    id: 'cs-7',
    no: '§7',
    title: '結果',
    doc: (
      <>
        下フランジ中央の応力 {f0(R0.sigma)} N/mm²。最大のミーゼス応力は荷重点の直下で 310 N/mm²(応力集中のため評価から除外)。最大たわみ {f1(R0.defl)} mm。
      </>
    ),
    items: [
      {
        kind: '指摘',
        q: 4,
        chs: [14, 13],
        text: '荷重点のピークを「除外」しただけで、代わりの照査がない。台座の範囲にかけたうえで、ウェブの局部の降伏・座屈を確かめ、補剛材が要るかを判断してもらう。310 は要素の大きさで変わる値で、それ自体に意味はない。',
      },
      { kind: '確認', q: 4, chs: [14], text: '照査はミーゼスの色の図ではなく、断面力(曲げ)と縁の応力で。どの出力(積分点か、節点の平均か)を読んだかも書いてもらう。' },
    ],
  },
  {
    id: 'cs-8',
    no: '§8',
    title: '照査',
    doc: (
      <>
        下フランジの応力 {f0(R0.sigma)} N/mm² ≦ 許容応力 {f0(CASE.allow)} N/mm² → OK。
      </>
    ),
    items: [
      {
        kind: '指摘',
        q: 4,
        chs: [8, 13],
        text: 'この許容応力は、横倒れ座屈を考えない値。上フランジが床で横に止められているかを確かめ、止められていなければ、座屈で低減した許容応力で照査してもらう。',
      },
      { kind: '確認', q: 1, chs: [13], text: 'たわみの限界(使用性)の照査がない。機器の据え付けの条件(傾きの許容など)と比べる。' },
    ],
  },
  {
    id: 'cs-9',
    no: '§9',
    title: '結論',
    doc: <>梁の応力は許容応力の内に収まる。補強は不要。</>,
    items: [
      {
        kind: '指摘',
        q: 3,
        chs: [15],
        text: (
          <>
            結論が支えの仮定に敏感なのに、感度の確かめがない。仮定を直すと、ピンだけで {f0(RP.sigma)} N/mm²、ピン + 既設の重さで {f0(R1.sigma)} N/mm² となり、許容応力 {f0(CASE.allow)} N/mm² を超える。結論が「補強は不要」から「補強が要る(または詳しい検討が要る)」に入れ替わる。
          </>
        ),
      },
    ],
  },
];

const KIND_CLS: Record<Kind, string> = {
  指摘: 'bg-yield text-white',
  良い点: 'bg-emerald-600 text-white',
  確認: 'bg-gold text-ink',
};

function ChBtns({ chs, onStage }: { chs: number[]; onStage: Go['onStage'] }) {
  return (
    <span className="inline-flex flex-wrap gap-1 align-middle">
      {chs.map((n) => (
        <button key={n} onClick={() => onStage(n)} className="inline-flex items-center gap-1 rounded-md border border-comp/50 bg-white px-1.5 py-0.5 text-[11.5px] font-bold text-comp" title={CHAPTERS[n - 1].title}>
          ▶ {n}章 <PrioBadge prio={CHAPTERS[n - 1].prio} />
        </button>
      ))}
    </span>
  );
}

function SecView({ s, onStage }: { s: Sec; onStage: Go['onStage'] }) {
  const [open, setOpen] = useState(false);
  const chs = Object.entries(CASE_SEC)
    .filter(([, id]) => id === s.id)
    .map(([n]) => Number(n));
  return (
    <Section id={s.id} no={`報告書 ${s.no}`} title={s.title}>
      <div className="mt-3 rounded-lg border border-studio-600 bg-white px-4 py-3 font-serif text-[15px] leading-[1.9] shadow-sm">
        <p className="mb-1 font-sans text-[11px] font-bold text-ink-dim">報告書の記載(担当者の文)</p>
        {s.doc}
      </div>
      <p className="mt-2 text-[12.5px] text-ink-dim">
        この節を読む章: <ChBtns chs={chs} onStage={onStage} />
      </p>
      <button onClick={() => setOpen((o) => !o)} className="mt-2 rounded-lg border border-comp bg-white px-3 py-1.5 text-[13.5px] font-bold text-comp" aria-expanded={open}>
        {open ? '▲ レビューの視点を閉じる' : '▼ 自分で考えてから、レビューの視点を開く'}
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {s.items.map((it, i) => (
            <li key={i} className="rounded-lg border border-studio-600 bg-white px-3 py-2 text-[14px] leading-relaxed">
              <p className="flex flex-wrap items-center gap-1.5 text-[12px]">
                <span className={`rounded px-1.5 py-0.5 font-bold ${KIND_CLS[it.kind]}`}>{it.kind}</span>
                <span className="font-bold text-ink-dim">
                  問{it.q} {REVIEW_Q[it.q - 1].short}
                </span>
                <ChBtns chs={it.chs} onStage={onStage} />
              </p>
              <p className="mt-1">{it.text}</p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function CaseChapter({ onStage }: Go) {
  const all = SECS.flatMap((s) => s.items.map((it) => ({ ...it, sec: s })));
  return (
    <article>
      <Toc items={[['cs', 'この事例の使い方'], ...SECS.map((s) => [s.id, `${s.no} ${s.title}`] as [string, string]), ['cs-sum', '指摘のまとめと、再解析の依頼']]} />
      <Section id="cs" no="通しの事例" title="教材用の架空の報告書を、4つの問いで読む">
        <P>
          ここに置くのは、教材のために作った<b>架空の解析の報告書</b>です。実在の構造物・会社・案件とは関係ありません。題材は、3章と7章で使ってきた H形鋼の梁(H-600×300×12×20、スパン 6 m)です。
        </P>
        <P>
          使い方: 各章を見終えたら、章の頭の帯の「事例の報告書 §… を読む」から、その章の知識で読める節へ来てください。まず自分で「どこがおかしいか・何を聞くか」を考え、それから「レビューの視点」を開きます。全部の章を見たら、16章(レビュー演習)で報告書を通しで読みます。
        </P>
        <Callout tone="check" title="この報告書の数値">
          曲げ・応力・たわみは梁の式で計算した値です(断面係数 Z = {f0(R0.Z / 1e3)} cm³)。荷重点の 310 N/mm² は、細かさで変わる値の例として置いた架空の値です。許容応力 {f0(CASE.allow)} N/mm² は説明用(降伏 235 ÷ 1.5 ≒ 156)で、横倒れ座屈による低減は含みません。
        </Callout>
      </Section>
      {SECS.map((s) => (
        <SecView key={s.id} s={s} onStage={onStage} />
      ))}
      <Section id="cs-sum" no="まとめ" title="指摘のまとめと、再解析の依頼">
        <P>指摘と確認を、4つの問いごとに並べました。良い点も書くのがレビューです(何を残してよいかが担当者に伝わる)。</P>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[520px] text-[13.5px] leading-snug">
            <thead>
              <tr className="border-b border-studio-600 text-left text-[12px] text-ink-dim">
                <th className="py-1 pr-2">問い</th>
                <th className="py-1 pr-2">節</th>
                <th className="py-1 pr-2">種類</th>
                <th className="py-1">内容(要約は各節)</th>
              </tr>
            </thead>
            <tbody>
              {[1, 2, 3, 4].flatMap((q) =>
                all
                  .filter((it) => it.q === q)
                  .map((it, i) => (
                    <tr key={`${q}-${i}`} className="border-b border-studio-700 align-top">
                      <td className="py-1 pr-2 font-bold whitespace-nowrap">{i === 0 ? `問${q} ${REVIEW_Q[q - 1].short}` : ''}</td>
                      <td className="py-1 pr-2 whitespace-nowrap">
                        <a href={`#${it.sec.id}`} className="text-comp underline">
                          {it.sec.no}
                        </a>
                      </td>
                      <td className="py-1 pr-2">
                        <span className={`rounded px-1 text-[11.5px] font-bold ${KIND_CLS[it.kind]}`}>{it.kind}</span>
                      </td>
                      <td className="py-1">{it.sec.title}</td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
        <Callout tone="warn" title="結論が入れ替わる">
          報告書の条件(両端固定・機器だけ)では {f0(R0.sigma)} N/mm² で OK。実物に近い条件(ピン + 既設の重さ)では {f0(R1.sigma)} N/mm² で、許容応力 {f0(CASE.allow)} N/mm² を超えます。FEM の解き方は正しくても(手計算と一致)、仮定で結論が変わります。
        </Callout>
        <p className="mt-4 text-[15px] font-bold">再解析の依頼の例(担当者へ)</p>
        <ol className="mt-1 list-decimal space-y-1 pl-6 text-[15px] leading-relaxed">
          <li>照査する壊れ方の一覧(曲げ・横倒れ座屈・ウェブの局部・接合部・たわみ・振動)と、それぞれの扱い方を示してください。</li>
          <li>端の支えを、実物の接合(ウェブだけのボルト接合)に合わせてピンとし、固定とした場合との差も示してください。</li>
          <li>既設の床と梁の重さを加え、機器の重さは台座の範囲に分布させてください。</li>
          <li>照査に使う値で、要素の大きさを2〜3通りにした比べと、梁の式との比べを付けてください。</li>
          <li>荷重点のウェブの局部と、横倒れ座屈(上フランジの横の止まり方の確認を含む)を照査してください。</li>
        </ol>
      </Section>
    </article>
  );
}
