import { prelude } from '../ui/Series.tsx';
import { useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import type { ReactNode } from 'react';
import { SHAPE, counts, deflection, fiberStress, fibers, curvatureOf } from '../physics/hbeam.ts';
import type { ElemType } from '../physics/hbeam.ts';
import { Stage2Show, TYPE_NAME } from '../three/stage2.ts';
import type { Lab2 } from '../three/stage2.ts';
import { Card, LabSlider, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

/** 中の場面(Stage2Show の番号)。映像では MAIN の順に見せる */
export const ALL_SCENES: SceneText[] = [
  {
    kicker: '4つの表し方',
    head: '同じ梁を、「4通りの要素」で表す',
    body: '同じ H形鋼の梁を、4つの要素で表します。線(ビーム)、線と断面の区画(ファイバー)、面(シェル)、立体(ソリッド)。同じ荷重で曲げると、降伏の見え方が違います。',
  },
  {
    kicker: 'ビーム',
    head: '断面を「1本のバネ」にまとめる',
    body: 'ビームは、梁を1本の線で表し、断面は数字だけで持ちます(ここでは弾性の断面)。たわみや曲げが出て、縁が降伏に届いた所も分かります。でも、断面の中の降伏の広がりは見えません。',
  },
  {
    kicker: '束か、貼り合わせか',
    head: 'ファイバーは、細いビームの「束ではない」',
    body: '細い板を束ねただけなら、1枚ずつ滑って大きく曲がります。貼り合わせた1本なら、断面は平らなまま曲がります。ファイバーは、この貼り合わせの方です。',
  },
  {
    kicker: 'ファイバー',
    head: '断面を、細いバネを「貼り合わせた」1本にする',
    body: 'ファイバーは、線はそのままで、断面だけを細かい区画に分けます。区画ごとに降伏を判定するので、外側から降伏が広がる様子が見えます。板の波打ちは見えません。',
  },
  {
    kicker: 'シェル',
    head: '板を「面」で表す。降伏も、波打つ形も見える',
    body: 'シェルは、板を面で表します。板の各点の応力が出て、降伏の広がりも見えます。さらに、板が波打つ局部座屈も表せます。',
  },
  {
    kicker: 'ソリッド',
    head: '「立体」のまま切る。細かいが、重い',
    body: 'ソリッドは、立体のまま細かく切ります。板厚の中の応力まで出て、ピンや孔のまわりに向きます。そのかわり、計算はとても重くなります。',
  },
  {
    kicker: '比べる',
    head: '見たい現象が見える、「いちばん軽い要素」を選ぶ',
    body: '細かいほど良いのではありません。見たいものが見える、いちばん軽い要素を選びます。材料と形は、要素とは別に選ぶ項目です。',
  },
  {
    kicker: '全体と部分',
    head: '全体は軽く、「気になる所だけ」細かく',
    body: '全体は軽い要素で解き、気になる所だけ細かい要素で解き直す方法もよく使います。どこを何の要素で表したかを確かめます。',
  },
  {
    kicker: '実験室',
    head: '要素を選んで、見えるものと重さを比べる',
    body: '要素を変えると、計算の重さと、見えるものが変わります。荷重を上げて比べてみてください。',
  },
];

/** 映像で見せる場面(「束か、貼り合わせか」(2)は補足「要素の中身」へ移した) */
const MAIN = [0, 1, 3, 4, 5, 6, 7, 8];
const SCENES = MAIN.map((i) => ALL_SCENES[i]);

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';
const fmt = (n: number) => n.toLocaleString();

/** 鋼の応力とひずみの関係(完全弾塑性)と、いちばん外の繊維の位置 */
function SigEps({ k }: { k: number }) {
  const e = Math.min(4, Math.abs(k));
  const s = Math.abs(fiberStress(k, 300));
  const X = (v: number) => 24 + v * 40;
  const Y = (v: number) => 70 - v * 52;
  return (
    <svg viewBox="0 0 200 86" className="block w-full">
      <line x1={X(0)} y1={Y(0)} x2={X(4.1)} y2={Y(0)} stroke="#94a3b8" />
      <line x1={X(0)} y1={Y(0)} x2={X(0)} y2={Y(1.25)} stroke="#94a3b8" />
      <path d={`M${X(0)} ${Y(0)} L${X(1)} ${Y(1)} L${X(4)} ${Y(1)}`} fill="none" stroke="#1f2a44" strokeWidth="2" />
      <line x1={X(1)} y1={Y(1)} x2={X(1)} y2={Y(0)} stroke="#e11d48" strokeDasharray="3 2" />
      <text x={X(0) - 4} y={Y(1) + 4} textAnchor="end" fontSize="9" fill="#e11d48">σy</text>
      <text x={X(4)} y={Y(0) + 12} textAnchor="end" fontSize="9" fill="#55637b">ひずみ</text>
      <text x={X(0) + 4} y={Y(1.2)} fontSize="9" fill="#55637b">応力</text>
      <circle cx={X(e)} cy={Y(s)} r="4.5" fill={s >= 0.995 ? '#e11d48' : '#0284c7'} stroke="#fff" strokeWidth="1.5" />
      <text x={e > 2 ? X(e) - 6 : X(e) + 6} y={Y(s) - 7} textAnchor={e > 2 ? 'end' : 'start'} fontSize="9" fill="#1f2a44">
        いちばん上の繊維
      </text>
    </svg>
  );
}

/**
 * どの要素も同じ3つの問いで見せるカード: 入れるもの / 出てくるもの / 見えないもの。
 * on = いま話している行(0〜2)。スマホでは、いま話している行だけを出す
 */
function Triad({ name, rows, on, extra }: { name: string; rows: [string, ReactNode][]; on: number; extra?: ReactNode }) {
  const col = ['#6d28d9', '#ea580c', '#e11d48'];
  return (
    <div className={`${card} border-studio-600`}>
      <p className="text-[11px] font-bold text-ink">{name}</p>
      <dl className="mt-0.5 space-y-0.5">
        {rows.map(([h, b], i) =>
          i > on ? null : (
            <div key={h} className={i < on ? 'hidden opacity-60 sm:block' : ''}>
              <dt className="text-[10.5px] font-bold" style={{ color: col[i] }}>
                {h}
              </dt>
              <dd className="text-[11.5px] leading-snug">{b}</dd>
            </div>
          ),
        )}
      </dl>
      {extra}
    </div>
  );
}

export function StackOverlay({ phase }: { phase: number }) {
  const T: [string, string][] = [
    ['どちらがファイバー?', '上: 細い材を束ねただけ。下: 貼り合わせた1本'],
    ['同じ力で押すと', '束ねただけの方は 25 倍曲がる(5枚なら 5² 倍)。1枚ずつが自分の芯のまわりで曲がるから'],
    ['同じだけ曲げて、端を見ると', '束は1枚ずつ滑ってずれる(端がのこぎりの歯)。貼り合わせは、端が1枚の平らな面'],
    ['ファイバー = 貼り合わせ', '区画は自分の節点を持たず、1本の材の動きで伸び縮みが決まる。だから未知数もビーム1本と同じ'],
  ];
  const [h, b] = T[Math.min(3, phase)];
  return (
    <div className={box}>
      <div className={`${card} ${phase === 3 ? 'border-violet-300' : 'border-studio-600'}`}>
        <p className="text-[11px] font-bold" style={{ color: phase === 3 ? '#6d28d9' : '#1b2740' }}>
          {h}
        </p>
        <p className="text-[11.5px] leading-snug">{b}</p>
      </div>
    </div>
  );
}

function Overlay({ scene: sc0, phase, k }: { scene: number; phase: number; k: number }) {
  if (phase < 0) return null;
  if (sc0 === 2) return <StackOverlay phase={phase} />;
  // 下は、束の場面を足す前の番号(1 ビーム・2 ファイバー・3 シェル・4 ソリッド・5 比べる・6 全体と部分)
  const scene = sc0 > 2 ? sc0 - 1 : sc0;
  if (scene === 0) {
    if (phase < 1) return null;
    const rows: [string, string, string][] = [
      ['ビーム', '線 + 断面は数字1つ(要素ごとの紫の板)', '縁が降伏に届いた要素が、まるごと赤'],
      ['ファイバー', '線 + 断面を区画に(要素ごとの市松)', '断面の中の、外側の区画から赤'],
      ['シェル', '面 + 厚みは数字(点 = 節点)', '面の上で、外側から赤'],
      ['ソリッド', '立体のまま(点 = 節点)', '立体の中で、外側から赤'],
    ];
    const y = phase >= 2;
    return (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: y ? '#e11d48' : '#6d28d9' }}>
            {y ? '同じ荷重で、降伏の見え方' : '要素の形'}
          </p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody>
              {rows.map(([a, b, c]) => (
                <tr key={a}>
                  <td className="whitespace-nowrap pr-2 align-top font-bold">{a}</td>
                  <td className="text-ink-dim">{y ? c : b}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">同じ梁・同じ荷重。材料の扱いも違う: ビームは弾性の断面(たわみは比例のまま)、ほかの3つは完全弾塑性。見え方の違いは、要素の細かさと材料の扱いの両方による</p>
        </div>
      </div>
    );
  }
  if (scene === 1) {
    const on = phase <= 1 ? 0 : phase <= 3 ? 1 : 2;
    return (
      <div className={box}>
        <Triad
          name="ビーム = 断面を1本のバネにまとめる"
          on={on}
          rows={[
            ['入れるもの', '断面の数字(断面積・断面2次モーメント)と、材料の硬さ E。断面は要素ごとに指定(同じ形の梁なら全部同じ。紫の板 = 各要素の断面)'],
            [
              '出てくるもの',
              phase >= 3
                ? '縁の応力 σ = M/Z(Z = 断面係数)で、縁が降伏に届いた要素が分かる → 断面まるごと赤。断面を数字1つで持つので、断面の中のどこまで降伏したかは分からない'
                : 'たわみと、曲げモーメントなどの断面力(オレンジの図)',
            ],
            ['見えないもの', '断面の中の降伏の広がり(弾性のまま計算が続く)。板の波打ち'],
          ]}
        />
      </div>
    );
  }
  if (scene === 2) {
    const on = phase <= 1 ? 0 : phase <= 3 ? 1 : 2;
    return (
      <div className={box}>
        <Triad
          name="ファイバー = 断面を細いバネの束(貼り合わせ)に"
          on={on}
          rows={[
            ['入れるもの', `断面の形と分け方(要素ごとに指定。この絵は ${fibers(12, 2, 14).length} 区画)、鋼の降伏の性質(σy など)`],
            ['出てくるもの', phase <= 2 ? '区画ごとの伸び縮み。貼り合わせなので高さに比例(右の三角)' : '区画ごとの応力。外側が降伏して頭打ち → 内側が残りを受け持つ'],
            ['見えないもの', '区画どうしのずれ(せん断の流れ)、フランジだけの波打ち(局部座屈)'],
          ]}
          extra={
            phase === 3 ? (
              <div className="mt-1 hidden sm:block">
                <SigEps k={k} />
              </div>
            ) : phase === 0 ? (
              <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">束ねたのではなく、貼り合わせた1本。区画ごとに降伏を判定する</p>
            ) : null
          }
        />
      </div>
    );
  }
  if (scene === 3) {
    return (
      <div className={box}>
        <Triad
          name="シェル = 板を面で表す"
          on={phase <= 0 ? 0 : phase <= 2 ? 1 : 2}
          rows={[
            ['入れるもの', '板の真ん中の面の形と、板厚の数字'],
            [
              '出てくるもの',
              <>
                板の各点の応力。外側から降伏が広がる(ファイバーと同じ)
                {phase >= 2 && <b className="mt-0.5 block">さらに: フランジが波打つ形(局部座屈)も表せる(この波は模式図で、この板の局部座屈は計算していない。座屈を解析する考え方は8章)</b>}
              </>,
            ],
            ['見えないもの', '板厚の中の細かい応力(溶接の止端など)'],
          ]}
        />
      </div>
    );
  }
  if (scene === 4) {
    return (
      <div className={box}>
        <Triad
          name="ソリッド = 立体のまま切る"
          on={phase <= 0 ? 0 : phase <= 4 ? 1 : 2}
          rows={[
            ['入れるもの', '立体の形そのもの(板厚の方向にも切る。ここでは2層)'],
            [
              '出てくるもの',
              <>
                立体の各点の応力。外側から降伏が広がる(ファイバー・シェルと同じ)
                {phase >= 2 && <b className="mt-0.5 block">さらに: シェルと同じく、フランジが波打つ形(局部座屈)も(この波は模式図)</b>}
                {phase >= 3 && <b className="mt-0.5 block">さらに: 板厚の中の応力まで</b>}
                {phase >= 4 && <b className="mt-0.5 block">さらに: ピン・孔・溶接部のまわりにも向く(色は模式図)</b>}
              </>,
            ],
            ['注意', `重い(未知数はビーム ${fmt(counts('beam').dof)} 個 → 約 ${fmt(Math.round(counts('solid', 25, 2).dof / 1000) * 1000)} 個)。薄い板に少ない層で使うと、硬すぎる答えになることがある`],
          ]}
        />
      </div>
    );
  }
  if (scene === 5) {
    return (
      <div className={box}>
        {phase === 0 ? (
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">選び方の基本</p>
            <p className="text-[12px] leading-snug">見たい現象が見える、いちばん軽い要素(表は右の欄)</p>
          </div>
        ) : (
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              要素は「形の表し方」
            </p>
            <p className="text-[11.5px] leading-snug">弾性か弾塑性か(材料)、形の変化を入れるか(形の非線形)は、別の欄で選ぶ</p>
            <p className="mt-0.5 text-[10.5px] leading-snug">材料が弾性なら、ファイバーもビームとほぼ同じ答え</p>
          </div>
        )}
      </div>
    );
  }
  if (scene === 6) {
    const T: [string, string][] = [
      ['全体', '骨組みはビームで、軽く'],
      ['部分', '接合部だけシェルで'],
      ['サブモデル', '全体の変位を、切り口の境界に与える'],
      ['さらに細部', 'ピンと孔はソリッドで'],
      ['注意', '切り口は、応力が集まる所から離す'],
    ];
    const [h, b] = T[Math.min(4, phase)];
    return (
      <div className={box}>
        <div className={`${card} ${phase === 4 ? 'border-rose-300' : 'border-violet-300'}`}>
          <p className="text-[11px] font-bold" style={{ color: phase === 4 ? '#e11d48' : '#6d28d9' }}>
            {h}
          </p>
          <p className="text-[12px] leading-snug">{b}</p>
        </div>
      </div>
    );
  }
  return null;
}

/** 4つの要素で、見えるもの・見えないもの */
const CAP_ROWS: [string, string[]][] = [
  ['入れるもの', ['断面の数字', '断面の形と降伏の性質', '板の面と厚み', '立体の形']],
  ['最初に降伏に届く所', ['○(式で)', '◎', '○', '○']],
  ['降伏の広がり・力の回り方', ['×', '◎', '○', '○']],
  ['部材全体の座屈', ['△(弾性)', '◎', '○', '○']],
  ['板の局部座屈', ['×', '×', '◎', '○']],
  ['孔・溶接部の応力集中', ['×', '×', '○', '◎']],
  ['板厚の方向の応力', ['×', '×', '×', '◎']],
];
const TYPES: ElemType[] = ['beam', 'fiber', 'shell', 'solid'];

function CapTable({ only }: { only?: ElemType }) {
  const cols = only ? [TYPES.indexOf(only)] : [0, 1, 2, 3];
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="text-xs font-bold text-ink-dim">4つの要素を比べる</p>
      <table className="mt-1 w-full text-[12px] leading-snug">
        <thead>
          <tr className="text-[11px] text-ink-dim">
            <th className="text-left font-normal" />
            {cols.map((c) => (
              <th key={c} className="px-1 text-center font-bold text-ink">
                {TYPE_NAME[TYPES[c]]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CAP_ROWS.map(([h, v]) => (
            <tr key={h} className="border-t border-studio-700">
              <td className="py-0.5 pr-1">{h}</td>
              {cols.map((c) => (
                <td key={c} className={`text-center ${v[c].length > 3 ? 'text-[10.5px] leading-tight' : 'font-bold'} ${v[c] === '×' ? 'text-ink-dim' : v[c] === '◎' ? 'text-comp' : ''}`}>
                  {v[c]}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t border-studio-700">
            <td className="py-0.5 pr-1">未知数(この梁の目安)</td>
            {cols.map((c) => (
              <td key={c} className="num text-center text-[11px]">
                {fmt(counts(TYPES[c], TYPES[c] === 'solid' ? 25 : 50, 2).dof)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">
        ◎ 得意 ○ できる △ 条件つき × できない。降伏の行は材料の非線形(7章)、座屈の行は形の非線形と初期のゆがみ(8章・6)を入れたときの話で、要素を選ぶだけでは起きない。この表のビームは弾性の断面(断面を数字で持つ)。ソフトによっては、ビームでも塑性ヒンジや断面力の降伏条件で降伏を扱える。ソリッドの局部座屈は、要素の種類と層の数しだい。
      </p>
    </div>
  );
}

const SIDE: Record<number, ReactNode> = {
  6: <CapTable />,
};

/** 補足へのボタン */
function More() {
  return (
    <button onClick={() => openDerivation('mx-el')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 要素の中身をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">3つの問いの表・ビームとファイバーの入力の違い・硬すぎる答え・サブモデルの前提</span>
    </button>
  );
}

export default function Stage2() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<Lab2>({ type: 'fiber', p: 0.7, size: 50 });
  const [layers, setLayers] = useState(2);
  const [ov, setOv] = useState({ phase: -1, k: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const s = new Stage2Show(c);
      s.prelude = prelude(5);
      return s;
    },
    (sh) => {
      const i = sh.info;
      setOv((o) => (o.phase === i.phase && Math.abs(o.k - i.k) < 0.02 ? o : { phase: i.phase, k: i.k }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const inner = MAIN[scene];
  const change = (p: Partial<Lab2>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  const cnt = counts(lab.type, lab.size, layers);
  const k = curvatureOf(lab.p);
  const yieldShare = (() => {
    const fs = fibers(24, 8, 120);
    let a = 0;
    let y = 0;
    for (const f of fs) {
      a += f.a;
      if (Math.abs(fiberStress(k, f.y)) >= 0.999) y += f.a;
    }
    return y / a;
  })();
  const dPl = deflection(lab.p, true)[60];
  const dEl = lab.p;

  return (
    <StoryShell
      film={5}
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond="たわみと板厚は誇張。板の波打ちは模式図"
      overlay={<Overlay scene={inner} {...ov} />}
      hint="たわみは見やすく誇張、ビーム・ファイバーの断面の図は板厚を誇張、局部座屈の波とピンのまわりの色は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {SIDE[inner]}
          {inner >= 1 && inner <= 7 && <More />}
          {inner <= 7 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
              <Chip color="#1f2a44" text="外力・線の要素" />
              <Chip color="#6d28d9" text="節点・未知数・注目" />
              {(inner === 1 || inner === 8) && <Chip color="#ea580c" text="曲げモーメント図" />}
              {inner === 3 && <Chip color="#0284c7" text="圧縮" />}
              {inner === 3 && <Chip color="#ea580c" text="引張" />}
              {inner === 3 && <Chip color="#e11d48" text="降伏" />}
            </div>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="要素と荷重">
            <div className="grid grid-cols-4 gap-1.5">
              {TYPES.map((t) => (
                <button
                  key={t}
                  onClick={() => change({ type: t })}
                  aria-pressed={lab.type === t}
                  className={`rounded-lg border px-1 py-2 text-sm font-bold ${lab.type === t ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                >
                  {TYPE_NAME[t]}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <LabSlider
                label="真ん中の曲げモーメント"
                hint="降伏モーメント My(いちばん外の繊維が降伏する値)に対する割合"
                value={lab.p}
                min={0.1}
                max={1.11}
                step={0.01}
                show={`${Math.round(lab.p * 100)}%`}
                color="#1f2a44"
                onChange={(v) => change({ p: v })}
              />
              {(lab.type === 'shell' || lab.type === 'solid') && (
                <LabSlider label="要素の大きさ" hint="小さいほど細かい(絵は粗く描いています)" value={lab.size} min={25} max={100} step={25} show={`${lab.size} mm`} color="#6d28d9" onChange={(v) => change({ size: v })} />
              )}
              {lab.type === 'solid' && <LabSlider label="板厚の方向の層" value={layers} min={1} max={4} step={1} show={`${layers} 層`} color="#6d28d9" onChange={setLayers} />}
            </div>
          </Card>
          <Card title={`${TYPE_NAME[lab.type]}要素の答え`}>
            <dl className="space-y-2 text-sm">
              <Row k="要素の数(目安)" v={`${fmt(cnt.elems)} 個`} />
              <Row k="未知数(目安)" v={`${fmt(cnt.dof)} 個`} big />
              {lab.type === 'fiber' && <Row k="真ん中の断面で降伏した面積" v={`${Math.round(yieldShare * 100)}%`} />}
              {lab.type === 'fiber' && <Row k="真ん中のたわみ(弾性の比例に対して)" v={`${(dPl / dEl).toFixed(2)} 倍`} />}
            </dl>
            {lab.type === 'beam' && lab.p > 1 && (
              <p className="mt-2 text-sm font-bold text-yield">弾性のビームは、降伏モーメントを超えても比例のまま答えを出します。降伏の広がりを見るなら、ファイバーか材料の非線形の解析(7章)。</p>
            )}
            {lab.type === 'fiber' && lab.p > 1 && <p className="mt-2 text-sm font-bold text-yield">外側の繊維が降伏し、たわみが比例より大きくなっています。全塑性モーメントは My の約 {SHAPE.toFixed(2)} 倍。</p>}
            <div className="mt-3">
              <CapTable only={lab.type} />
            </div>
          </Card>
        </div>
      }
      note={`梁: 溶接 H形鋼 H-600×300×12×20(フィレットなし)、長さ 6 m、両端支持で真ん中に集中荷重、強軸まわりの曲げ。降伏モーメント My = σy × I/(H/2)、全塑性モーメント Mp = ${SHAPE.toFixed(2)} My。ファイバーは完全弾塑性(ひずみ硬化なし)、平面保持、せん断の変形と残留応力は入れていない(だから上下の縁が同時に降伏する。実際の溶接 H形鋼は圧縮側のフランジの先から先に降伏する)。未知数は目安: ビームは 500 mm ごとに12要素、シェルはフランジとウェブの真ん中の面を要素の大きさで分割、ソリッドは板厚を指定の層に分割(節点の共有を数えたおおよその値)。シェル・ソリッドの絵のたわみは、ファイバーと同じ完全弾塑性の値で描いている。たわみと局部座屈の波は誇張、局部座屈の形とピンのまわりの色は模式図。`}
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

/** 旧映像5 の実験室(章の映像で使う) */
function Lab5View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab2>({ type: 'fiber', p: 0.7, size: 50 });
  const [layers, setLayers] = useState(2);
  const change = (p: Partial<Lab2>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage2Show).lab = next;
  };
  const cnt = counts(lab.type, lab.size, layers);
  const k = curvatureOf(lab.p);
  const yieldShare = (() => {
    const fs = fibers(24, 8, 120);
    let a = 0;
    let y = 0;
    for (const f of fs) {
      a += f.a;
      if (Math.abs(fiberStress(k, f.y)) >= 0.999) y += f.a;
    }
    return y / a;
  })();
  const dPl = deflection(lab.p, true)[60];
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="要素と荷重">
        <div className="grid grid-cols-4 gap-1.5">
          {TYPES.map((t) => (
            <button
              key={t}
              onClick={() => change({ type: t })}
              aria-pressed={lab.type === t}
              className={`rounded-lg border px-1 py-2 text-sm font-bold ${lab.type === t ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
            >
              {TYPE_NAME[t]}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <LabSlider label="真ん中の曲げモーメント" hint="降伏モーメント My(いちばん外の繊維が降伏する値)に対する割合" value={lab.p} min={0.1} max={1.11} step={0.01} show={`${Math.round(lab.p * 100)}%`} color="#1f2a44" onChange={(v) => change({ p: v })} />
          {(lab.type === 'shell' || lab.type === 'solid') && (
            <LabSlider label="要素の大きさ" hint="小さいほど細かい(絵は粗く描いています)" value={lab.size} min={25} max={100} step={25} show={`${lab.size} mm`} color="#6d28d9" onChange={(v) => change({ size: v })} />
          )}
          {lab.type === 'solid' && <LabSlider label="板厚の方向の層" value={layers} min={1} max={4} step={1} show={`${layers} 層`} color="#6d28d9" onChange={setLayers} />}
        </div>
      </Card>
      <Card title={`${TYPE_NAME[lab.type]}要素の答え`}>
        <dl className="space-y-2 text-sm">
          <Row k="要素の数(目安)" v={`${fmt(cnt.elems)} 個`} />
          <Row k="未知数(目安)" v={`${fmt(cnt.dof)} 個`} big />
          {lab.type === 'fiber' && <Row k="真ん中の断面で降伏した面積" v={`${Math.round(yieldShare * 100)}%`} />}
          {lab.type === 'fiber' && <Row k="真ん中のたわみ(弾性の比例に対して)" v={`${(dPl / lab.p).toFixed(2)} 倍`} />}
        </dl>
        {lab.type === 'beam' && lab.p > 1 && (
          <p className="mt-2 text-sm font-bold text-yield">弾性のビームは、降伏モーメントを超えても比例のまま答えを出します。降伏の広がりを見るなら、ファイバーか材料の非線形の解析(7章)。</p>
        )}
        {lab.type === 'fiber' && lab.p > 1 && <p className="mt-2 text-sm font-bold text-yield">外側の繊維が降伏し、たわみが比例より大きくなっています。全塑性モーメントは My の約 {SHAPE.toFixed(2)} 倍。</p>}
        <div className="mt-3">
          <CapTable only={lab.type} />
        </div>
      </Card>
    </div>
  );
}

type Ov5 = { phase: number; k: number };
/** 旧映像5 のアダプター。at は旧映像5 の場面の順(0〜7。7 が実験室)。中の場面の番号は MAIN[at] */
export const SEG5: Segment<Ov5> = {
  make: (c) => new Stage2Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Stage2Show).info.phase, k: (s as Stage2Show).info.k }),
  same: (o, i) => o.phase === i.phase && Math.abs(o.k - i.k) < 0.02,
  info0: { phase: -1, k: 0 },
  overlay: (at, ov) => <Overlay scene={MAIN[at]} {...ov} />,
  side: (at) => {
    const inner = MAIN[at];
    return (
      <>
        {SIDE[inner]}
        {inner >= 1 && inner <= 7 && <More />}
        {inner <= 7 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
            <Chip color="#1f2a44" text="外力・線の要素" />
            <Chip color="#6d28d9" text="節点・未知数・注目" />
            {(inner === 1 || inner === 8) && <Chip color="#ea580c" text="曲げモーメント図" />}
            {inner === 3 && <Chip color="#0284c7" text="圧縮" />}
            {inner === 3 && <Chip color="#ea580c" text="引張" />}
            {inner === 3 && <Chip color="#e11d48" text="降伏" />}
          </div>
        )}
      </>
    );
  },
  Lab: ({ show }) => <Lab5View show={show} />,
};
/** 旧映像5 の場面の文(MAIN の順) */
export const SCENES5: SceneText[] = SCENES;
