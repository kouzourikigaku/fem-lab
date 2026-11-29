import { useState, type RefObject } from 'react';
import type { Segment } from '../chapters/ChapterStory.tsx';
import type { ShowBase } from '../three/kit.ts';
import type { ReactNode } from 'react';
import { Stage8Show, VIEW0 } from '../three/stage8.ts';
import type { GateView } from '../three/stage8.ts';
import { Card, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';

/** 中の場面(Stage8Show の番号 0〜5)。0〜2 は15章「解析の名前を読む」へ移した(2026-11-25)ので、14章 では使わない */
const ALL_SCENES: SceneText[] = [
  {
    kicker: '報告書の1行目',
    head: '「シェル FEM による弾塑性解析」で分かること',
    body: '報告書の最初によくある1行です。分かるのは「板をシェルで表し、降伏まで入れた」ことだけ。形の変化を入れたか、座屈をどう扱ったか、初期のゆがみを入れたかは、この1行からは分かりません。',
  },
  {
    kicker: '6つの確認',
    head: '何をどこまで再現したかは、「6項目」で分かる',
    body: 'モデル(要素)・材料・形・荷重と時間・座屈の扱い・初期のゆがみ。この6つを確かめれば、その解析が何を再現し、何を再現していないかが分かります。あわせて、支え方・メッシュ・どの応力を読んだかも見ます。',
  },
  {
    kicker: '2つの道',
    head: '座屈は「別に照査」か「FEM の中で起こす」か',
    body: '座屈の扱いには2つの道があります。FEM で応力を出し、設計の式で計算した座屈の許容値と比べる道。FEM の中で降伏と座屈を起こさせ、耐力そのものを出す道。答えの意味も、確かめる所も違います。',
  },
  {
    kicker: '課題 → 手法',
    head: '知りたいことから、「解析を選ぶ」',
    body: '知りたいことで、選ぶ解析が決まります。ふだんの照査なら線形静的、壊れるまでの余力なら GMNIA、地震なら揺れの解析。合わない解析は、細かくしても答えになりません。',
  },
  {
    kicker: '協議で聞く',
    head: '協議では、まず「4つの質問」から',
    body: 'まず4つ聞きます。何を知るための解析か。6項目はどうしたか。座屈はどう扱ったか。結果は、どこの、どの値か。',
  },
  {
    kicker: '実験室',
    head: '解析を組み立てて、見えるものを確かめる',
    body: '6つの項目を選ぶと、呼び名と、分かること・分からないことが出ます。報告書の解析を、ここで組み立ててみてください。',
  },
];

/** 14章 で見せる場面: 課題 → 手法、協議で聞く、実験室 */
const MAIN = [3, 4, 5];
const SCENES = MAIN.map((i) => ALL_SCENES[i]);

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

const CHECK: [string, string][] = [
  ['① モデル', 'ビーム / シェル / ソリッド / 混在'],
  ['② 材料', '線形弾性 / 弾塑性'],
  ['③ 形', '小さな変形 / 形の非線形'],
  ['④ 荷重と時間', '静的 / 動的(揺れ)'],
  ['⑤ 座屈', '別途照査 / 固有値座屈 / 非線形で起こす'],
  ['⑥ 初期のゆがみ', 'なし / あり'],
];

function Overlay({ scene, info }: { scene: number; info: Stage8Show['info'] }) {
  const ph = info.phase;
  if (ph < 0) return null;
  if (scene === 0) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">報告書</p>
          <p className="text-[13px] font-bold">「シェル FEM による弾塑性解析」</p>
          {ph >= 1 && <p className="mt-0.5 text-[11px] leading-snug text-yield">分かるのは ① モデルと ② 材料だけ。残りの4つは書かれていない</p>}
        </div>
      </div>
    );
  }
  if (scene === 1) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <ul className="space-y-0.5">
            {CHECK.map(([h, b], i) => (
              <li key={h} className={`text-[11px] leading-tight ${i === info.step ? 'font-bold text-comp' : i < info.step ? 'text-ink' : 'text-ink-dim'}`}>
                {i < info.step ? '✓ ' : ''}
                {h}: {b}
              </li>
            ))}
            <li className={`text-[11px] leading-tight ${info.step === 6 ? 'font-bold text-comp' : 'text-ink-dim'}`}>+ 支え方・メッシュ・どの応力を読んだか</li>
          </ul>
        </div>
      </div>
    );
  }
  if (scene === 2) {
    return (
      <div className={box}>
        <div className={`${card} ${ph === 0 ? 'border-sky-300' : 'border-studio-600'}`}>
          <p className="text-[11px] font-bold" style={{ color: '#0284c7' }}>
            道1: 別途照査
          </p>
          <p className="text-[11px] leading-snug">FEM(多くは線形)の応力 ≦ 設計の式の座屈の許容値</p>
          <p className="text-[10px] leading-tight text-ink-dim">確かめる所: どこの、どの応力と比べたか</p>
        </div>
        <div className={`${card} ${ph === 1 ? 'border-rose-300' : 'border-studio-600'}`}>
          <p className="text-[11px] font-bold" style={{ color: '#e11d48' }}>
            道2: FEM の中で座屈させる
          </p>
          <p className="text-[11px] leading-snug">材料と形の非線形 + 初期のゆがみ → 耐力(荷重の倍率)</p>
          <p className="text-[10px] leading-tight text-ink-dim">確かめる所: ゆがみの形と大きさ、頂上を越えたか</p>
        </div>
      </div>
    );
  }
  if (scene === 3) {
    const T: [string, string][] = [
      ['ふだんの応力の照査', 'シェル + 線形静的。座屈の安全は設計の式で別途照査(固有値座屈は座屈が始まる倍率の目安で、照査の代わりではない)'],
      ['座屈の余裕', '線形固有値座屈で倍率 α_cr と座屈の形。理想化したモデル(まっすぐ・弾性)で座屈が始まる倍率で、最終の耐力や安全率とは別'],
      ['壊れるまでの余力', '材料 + 形の非線形 + 初期のゆがみ(GMNIA)。解析の耐力を設計でどう扱うかも決める'],
      ['地震で揺れたとき', '固有値解析 → 応答スペクトル、または時刻歴(水の付加質量も)'],
      ['骨組み全体を早く', 'ビーム(局部の板の様子は別に見る)'],
    ];
    const [h, b] = T[Math.min(4, info.step)];
    return (
      <div className={box}>
        <div className={`${card} border-violet-300`}>
          <p className="text-[11px] font-bold" style={{ color: '#6d28d9' }}>
            知りたいこと: {h}
          </p>
          <p className="text-[12px] leading-snug">→ {b}</p>
        </div>
      </div>
    );
  }
  if (scene === 4) {
    const Q = ['何を知るための解析か', '6項目は、それぞれどうしたか', '座屈は別途照査か、FEM の中で起こしたか', '結果の値は、どこの、どの応力か(平均した値か)'];
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink">最初に聞く4つ</p>
          <ol className="mt-0.5 list-decimal pl-4 text-[11.5px] leading-snug">
            {Q.map((q, i) => (
              <li key={q} className={i === info.step ? 'font-bold text-comp' : i < info.step ? 'text-ink' : 'text-ink-dim'}>
                {q}
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  }
  return null;
}

/** 実験室の選択 */
interface Pick {
  el: 'beam' | 'shell' | 'solid';
  mat: 'el' | 'pl';
  geo: 'small' | 'nl';
  imp: boolean;
  eig: boolean;
  dyn: 'static' | 'modal' | 'th';
}

/** 組み合わせの呼び名と、再現できるもの */
function judge(p: Pick) {
  const plate = p.el !== 'beam';
  let name: string;
  // 応答スペクトル解析は弾性・微小変位が前提(モードの重ね合わせ)。材料・形の非線形を選んでも、その分は入らない
  const modal = p.dyn === 'modal';
  const nlTh = p.dyn === 'th' && (p.mat === 'pl' || p.geo === 'nl');
  if (p.dyn !== 'static') name = modal ? '固有値解析 + 応答スペクトル解析(弾性・微小変位)' : nlTh ? '非線形の時刻歴応答解析' : '線形の時刻歴応答解析';
  else if (p.mat === 'el' && p.geo === 'small') name = p.eig ? '線形静的解析 + 線形固有値座屈解析' : '線形静的解析';
  else if (p.mat === 'pl' && p.geo === 'small') name = '弾塑性解析(材料の非線形)';
  else if (p.mat === 'el' && p.geo === 'nl') name = p.imp ? '弾性の非線形座屈解析(初期のゆがみあり)' : '幾何学的非線形解析(弾性)';
  else name = p.imp ? '材料・幾何の非線形 + 初期のゆがみ(GMNIA)' : '材料・幾何の非線形(初期のゆがみなし)';
  const rows: [string, string, string][] = [
    ['全体の変形と断面力', '○', ''],
    ['板の中の応力', p.el === 'beam' ? '×' : p.el === 'solid' ? '◎' : '○', p.el === 'beam' ? '線の要素には板がない' : p.el === 'solid' ? '板厚の方向まで' : ''],
    ['降伏と力の回り方', modal ? '×' : p.mat === 'pl' ? (p.el === 'beam' ? '△' : '○') : '×', modal ? '応答スペクトルは弾性が前提' : p.mat === 'pl' ? (p.el === 'beam' ? 'ファイバーや塑性ヒンジが要る' : '') : '材料が弾性のまま'],
    ['座屈の倍率(理想の値)', p.eig ? '○' : '×', p.eig ? 'まっすぐ・弾性の理想の値(低減なし)' : ''],
    ['局部座屈(板の波打ち)', plate && (p.eig || (!modal && p.geo === 'nl')) ? '○' : '×', !plate ? '板がない' : p.eig || (!modal && p.geo === 'nl') ? '' : '座屈の扱いがない'],
    [
      'モデルに入れた壊れ方での耐力(限界の荷重)',
      modal ? '×' : p.dyn === 'th' && (p.mat === 'pl' || p.geo === 'nl') ? '△' : p.mat === 'pl' && p.geo === 'nl' && p.imp ? (p.el === 'beam' ? '△' : '○') : p.mat === 'pl' || p.geo === 'nl' ? '△' : '×',
      modal
        ? '応答スペクトルは弾性・微小変位が前提'
        : p.dyn === 'th' && (p.mat === 'pl' || p.geo === 'nl')
          ? '選んだ揺れに対する応答まで。限界(崩壊する揺れの大きさ)は、揺れを段階的に大きくする解析などで別に探す'
        : p.mat === 'pl' && p.geo === 'nl' && p.imp
          ? p.el === 'beam'
            ? '部材全体の座屈まで。断面の降伏の入れ方(ファイバー・塑性ヒンジ)を確かめる。局部座屈は入らない'
            : '局部座屈も含め、モデルに入れた壊れ方の範囲で(溶接部の割れなどは別)'
          : p.mat === 'pl' && p.geo === 'nl'
            ? 'ゆがみがないと座屈を拾えないことがある'
            : p.mat === 'pl'
              ? '座屈が先に来る部材では大きめに出る'
              : p.geo === 'nl'
                ? '形の非線形だけで決まる頂上(浅いアーチの飛び移りなど)は、頂上を越えて追う解き方(弧長法など)で出せる。降伏が先に来る柱・板では、降伏で決まる耐力は出ない(大きめに出る)'
                : '',
    ],
    ['揺れ(固有周期・地震の応答)', p.dyn === 'static' ? '×' : p.dyn === 'modal' ? '○' : '◎', p.dyn === 'modal' ? '最大値の目安(同じ時刻の値ではない)' : p.dyn === 'th' ? '時間ごとの応答' : ''],
  ];
  const warn: string[] = [];
  if (modal && (p.mat === 'pl' || p.geo === 'nl')) warn.push('応答スペクトル解析は弾性・微小変位が前提。降伏・大変形まで入れるなら時刻歴応答解析(11章)');
  if (modal && p.imp && p.mat === 'el' && p.geo === 'small') warn.push('初期不整は最初の形として入る。ただし揺れの中で曲がりが大きくなる効果(形の非線形)は入らない');
  if (p.dyn === 'th' && (p.mat === 'pl' || p.geo === 'nl')) warn.push('時刻歴は、選んだ揺れの記録に対する応答。どこまで耐えるか(限界)は、揺れを段階的に大きくして解くなどで別に調べる');
  if (p.mat === 'pl' && p.geo === 'small') warn.push('弾塑性だけでは座屈は出てこない(7章・6)');
  if (p.geo === 'nl' && !p.imp && p.dyn === 'static') warn.push('完全な形のまま押すと、座屈せずに進むことがある(8章)');
  if (p.el === 'beam' && p.eig) warn.push('ビームでは局部座屈の倍率は出ない');
  if (p.el === 'solid') warn.push('薄い板は層と要素の種類に注意(硬すぎる答え)');
  return { name, rows, warn };
}

function view(p: Pick): GateView {
  // 応答スペクトルは弾性・微小変位の解析なので、降伏と大変形の波打ちは描かない(判定表と同じ扱い)
  const modal = p.dyn === 'modal';
  return {
    ...VIEW0,
    water: 1,
    mesh: p.el === 'beam' ? 0 : 1,
    beam: p.el === 'beam' ? 1 : 0,
    color: 1,
    def: 1,
    yieldA: p.mat === 'pl' && !modal ? 1 : 0,
    wave: p.el !== 'beam' && (p.eig || (p.geo === 'nl' && !modal)) ? 1 : 0,
    imp: p.imp ? 1 : 0,
    sway: p.dyn !== 'static' ? 1 : 0,
  };
}

function Seg<T extends string | boolean>(props: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="mt-2 first:mt-0">
      <p className="text-sm font-bold">{props.label}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        {props.options.map(([v, l]) => (
          <button
            key={String(v)}
            onClick={() => props.onChange(v)}
            aria-pressed={props.value === v}
            className={`rounded-lg border px-2.5 py-1.5 text-[13px] font-bold ${props.value === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

const SIDE: Record<number, ReactNode> = {
  1: (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2 text-[12px] leading-relaxed">
      <p className="text-xs font-bold text-ink-dim">あわせて確かめる3つ</p>
      <p>・支え方とつなぎ方(ピンか固定か。答えが数倍変わる)</p>
      <p>・メッシュの細かさと、角や点の荷重の所の値(6章)</p>
      <p>・どの応力を読んだか(ミーゼス・主応力・断面力。平均した値か)</p>
    </div>
  ),
};

export default function Stage8() {
  const [scene, setScene] = useState(0);
  const [pick, setPick] = useState<Pick>({ el: 'shell', mat: 'pl', geo: 'small', imp: false, eig: false, dyn: 'static' });
  const [info, setInfo] = useState<Stage8Show['info']>({ phase: -1, step: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const sh = new Stage8Show(c);
      sh.lab = { view: view(pick) };
      return sh;
    },
    (sh) => {
      const i = sh.info;
      setInfo((o) => (o.phase === i.phase && o.step === i.step ? o : { ...i }));
    },
  );
  const go = (n: number) => {
    const next = Math.max(0, Math.min(SCENES.length - 1, n));
    setScene(next);
    show.current?.setScene(next);
  };
  const inner = MAIN[scene];
  const change = (p: Partial<Pick>) => {
    const next = { ...pick, ...p };
    setPick(next);
    if (show.current) show.current.lab = { view: view(next) };
  };
  const j = judge(pick);
  return (
    <StoryShell
      film={10}
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      overlay={<Overlay scene={inner} info={info} />}
      hint="鋼板の色・変形・波・揺れはすべて模式図です(計算値ではありません)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        <>
          {SIDE[inner]}
          {inner <= 4 && (
            <button onClick={() => openDerivation('rd-check')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
              ▶ 補足: 報告書の読み方
              <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">チェック表と、課題 → 手法の対応</span>
            </button>
          )}
        </>
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="解析を組み立てる">
            <Seg label="要素" value={pick.el} options={[['beam', 'ビーム'], ['shell', 'シェル'], ['solid', 'ソリッド']]} onChange={(v) => change({ el: v })} />
            <Seg label="材料" value={pick.mat} options={[['el', '線形弾性'], ['pl', '弾塑性']]} onChange={(v) => change({ mat: v })} />
            <Seg label="形" value={pick.geo} options={[['small', '微小変位'], ['nl', '大変形']]} onChange={(v) => change({ geo: v })} />
            <Seg label="荷重と時間" value={pick.dyn} options={[['static', '静的'], ['modal', '固有値 + スペクトル'], ['th', '時刻歴']]} onChange={(v) => change({ dyn: v })} />
            <Seg label="座屈の評価: 線形固有値座屈も解く" value={pick.eig} options={[[false, 'いいえ'], [true, 'はい']]} onChange={(v) => change({ eig: v })} />
            <Seg label="初期不整(初期のゆがみ)" value={pick.imp} options={[[false, 'なし'], [true, 'あり']]} onChange={(v) => change({ imp: v })} />
          </Card>
          <Card title="この組み合わせ">
            <p className="text-lg font-bold text-comp">{j.name}</p>
            <table className="mt-2 w-full text-[13px] leading-snug">
              <tbody>
                {j.rows.map(([h, v, n]) => (
                  <tr key={h} className="border-t border-studio-700">
                    <td className="py-1 pr-2">{h}</td>
                    <td className={`w-8 text-center text-base font-bold ${v === '×' ? 'text-ink-dim' : v === '◎' || v === '○' ? 'text-comp' : 'text-gold'}`}>{v}</td>
                    <td className="py-1 text-[11px] text-ink-dim">{n}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {j.warn.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-[12px] font-bold text-yield">
                {j.warn.map((w) => (
                  <li key={w}>! {w}</li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-[11px] text-ink-dim">○ できる ◎ 得意 △ 条件つき × できない。座屈を「別途照査」にするなら、固有値座屈は「いいえ」のまま、FEM の応力を設計の式と比べます。</p>
          </Card>
        </div>
      }
      note="補剛材つきの鋼板(水をためる鋼製の水槽の側板)を単純にした模式図(側板と水平の補剛桁3本)。色・変形・座屈の波・揺れは、解析の種類で何が見えるようになるかを示す絵で、計算値ではありません。組み合わせの呼び名と ○ × は、一般的な扱いの目安です(ソフトや設定で変わることがあります)。"
    />
  );
}

/** 旧映像10 の実験室(章の映像で使う): 解析を組み立てて、見えるものと判定を確かめる */
function Lab10View({ show }: { show: RefObject<ShowBase | null> }) {
  const [pick, setPick] = useState<Pick>({ el: 'shell', mat: 'pl', geo: 'small', imp: false, eig: false, dyn: 'static' });
  const change = (p: Partial<Pick>) => {
    const next = { ...pick, ...p };
    setPick(next);
    if (show.current) (show.current as Stage8Show).lab = { view: view(next) };
  };
  const j = judge(pick);
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card title="解析を組み立てる">
        <Seg label="要素" value={pick.el} options={[['beam', 'ビーム'], ['shell', 'シェル'], ['solid', 'ソリッド']]} onChange={(v) => change({ el: v })} />
        <Seg label="材料" value={pick.mat} options={[['el', '線形弾性'], ['pl', '弾塑性']]} onChange={(v) => change({ mat: v })} />
        <Seg label="形" value={pick.geo} options={[['small', '微小変位'], ['nl', '大変形']]} onChange={(v) => change({ geo: v })} />
        <Seg label="荷重と時間" value={pick.dyn} options={[['static', '静的'], ['modal', '固有値 + スペクトル'], ['th', '時刻歴']]} onChange={(v) => change({ dyn: v })} />
        <Seg label="座屈の評価: 線形固有値座屈も解く" value={pick.eig} options={[[false, 'いいえ'], [true, 'はい']]} onChange={(v) => change({ eig: v })} />
        <Seg label="初期不整(初期のゆがみ)" value={pick.imp} options={[[false, 'なし'], [true, 'あり']]} onChange={(v) => change({ imp: v })} />
      </Card>
      <Card title="この組み合わせ">
        <p className="text-lg font-bold text-comp">{j.name}</p>
        <table className="mt-2 w-full text-[13px] leading-snug">
          <tbody>
            {j.rows.map(([h, v, n]) => (
              <tr key={h} className="border-t border-studio-700">
                <td className="py-1 pr-2">{h}</td>
                <td className={`w-8 text-center text-base font-bold ${v === '×' ? 'text-ink-dim' : v === '◎' || v === '○' ? 'text-comp' : 'text-gold'}`}>{v}</td>
                <td className="py-1 text-[11px] text-ink-dim">{n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {j.warn.length > 0 && (
          <ul className="mt-2 space-y-0.5 text-[12px] font-bold text-yield">
            {j.warn.map((w) => (
              <li key={w}>! {w}</li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[11px] text-ink-dim">○ できる ◎ 得意 △ 条件つき × できない。座屈を「別途照査」にするなら、固有値座屈は「いいえ」のまま、FEM の応力を設計の式と比べます。</p>
      </Card>
    </div>
  );
}

type Info10 = Stage8Show['info'];
/** 旧映像10 のアダプター。at は旧映像10 の場面の順(0 解析を選ぶ・1 協議の4つの質問・2 実験室)。中の番号は MAIN[at] */
export const SEG10: Segment<Info10> = {
  make: (c) => {
    const sh = new Stage8Show(c);
    sh.lab = { view: view({ el: 'shell', mat: 'pl', geo: 'small', imp: false, eig: false, dyn: 'static' }) };
    return sh;
  },
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Stage8Show).info }),
  same: (o, i) => o.phase === i.phase && o.step === i.step,
  info0: { phase: -1, step: 0 },
  overlay: (at, info) => <Overlay scene={MAIN[at]} info={info} />,
  side: (at) => <>{SIDE[MAIN[at]]}</>,
  Lab: ({ show }) => <Lab10View show={show} />,
};
/** 旧映像10 の場面の文(MAIN の順) */
export const SCENES10: SceneText[] = SCENES;
