import { useMemo, useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import type { ReactNode } from 'react';
import { elasticW, gmniaCurve, peOf, perry } from '../physics/buckle.ts';
import { RS } from '../three/stage5.ts';
import { Stage5Show } from '../three/stage5.ts';
import type { Lab5 } from '../three/stage5.ts';
import { Card, LabSlider, Steps, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';
import { MiniPlot } from './Stage3.tsx';

/** 中の場面(Stage5Show の番号)。4「頂上の先」は映像から外し、補足 mx-buck へ。この映像だけで分かるように書く(座屈ラボを前提にしない) */
const ALL_SCENES: SceneText[] = [
  {
    kicker: '座屈とは',
    head: '座屈とは: 曲げる力と戻す力の「綱引き」',
    body: '柱が少し曲がると、押す力がさらに曲げようとし、柱は戻そうとします。押す力が強くなり、戻す力に追いつくと座屈です。現実の柱は、それより手前で座屈します。',
  },
  {
    kicker: '② 線形固有値座屈',
    head: '「理想の柱」が、何倍で座屈するか',
    body: '② の道です。完全にまっすぐで、降伏しない理想の柱が、荷重の何倍で座屈するかを FEM で求めます。低減のかかっていない理想の値で、柱では現実の強さはこれより下がります。',
  },
  {
    kicker: '③ 初期不整',
    head: '「初期不整」 = はじめの曲がり + 残留応力',
    body: 'ここから ③ の道です。現実の柱には、はじめの曲がりと、溶接で残った力(残留応力)があります。6項目の「初期不整を考慮する」は、これを最初に入れておくこと。完全にまっすぐなままだと、座屈のきっかけがありません。',
  },
  {
    kicker: '③ GMNIA',
    head: '降伏も入れて、頂上 = 「耐力」を出す',
    body: '初期不整と大変形に、降伏も入れて押します。内側の縁から降伏し、柱が踏ん張れなくなって頂上が出ます。これが耐力です。弾塑性・大変形・初期不整をそろえたこの組み合わせを GMNIA と呼びます。',
  },
  {
    kicker: '頂上の先',
    head: '頂上の先は、荷重ではなく「変位で刻む」',
    body: '荷重で刻むと、頂上の先では答えが出ず、計算が止まります。変位で刻めば、下り坂まで追えます。',
  },
  {
    kicker: '並べる',
    head: '3つの道で、「出てくる答え」が違う',
    body: '理想の柱の座屈の力を 1 として並べます。① 別途照査は応力だけ、② 線形固有値座屈は 1.00、③ GMNIA の耐力は 0.58。協議では、どの道で座屈を見たかを、まず確かめます。',
  },
  {
    kicker: '実験室',
    head: '細長さ・初期不整を変えて、耐力を見る',
    body: '細長さ・はじめの曲がり・残留応力を変えて、耐力がどう変わるか見てください。',
  },
  {
    kicker: '3つの道',
    head: '「座屈の評価」は、3つの道から選ぶ',
    body: '6項目の「座屈の評価」で、3つの道から選びます。① 別途照査、② 線形固有値座屈、③ FEM の中で座屈させる。③ は1つの項目ではなく、材料・形・初期不整の3項目をそろえた組み合わせで、GMNIA と呼びます。',
  },
  {
    kicker: '① 別途照査',
    head: 'FEM は「応力だけ」。座屈は設計の式で見る',
    body: 'いちばんよく使う道です。FEM は弾性・小さな変形のまま応力だけを出し、座屈は起きません。座屈は FEM の外で、設計の式の許容値(座屈を見込んで下げた値)と比べて確かめます。',
  },
];
/** 映像で見せる場面 */
const MAIN = [0, 7, 8, 1, 2, 3, 5, 6];
const SCENES = MAIN.map((i) => ALL_SCENES[i]);

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';
const wide = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[72%] max-w-[400px] flex-col gap-1.5 sm:left-4';

const CUR = gmniaCurve(1, 0.001, 90, 0.03, RS);
const CUR0 = gmniaCurve(1, 0.001, 90, 0.03);
const ELASTIC: [number, number][] = Array.from({ length: 60 }, (_, i) => {
  const P = (0.98 * i) / 59;
  return [elasticW(1, 0.001, P), P];
});

function Overlay({ scene, info }: { scene: number; info: Stage5Show['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    if (ph < 1) return null;
    if (ph < 4) {
      const q = info.tug;
      return (
        <div className={box}>
          <div className={`${card} border-studio-600`}>
            <p className="text-[11px] font-bold text-ink">曲げる力と戻す力の綱引き</p>
            <p className="text-[11.5px] leading-snug">
              押す力 = 座屈の力の <b className="num">{Math.round(q * 100)}%</b>
            </p>
            <p className="text-[11.5px] leading-snug">
              {ph === 1 ? <b style={{ color: '#0284c7' }}>戻す力が勝つ → まっすぐに戻る</b> : ph === 2 ? (q > 0.99 ? <b style={{ color: '#e11d48' }}>追いついた = 座屈の力(理想の柱)</b> : '曲げる力が追いついていく') : <b style={{ color: '#e11d48' }}>現実の柱: 戻す力の上限が削られ、手前で座屈</b>}
            </p>
            <p className="text-[10px] leading-tight text-ink-dim">曲がり y はどちらにも掛かるので、勝ち負けは「押す力」と「柱で決まる強さ」の比べ合い</p>
          </div>
        </div>
      );
    }
    const rows: [string, string][] = [
      ['① 別途照査', '座屈は設計の式で'],
      ['② 固有値座屈', '理想の柱の座屈'],
      ['③ FEM の中で', '耐力を計算(GMNIA)'],
    ];
    return (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            FEM で座屈を扱う3つの道
          </p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <tbody>
              {rows.map(([a, b]) => (
                <tr key={a} className="border-t border-studio-700 first:border-t-0">
                  <td className="whitespace-nowrap pr-1.5 align-top font-bold">{a}</td>
                  <td>→ {b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }
  if (scene === 7) {
    // 参考の GMNA は ② と ③ の間(最後の段階で出す)
    const rows: [string, string, string, string, string, number][] = [
      ['① 別途照査', '弾性', '微小', 'なし', '応力', 1],
      ['② 固有値座屈', '弾性', 'まっすぐ', 'なし', '倍率', 2],
      ['参考 GMNA', '弾塑性', '大変形', 'なし', '一部の座屈', 4],
      ['③ GMNIA', '弾塑性', '大変形', 'あり', '耐力', 3],
    ];
    return (
      <div className={wide}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            座屈の評価 = 3つの道。それぞれの6項目の選び方
          </p>
          <table className="mt-0.5 w-full text-[11px] leading-snug">
            <thead>
              <tr className="text-[10px] text-ink-dim">
                <th className="text-left font-normal" />
                <th className="font-normal">材料</th>
                <th className="font-normal">形</th>
                <th className="font-normal">初期不整</th>
                <th className="font-normal">出るもの</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className={`border-t border-studio-700 ${r[5] > ph ? 'opacity-25' : ''} ${r[5] === ph ? 'bg-gold/10' : ''} ${r[5] === 4 ? 'text-ink-dim' : ''}`}>
                  <td className="whitespace-nowrap pr-1 font-bold">{r[0]}</td>
                  {r.slice(1, 5).map((v, k) => (
                    <td key={k} className={`whitespace-nowrap px-0.5 text-center text-[10.5px] sm:text-[11px] ${k === 3 ? 'font-bold text-comp' : ''}`}>
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {ph >= 4 && <p className="mt-0.5 text-[11px] font-bold leading-snug text-gold">③ は組み合わせの名前(GMNIA)。初期不整を入れない GMNA もある(別途照査と組み合わせる)</p>}
        </div>
      </div>
    );
  }
  if (scene === 8) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">① 別途照査</p>
          <p className="text-[12px] leading-snug">FEM: 応力を出す(座屈は起きない)</p>
          {ph >= 2 && (
            <p className="mt-0.5 text-[12px] font-bold leading-snug text-comp">
              FEM の応力 ≦ 設計の式の許容値 なら OK
            </p>
          )}
          {ph >= 2 && <p className="text-[10.5px] leading-snug text-ink-dim">許容値は、座屈を見込んで下げた値</p>}
        </div>
      </div>
    );
  }
  if (scene === 1) {
    return (
      <div className={box}>
        <div className={`${card} ${ph >= 3 ? 'border-rose-300' : 'border-violet-300'}`}>
          <p className="text-[11px] font-bold" style={{ color: ph >= 3 ? '#e11d48' : '#6d28d9' }}>
            {ph >= 3 ? '前提' : '答え'}
          </p>
          {ph < 3 ? (
            <p className="text-[12px] leading-snug">
              倍率 α_cr = 座屈の力 ÷ 基準の荷重 = <b>2.0</b>
              {ph >= 2 && <span className="block">+ 座屈の形(赤い線)</span>}
            </p>
          ) : (
            <p className="text-[11px] leading-snug">まっすぐ・弾性・座屈の前は小さな変形。倍率をかけない荷重(自重など)があるときは、基準の荷重の分け方に注意</p>
          )}
        </div>
      </div>
    );
  }
  const plot = (lines: { pts: [number, number][]; color: string; dash?: boolean; w?: number }[], dot: [number, number], extra?: ReactNode, marks?: { at: [number, number]; text: string; color: string; dx?: number; dy?: number }[]) => (
    <div className={box}>
      <div className={`${card} border-studio-600`}>
        <p className="text-[11px] font-bold text-ink">押す力と、真ん中の曲がり</p>
        <MiniPlot
          xs={0.03}
          ys={1.15}
          xl="曲がり"
          yl="押す力(降伏の力 = 1)"
          lines={[
            { pts: [[0, 1], [0.03, 1]], color: '#e11d48', dash: true, w: 1 },
            ...lines,
          ]}
          dot={dot}
          dotColor={dot[1] >= 0.999 ? '#e11d48' : '#0284c7'}
          marks={marks}
        />
        {extra}
      </div>
    </div>
  );
  if (scene === 2) {
    if (ph <= 1)
      return (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
              初期不整 = 2つ
            </p>
            <p className={`text-[11.5px] leading-snug ${ph === 0 ? 'font-bold' : ''}`}>① はじめの曲がり(形): 長さの 1/1000 ほど</p>
            {ph >= 1 && <p className="text-[11.5px] font-bold leading-snug">② 残留応力(材料の中の力): フランジの先は圧縮、真ん中は引張</p>}
            <p className="mt-0.5 text-[10.5px] leading-snug text-ink-dim">6項目の「初期不整を考慮する」= これを入れること</p>
          </div>
        </div>
      );
    return plot([{ pts: ELASTIC, color: '#1f2a44' }], [info.w, info.P], <p className="text-[10px] leading-tight text-ink-dim">弾性のままなので、頂上(耐力)が出ない</p>);
  }
  if (scene === 3) {
    const keep = Math.round(info.keep * 100);
    const push = Math.round((info.P / peOf(1)) * 100);
    return plot(
      [
        { pts: ELASTIC, color: '#cbd5e1', w: 1.5 },
        { pts: CUR.pts, color: '#1f2a44' },
      ],
      [info.w, info.P],
      <div className="mt-0.5">
        <p className="text-[10.5px] font-bold leading-tight">戻す力の上限(真ん中の断面に残る曲げの硬さ)</p>
        <div className="relative mt-0.5 h-3 w-full overflow-hidden rounded bg-rose-200">
          <div className="h-full bg-sky-600" style={{ width: `${keep}%` }} />
          <div className="absolute top-0 h-full w-0.5 bg-orange-600" style={{ left: `${Math.min(99, push)}%` }} />
        </div>
        <p className="flex justify-between text-[10px] leading-tight">
          <span style={{ color: '#0284c7' }}>上限 {keep}%</span>
          <span style={{ color: '#ea580c' }}>押す力 {push}%</span>
        </p>
        <p className="hidden text-[10px] leading-tight text-ink-dim sm:block">上限が押す力まで下がった所が、だいたい頂上</p>
      </div>,
      [{ at: [CUR.wPeak, CUR.peak], text: `耐力 ${CUR.peak.toFixed(2)}`, color: '#e11d48', dx: 6, dy: -6 }],
    );
  }
  if (scene === 4) {
    const stop = info.stop === 1 && ph === 1;
    return plot(
      [
        { pts: ELASTIC, color: '#cbd5e1', w: 1.5 },
        { pts: CUR.pts, color: '#1f2a44' },
      ],
      [info.w, info.P],
      <p className="text-[10px] leading-tight text-ink-dim">
        {stop ? '荷重で刻むと、ここで答えが出ない(×)' : ph === 2 ? '曲がりで刻めば、頂上の先も追える' : '荷重を刻んで押す'}
      </p>,
      [{ at: [CUR.wPeak, CUR.peak], text: `耐力 ${CUR.peak.toFixed(2)}`, color: '#e11d48', dx: 6, dy: -6 }],
    );
  }
  if (scene === 5) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">3つの道の答え(座屈の力を 1)</p>
          <table className="mt-0.5 w-full text-[11px] leading-snug">
            <tbody>
              <tr>
                <td className="pr-1">① 別途照査</td>
                <td className="text-right text-[10.5px] font-bold">応力(座屈は設計の式で)</td>
              </tr>
              <tr>
                <td className="pr-1">② 線形固有値座屈</td>
                <td className="num text-right font-bold">1.00</td>
              </tr>
              <tr>
                <td className="pr-1">③ GMNIA</td>
                <td className="num text-right font-bold text-yield">{CUR.peak.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
          <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">③ は残留応力ありの値(なしなら {CUR0.peak.toFixed(2)})</p>
        </div>
      </div>
    );
  }
  return null;
}

/** 方法ごとに、入っているもの */
function CompareTable() {
  const rows: [string, string, string, string, string][] = [
    ['① 別途照査', '弾性', '微小変位', 'なし', 'FEM は応力だけ。座屈は設計の式の許容値と比べる'],
    ['② 線形固有値座屈', '弾性', 'まっすぐ', 'なし', '理想の柱の倍率 α_cr と座屈の形。低減なし'],
    ['GNIA', '弾性', '大変形', 'あり', '曲がり方。この柱では降伏がないので頂上(耐力)は出ない(弾性で頂上が出る座屈もある)'],
    ['GMNA', '弾塑性', '大変形', 'なし', '荷重が曲げる向きの壊れ方は出る。きっかけのない座屈は出ない'],
    ['③ GMNIA', '弾塑性', '大変形', 'あり', '耐力(頂上)。低減率は使わず、計算で出す'],
  ];
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="text-xs font-bold text-ink-dim">何が入っているか</p>
      <table className="mt-1 w-full text-[12px] leading-snug">
        <thead>
          <tr className="text-[11px] text-ink-dim">
            <th className="text-left font-normal" />
            <th className="px-1 font-bold">材料</th>
            <th className="px-1 font-bold">形</th>
            <th className="px-1 font-bold">初期不整</th>
            <th className="text-left font-bold">出るもの</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-t border-studio-700">
              <td className="py-0.5 pr-1 font-bold">{r[0]}</td>
              <td className="whitespace-nowrap px-0.5 text-center text-[11px]">{r[1]}</td>
              <td className="whitespace-nowrap px-0.5 text-center text-[11px]">{r[2]}</td>
              <td className="whitespace-nowrap px-0.5 text-center text-[11px]">{r[3]}</td>
              <td className="text-[11px]">{r[4]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] leading-relaxed text-ink-dim">GNIA と GMNA は、③ GMNIA の材料(降伏・大変形・初期不整)のどれか1つが欠けたもの。GMNA は実務でよく使われ、別途照査と組み合わせます。「別途照査」は、FEM の応力を設計の式(局部座屈・全体座屈の許容値)と比べる方法。座屈そのものは FEM の中で起きていないので、比べる応力の取り方(どこの、どの応力か)を必ず確かめます。設計の式の低減率は、実験と、GMNIA のような解析から決められた下側の線です。</p>
    </div>
  );
}

/** よくある問い(横の欄) */
function QA({ q, a }: { q: string; a: ReactNode }) {
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="text-xs font-bold text-comp">Q. {q}</p>
      <div className="mt-1 text-[12.5px] leading-relaxed">{a}</div>
    </div>
  );
}

const SIDE: Record<number, ReactNode> = {
  7: (
    <QA
      q="GMNIA や初期不整は、6項目のどれ?"
      a={
        <>
          項目は<b>「座屈の評価」</b>(① 別途照査 / ② 線形固有値座屈 / ③ FEM の中で)と<b>「初期不整」</b>(考慮する / しない)の2つです。<b>GMNIA は項目ではなく、③ を選んだときの組み合わせの名前</b>です(材料 = 弾塑性、形 = 大変形、初期不整 = 考慮する)。初期不整だけを入れない GMNA もよく使われます(② と ③ の間)。荷重が曲げる向きの壊れ方は出ますが、きっかけのない座屈は出ないので、別途照査と組み合わせます。
        </>
      }
    />
  ),
  1: (
    <>
      <QA q="線形固有値座屈は、弾性を前提にした全体座屈・局部座屈の値?" a={<>はい。材料は弾性、形はまっすぐの理想の構造の<b>弾性座屈荷重</b>です。モデルに板があれば局部座屈、部材全体なら全体座屈の倍率が、形(モード)ごとに出ます。低減(降伏・不整による強さの低下)はかかっていない<b>理想の値</b>です。柱の全体座屈では現実の強さはこれより下、薄い板の局部座屈では座屈の後の余力で上回ることもあります。</>} />
      <Steps title="線形固有値座屈" steps={[['倍率', String.raw`\alpha_{cr}=\dfrac{P_{\text{座屈}}}{P_{\text{基準}}}`, 'd4'], ['柱なら', String.raw`P_{\text{座屈}}=\dfrac{\pi^2EI}{L^2}`]]} note="FEM では、押す力で横に柔らかくなる効果(幾何剛性)を使って求めます。" />
    </>
  ),
  2: (
    <>
      <QA q="初期不整は、初期ひずみのこと?" a={<>いいえ。<b>はじめの曲がり(初期たわみ。形の不整)</b>と<b>残留応力(材料の中に残る力)</b>の2つです。ソフトによっては残留応力を「初期応力」として入れます。</>} />
      <Steps title="はじめの曲がりの増え方(弾性)" steps={[['真ん中のずれ', String.raw`\dfrac{e_0}{1-P/P_{\text{座屈}}}`]]} note="e0 は はじめの曲がり。押す力が座屈の力の半分なら 2 倍(前半と同じ増え方)。" />
    </>
  ),
  3: (
    <>
      <QA q="GMNIA は、低減率をかけた座屈応力を使う解析?" a={<>いいえ。低減率を使うのは<b>別途照査</b>(設計の式の許容値と FEM の応力を比べる)の方です。GMNIA は<b>低減率を使わず</b>、初期不整・大変形・降伏を入れて押し、耐力を計算で直接出します。理論の値より下がる分(低減)が、計算の中で自然に出ます。</>} />
      <Steps title="頂上(耐力)" steps={[['頂上', String.raw`P \approx P_{\text{座屈}}\times\dfrac{\text{残る曲げの硬さ}}{EI}`]]} note="真ん中の断面で降伏が広がると、残る曲げの硬さ(戻す力の上限)が下がる。この柱では頂上で押す力 58%・上限 60% とほぼ一致。頂上の先を追うには、荷重ではなく変位で刻む(補足)。" />
    </>
  ),
  5: <CompareTable />,
};

function More() {
  return (
    <button onClick={() => openDerivation('mx-buck')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
      ▶ 補足: 座屈の解析をくわしく
      <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">初期のゆがみの入れ方・残留応力・報告書で見る所</span>
    </button>
  );
}

export default function Stage5() {
  const [scene, setScene] = useState(0);
  const [lab, setLab] = useState<Lab5>({ lam: 1, e0: 0.001, plastic: true, w: 0.003, rs: RS });
  const [info, setInfo] = useState<Stage5Show['info']>({ phase: -1, P: 0, w: 0, stop: 0, mode: 0, keep: 1, tug: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const s = new Stage5Show(c);
      return s;
    },
    (sh) => {
      const i = sh.info;
      setInfo((o) => (o.phase === i.phase && Math.abs(o.P - i.P) < 0.004 && Math.abs(o.w - i.w) < 0.0002 && o.stop === i.stop && Math.abs(o.tug - i.tug) < 0.01 ? o : { ...i }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const inner = MAIN[scene];
  const change = (p: Partial<Lab5>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) show.current.lab = next;
  };
  const cur = useMemo(() => gmniaCurve(lab.lam, lab.e0, 70, Math.max(0.03, 30 * lab.e0), lab.rs), [lab.lam, lab.e0, lab.rs]);
  const pe = peOf(lab.lam);
  const el: [number, number][] = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => {
        const P = (Math.min(pe, 1.2) * 0.98 * i) / 59;
        return [elasticW(lab.lam, lab.e0, P), P] as [number, number];
      }),
    [lab.lam, lab.e0, pe],
  );
  const xs = Math.max(0.03, 30 * lab.e0);
  const P = lab.plastic ? (cur.pts.find(([w]) => w >= lab.w)?.[1] ?? cur.pts[cur.pts.length - 1][1]) : Math.min(0.999 * pe, (pe * lab.w) / (lab.e0 + lab.w));
  return (
    <StoryShell
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond="簡略 GMNIA(真ん中の断面を繊維で解く)"
      overlay={<Overlay scene={inner} info={info} />}
      hint="曲がりは見やすく誇張しています(押す力と耐力は計算値。色は真ん中の断面の計算からの近似)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {SIDE[inner]}
          {inner !== 6 && <More />}
          {inner !== 6 && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
              <Chip color="#1f2a44" text="押す力" />
              <Chip color="#0284c7" text="圧縮" />
              <Chip color="#ea580c" text="引張" />
              <Chip color="#e11d48" text="降伏・座屈の形" />
            </div>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="条件">
            <div className="grid grid-cols-2 gap-1.5">
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => change({ plastic: v })}
                  aria-pressed={lab.plastic === v}
                  className={`rounded-lg border px-2 py-2 text-sm font-bold ${lab.plastic === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                >
                  {v ? '降伏も入れる(GMNIA)' : '弾性のまま'}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <LabSlider label="細長さ λ̄" hint="大きいほど細長い。1 で座屈の力 = 降伏の力" value={lab.lam} min={0.5} max={1.5} step={0.05} show={lab.lam.toFixed(2)} color="#6d28d9" onChange={(v) => change({ lam: v })} />
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                {([0, RS] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => change({ rs: v })}
                    aria-pressed={lab.rs === v}
                    className={`rounded-lg border px-2 py-1.5 text-[13px] font-bold ${lab.rs === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                  >
                    {v ? '残留応力あり(0.3σy)' : '残留応力なし'}
                  </button>
                ))}
              </div>
              <LabSlider label="はじめの曲がり" hint="柱の長さに対する、真ん中のずれ" value={lab.e0} min={0.0005} max={0.004} step={0.0005} show={`L / ${Math.round(1 / lab.e0)}`} color="#6d28d9" onChange={(v) => change({ e0: v })} />
              <LabSlider label="曲がり(変位で押す)" hint="曲がりを増やしながら、釣り合う押す力を求める" value={lab.w} min={0} max={xs} step={xs / 200} show={`L / ${lab.w > 0 ? Math.round(1 / lab.w) : '∞'}`} color="#1f2a44" onChange={(v) => change({ w: v })} />
            </div>
          </Card>
          <Card title="答え">
            <MiniPlot
              xs={xs}
              ys={Math.min(1.25, Math.max(1.05, pe * 1.05))}
              xl="曲がり"
              yl="押す力(降伏の力 = 1)"
              lines={[
                { pts: [[0, 1], [xs, 1]], color: '#e11d48', dash: true, w: 1 },
                { pts: [[0, pe], [xs, pe]], color: '#6d28d9', dash: true, w: 1 },
                { pts: el, color: lab.plastic ? '#cbd5e1' : '#1f2a44', w: lab.plastic ? 1.5 : 2 },
                ...(lab.plastic ? [{ pts: cur.pts, color: '#1f2a44' }] : []),
              ]}
              dot={[lab.w, P]}
              marks={lab.plastic ? [{ at: [cur.wPeak, cur.peak], text: `耐力 ${cur.peak.toFixed(2)}`, color: '#e11d48', dx: 6, dy: -6 }] : []}
            />
            <dl className="mt-1 space-y-1 text-sm">
              <Row k="いまの押す力" v={P.toFixed(2)} big />
              <Row k="座屈の力(線形固有値)" v={pe.toFixed(2)} />
              <Row k="耐力(GMNIA)" v={cur.peak.toFixed(2)} />
              <Row k="縁が初めて降伏(ペリーの式)" v={perry(lab.lam, lab.e0).toFixed(2)} />
            </dl>
            <p className="mt-1 text-xs text-ink-dim">紫の点線: 座屈の力、赤の点線: 降伏の力(どれも降伏の力を 1 とした比)。</p>
          </Card>
        </div>
      }
      note="柱: 溶接 H-300×300×10×15、両端ピン、弱軸まわり。鋼は完全弾塑性。はじめの曲がりはサインの形。残留応力はフランジの先 0.3σy の圧縮・真ん中 0.3σy の引張の直線(模式的な分布。ウェブは 0)。降伏も入れた答えは、柱がサインの形のまま曲がるとして、真ん中の断面を繊維に分けて「押す力 × ずれ = 断面が出せる曲げ」を解いた簡略計算(本物の GMNIA は柱を要素に分けて全体を解く)。座屈の力 = π²EI/L²、細長さ λ̄ = √(降伏の力 ÷ 座屈の力)。"
    />
  );
}

function Row({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt>{k}</dt>
      <dd className={`num font-bold ${big ? 'text-xl' : 'text-base'}`}>{v}</dd>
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

/** 旧映像6 の実験室(章の映像で使う) */
function Lab6View({ show }: { show: RefObject<ShowBase | null> }) {
  const [lab, setLab] = useState<Lab5>({ lam: 1, e0: 0.001, plastic: true, w: 0.003, rs: RS });
  const change = (p: Partial<Lab5>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Stage5Show).lab = next;
  };
  const cur = useMemo(() => gmniaCurve(lab.lam, lab.e0, 70, Math.max(0.03, 30 * lab.e0), lab.rs), [lab.lam, lab.e0, lab.rs]);
  const pe = peOf(lab.lam);
  const el: [number, number][] = useMemo(
    () =>
      Array.from({ length: 60 }, (_, i) => {
        const P = (Math.min(pe, 1.2) * 0.98 * i) / 59;
        return [elasticW(lab.lam, lab.e0, P), P] as [number, number];
      }),
    [lab.lam, lab.e0, pe],
  );
  const xs = Math.max(0.03, 30 * lab.e0);
  const P = lab.plastic ? (cur.pts.find(([w]) => w >= lab.w)?.[1] ?? cur.pts[cur.pts.length - 1][1]) : Math.min(0.999 * pe, (pe * lab.w) / (lab.e0 + lab.w));
  return (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="条件">
            <div className="grid grid-cols-2 gap-1.5">
              {([false, true] as const).map((v) => (
                <button
                  key={String(v)}
                  onClick={() => change({ plastic: v })}
                  aria-pressed={lab.plastic === v}
                  className={`rounded-lg border px-2 py-2 text-sm font-bold ${lab.plastic === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                >
                  {v ? '降伏も入れる(GMNIA)' : '弾性のまま'}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <LabSlider label="細長さ λ̄" hint="大きいほど細長い。1 で座屈の力 = 降伏の力" value={lab.lam} min={0.5} max={1.5} step={0.05} show={lab.lam.toFixed(2)} color="#6d28d9" onChange={(v) => change({ lam: v })} />
              <div className="mb-2 grid grid-cols-2 gap-1.5">
                {([0, RS] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => change({ rs: v })}
                    aria-pressed={lab.rs === v}
                    className={`rounded-lg border px-2 py-1.5 text-[13px] font-bold ${lab.rs === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
                  >
                    {v ? '残留応力あり(0.3σy)' : '残留応力なし'}
                  </button>
                ))}
              </div>
              <LabSlider label="はじめの曲がり" hint="柱の長さに対する、真ん中のずれ" value={lab.e0} min={0.0005} max={0.004} step={0.0005} show={`L / ${Math.round(1 / lab.e0)}`} color="#6d28d9" onChange={(v) => change({ e0: v })} />
              <LabSlider label="曲がり(変位で押す)" hint="曲がりを増やしながら、釣り合う押す力を求める" value={lab.w} min={0} max={xs} step={xs / 200} show={`L / ${lab.w > 0 ? Math.round(1 / lab.w) : '∞'}`} color="#1f2a44" onChange={(v) => change({ w: v })} />
            </div>
          </Card>
          <Card title="答え">
            <MiniPlot
              xs={xs}
              ys={Math.min(1.25, Math.max(1.05, pe * 1.05))}
              xl="曲がり"
              yl="押す力(降伏の力 = 1)"
              lines={[
                { pts: [[0, 1], [xs, 1]], color: '#e11d48', dash: true, w: 1 },
                { pts: [[0, pe], [xs, pe]], color: '#6d28d9', dash: true, w: 1 },
                { pts: el, color: lab.plastic ? '#cbd5e1' : '#1f2a44', w: lab.plastic ? 1.5 : 2 },
                ...(lab.plastic ? [{ pts: cur.pts, color: '#1f2a44' }] : []),
              ]}
              dot={[lab.w, P]}
              marks={lab.plastic ? [{ at: [cur.wPeak, cur.peak], text: `耐力 ${cur.peak.toFixed(2)}`, color: '#e11d48', dx: 6, dy: -6 }] : []}
            />
            <dl className="mt-1 space-y-1 text-sm">
              <Row k="いまの押す力" v={P.toFixed(2)} big />
              <Row k="座屈の力(線形固有値)" v={pe.toFixed(2)} />
              <Row k="耐力(GMNIA)" v={cur.peak.toFixed(2)} />
              <Row k="縁が初めて降伏(ペリーの式)" v={perry(lab.lam, lab.e0).toFixed(2)} />
            </dl>
            <p className="mt-1 text-xs text-ink-dim">紫の点線: 座屈の力、赤の点線: 降伏の力(どれも降伏の力を 1 とした比)。</p>
          </Card>
        </div>
  );
}

type Info6 = Stage5Show['info'];
/** 旧映像6 のアダプター。at は旧映像6 の場面の順(MAIN の順: 0 綱引き・1 3つの道から選ぶ・2 FEM は応力だけ・3 理想の柱・4 初期不整・5 GMNIA・6 答えが違う・7 実験室) */
export const SEG6: Segment<Info6> = {
  make: (c) => new Stage5Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Stage5Show).info }),
  same: (o, i) => o.phase === i.phase && Math.abs(o.P - i.P) < 0.004 && Math.abs(o.w - i.w) < 0.0002 && o.stop === i.stop && Math.abs(o.tug - i.tug) < 0.01,
  info0: { phase: -1, P: 0, w: 0, stop: 0, mode: 0, keep: 1, tug: 0 },
  overlay: (at, info) => <Overlay scene={MAIN[at]} info={info} />,
  side: (at) => {
    const inner = MAIN[at];
    return (
      <>
        {SIDE[inner]}
        {inner !== 6 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-xl border border-studio-700 px-3 py-2 text-xs">
            <Chip color="#1f2a44" text="押す力" />
            <Chip color="#0284c7" text="圧縮" />
            <Chip color="#ea580c" text="引張" />
            <Chip color="#e11d48" text="降伏・座屈の形" />
          </div>
        )}
      </>
    );
  },
  Lab: ({ show }) => <Lab6View show={show} />,
};
/** 旧映像6 の場面の文(MAIN の順) */
export const SCENES6: SceneText[] = SCENES;
