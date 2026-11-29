import { useState } from 'react';
import { Stage8Show, VIEW0 } from '../three/stage8.ts';
import type { GateView } from '../three/stage8.ts';
import { Card, StoryShell, openDerivation, useShow } from '../ui/Story.tsx';
import type { SceneText } from '../ui/Story.tsx';
import { ITEMS } from '../ui/Series.tsx';

/**
 * 映像2「解析の名前を読む」: 「シェルモデルによる弾塑性大変形解析」を6つの項目に分ける。
 * 名前に出る3つ(要素・材料・形)→ 名前に出ない3つ(荷重と時間・初期不整・座屈の評価)→ 6項目の地図 → 名前を組み立てる実験室。
 * 3D は映像10 と同じ補剛材つきの鋼板(水槽の側板)(Stage8Show の中の場面 10〜12)。
 */

const SCENES: SceneText[] = [
  {
    kicker: '名前を分ける',
    head: '長い解析の名前を、「項目」に分けて読む',
    body: '報告書によくある名前です。「シェルモデル」は要素、「弾塑性」は材料、「大変形」は形のこと。解析の名前は、選んだものを並べただけです。',
  },
  {
    kicker: '名前に出ない3つ',
    head: '名前に出ないけれど、「選んでいる項目」がある',
    body: '名前に出ないけれど、選んでいる項目が3つあります。荷重と時間、初期不整、座屈の評価です。これらは協議で聞いて確かめます。',
  },
  {
    kicker: '6項目の地図',
    head: '「6つの項目」で、どんな解析かが決まる',
    body: '6つの項目には、それぞれ簡単な方と、もう一方があります。全部を簡単な方にしたのが線形静的解析です。この先の映像で、1つずつ比べます。',
  },
  {
    kicker: '実験室',
    head: '6項目を選んで、解析の名前を作る',
    body: '6つの項目を選ぶと、解析の名前と、名前に出ない項目が出ます。報告書の名前を、ここで組み立て直してみてください。',
  },
];

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';
const wide = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[66%] max-w-[380px] flex-col gap-1.5 sm:left-4';

/** 名前の3つの言葉と、その項目 */
const WORDS: [string, string, string][] = [
  ['シェルモデル', '要素', '板を面で表す'],
  ['弾塑性', '材料', '降伏まで入れる'],
  ['大変形', '形', '動いた形で計算する'],
];
const HIDDEN: [string, string][] = [
  ['荷重と時間', '静的 ⇔ 動的(揺れ)'],
  ['初期不整', '考慮しない ⇔ 考慮する'],
  ['座屈の評価', '別途照査 ⇔ 固有値座屈 ⇔ FEM の中で'],
];

function Overlay({ scene, info }: { scene: number; info: Stage8Show['info'] }) {
  if (info.phase < 0) return null;
  const st = info.step;
  if (scene === 0) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink-dim">報告書の解析の名前</p>
          <p className="text-[13.5px] font-bold leading-snug">
            {WORDS.map(([w], i) => (
              <span key={w}>
                <span className={st === i + 1 ? 'rounded bg-gold/20 text-gold' : st > i + 1 ? 'text-comp' : ''}>{w}</span>
                {i === 0 ? 'による' : ''}
              </span>
            ))}
            解析
          </p>
          {st >= 1 && (
            <ul className="mt-1 space-y-0.5">
              {WORDS.slice(0, Math.min(3, st)).map(([w, k, m], i) => (
                <li key={w} className={`text-[11.5px] leading-snug ${i === st - 1 ? 'font-bold' : 'text-ink-dim'}`}>
                  {w} = <b className="text-gold">{k}</b>: {m}
                </li>
              ))}
            </ul>
          )}
          {st >= 4 && <p className="mt-1 text-[11px] font-bold leading-snug text-yield">選ぶ項目は全部で6つ。あと3つは名前に出ていない</p>}
        </div>
      </div>
    );
  }
  if (scene === 1) {
    return (
      <div className={box}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink-dim">名前に出ない3つ</p>
          <ul className="mt-0.5 space-y-0.5">
            {HIDDEN.map(([h, b], i) => (
              <li key={h} className={`text-[11.5px] leading-snug ${i === st ? 'font-bold text-gold' : i < st ? 'text-ink' : 'text-ink-dim opacity-50'}`}>
                {h}: {b}
              </li>
            ))}
          </ul>
          {st >= 3 && <p className="mt-1 text-[11px] font-bold leading-snug text-comp">名前の3つ + この3つ = 6項目。協議では1つずつ聞く</p>}
        </div>
      </div>
    );
  }
  if (scene === 2) {
    return (
      <div className={wide}>
        <div className={`${card} border-studio-600`}>
          <p className="text-[11px] font-bold text-ink-dim">解析の名前の6項目</p>
          <table className="mt-0.5 w-full text-[11.5px] leading-snug">
            <thead>
              <tr className="text-[10px] text-ink-dim">
                <th className="text-left font-normal" />
                <th className={`text-left font-normal ${st >= 1 ? 'font-bold text-comp' : ''}`}>簡単な方</th>
                <th className="text-left font-normal">もう一方</th>
                <th className="hidden text-right font-normal sm:table-cell">映像</th>
              </tr>
            </thead>
            <tbody>
              {ITEMS.map((it) => (
                <tr key={it.k} className="border-t border-studio-700">
                  <td className="whitespace-nowrap pr-1.5 font-bold">{it.name}</td>
                  <td className={`pr-1 ${st >= 1 ? 'bg-comp/10 font-bold text-comp' : ''}`}>{it.a}</td>
                  <td>{it.b}</td>
                  <td className={`hidden text-right sm:table-cell ${st >= 2 ? 'font-bold text-gold' : 'text-ink-dim'}`}>{it.film}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {st >= 1 && <p className="mt-0.5 text-[11px] font-bold leading-snug text-comp">全部が簡単な方 = 線形静的解析(映像1)。要素はどれでもよい</p>}
          {st >= 2 && <p className="hidden text-[10.5px] leading-snug text-ink-dim sm:block">鋼の柱・板の座屈の耐力を FEM の中で出すには、弾塑性 + 大変形 + 初期不整をそろえる(GMNIA)</p>}
        </div>
      </div>
    );
  }
  return null;
}

/** 実験室の選択 */
interface NamePick {
  el: 'beam' | 'fiber' | 'shell' | 'solid';
  mat: 'el' | 'pl';
  geo: 'small' | 'large';
  imp: boolean;
  buck: 'sep' | 'eig' | 'fem';
  dyn: 'static' | 'spec' | 'th';
}

const EL_NAME = { beam: 'ビームモデル', fiber: 'ファイバーモデル', shell: 'シェルモデル', solid: 'ソリッドモデル' };

/** 選んだ6項目から、解析の名前・名前に出ない項目・注意を作る */
function nameOf(p: NamePick) {
  const allLeft = p.mat === 'el' && p.geo === 'small' && !p.imp && p.buck === 'sep' && p.dyn === 'static';
  const dynWord = p.dyn === 'spec' ? '応答スペクトル' : p.dyn === 'th' ? '時刻歴応答' : '';
  // 応答スペクトル解析は弾性・微小変位の解析。弾塑性・大変形を選んでも、その名前の解析にはならない
  // 初期不整は「最初の形」として線形の振動解析にも入れられるので、それだけでは成り立たなくはならない
  const specBad = p.dyn === 'spec' && (p.mat === 'pl' || p.geo === 'large' || p.buck === 'fem');
  const name = allLeft
    ? `${EL_NAME[p.el]}による線形静的解析`
    : specBad
      ? `${EL_NAME[p.el]}による応答スペクトル解析(弾性・微小変位。選んだ非線形は入らない)`
      : `${EL_NAME[p.el]}による${p.mat === 'pl' ? '弾塑性' : '弾性'}${p.geo === 'large' ? '大変形' : ''}${dynWord}解析`;
  const hidden: string[] = [];
  if (!allLeft && p.geo === 'small') hidden.push('形: 微小変位(省かれることが多い)');
  if (!allLeft && p.dyn === 'static') hidden.push('荷重と時間: 静的(省かれることが多い)');
  hidden.push(`初期不整: ${p.imp ? '考慮する' : '考慮しない'}`);
  hidden.push(`座屈の評価: ${p.buck === 'sep' ? '別途照査(設計の式で)' : p.buck === 'eig' ? '線形固有値座屈も解く' : 'FEM の中で解く'}`);
  const warn: string[] = [];
  if (p.buck === 'fem' && !(p.mat === 'pl' && p.geo === 'large' && p.imp)) warn.push('降伏をともなう鋼の柱・板の座屈の耐力を FEM の中で出すなら、ふつうは弾塑性 + 大変形 + 初期不整をそろえる(GMNIA。映像6)。完全な形のまま押すと、分かれ道を拾えないことがある');
  if (p.imp && p.geo === 'small') warn.push('微小変位では、初期不整を入れても曲がりは増え続けない(座屈は出ない。映像4・6)');
  if (specBad) warn.push('この組合せは成り立たない: 応答スペクトル法は弾性・微小変位が前提。降伏・大変形・FEM の中の座屈まで入れるなら時刻歴応答解析(映像7)');
  if (p.dyn === 'spec' && p.imp && !specBad) warn.push('初期不整は最初の形として入る。ただし揺れの中で曲がりが大きくなる効果(形の非線形)は入らない');
  if ((p.el === 'beam' || p.el === 'fiber') && p.buck !== 'sep') warn.push('ビーム・ファイバーでは、板の局部座屈は出ない(部材全体の座屈は出る。映像5)');
  if (p.el === 'beam' && p.mat === 'pl') warn.push('ビームで降伏の広がりを見るなら、ファイバーか塑性ヒンジが要る(映像5)');
  if (p.buck === 'eig') warn.push('固有値座屈の倍率は、まっすぐ・弾性の理想の値(映像6)');
  return { name, hidden, warn, allLeft };
}

function view(p: NamePick): GateView {
  const spec = p.dyn === 'spec';
  return {
    ...VIEW0,
    water: 1,
    mesh: p.el === 'beam' || p.el === 'fiber' ? 0 : 1,
    beam: p.el === 'beam' || p.el === 'fiber' ? 1 : 0,
    color: 1,
    def: 1,
    yieldA: p.mat === 'pl' && !spec ? 1 : 0,
    wave: p.el !== 'beam' && p.el !== 'fiber' && (p.buck === 'eig' || (p.buck === 'fem' && p.geo === 'large' && !spec)) ? 1 : 0,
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

export default function StageName() {
  const [scene, setScene] = useState(0);
  const [pick, setPick] = useState<NamePick>({ el: 'shell', mat: 'pl', geo: 'large', imp: false, buck: 'sep', dyn: 'static' });
  const [info, setInfo] = useState<Stage8Show['info']>({ phase: -1, step: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const sh = new Stage8Show(c);
      sh.map = [10, 11, 12, 13];
      sh.lab = { view: view(pick) };
      sh.setScene(0);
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
  const change = (p: Partial<NamePick>) => {
    const next = { ...pick, ...p };
    setPick(next);
    if (show.current) show.current.lab = { view: view(next) };
  };
  const r = nameOf(pick);
  return (
    <StoryShell
      film={2}
      scene={scene}
      total={SCENES.length}
      text={SCENES[scene]}
      onScene={go}
      canvasRef={canvasRef}
      capRef={capRef}
      overlay={<Overlay scene={scene} info={info} />}
      hint="鋼板の色・変形・波・揺れはすべて模式図です(計算値ではありません)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      side={
        scene < 3 && (
          <button onClick={() => openDerivation('map')} className="rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
            ▶ 補足: 知識体系の地図
            <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">6項目の表・項目どうしの決まり・材料と形の4つの組合せと呼び名</span>
          </button>
        )
      }
      lab={
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="6項目を選ぶ">
            <Seg label="材料" value={pick.mat} options={[['el', '弾性'], ['pl', '弾塑性']]} onChange={(v) => change({ mat: v })} />
            <Seg label="形" value={pick.geo} options={[['small', '微小変位'], ['large', '大変形']]} onChange={(v) => change({ geo: v })} />
            <Seg label="要素" value={pick.el} options={[['beam', 'ビーム'], ['fiber', 'ファイバー'], ['shell', 'シェル'], ['solid', 'ソリッド']]} onChange={(v) => change({ el: v })} />
            <Seg label="初期不整" value={pick.imp} options={[[false, '考慮しない'], [true, '考慮する']]} onChange={(v) => change({ imp: v })} />
            <Seg label="座屈の評価" value={pick.buck} options={[['sep', '別途照査'], ['eig', '固有値座屈'], ['fem', 'FEM の中で']]} onChange={(v) => change({ buck: v })} />
            <Seg label="荷重と時間" value={pick.dyn} options={[['static', '静的'], ['spec', '応答スペクトル'], ['th', '時刻歴']]} onChange={(v) => change({ dyn: v })} />
          </Card>
          <Card title="解析の名前">
            <p className="text-lg font-bold leading-snug text-comp">「{r.name}」</p>
            {r.allLeft && <p className="mt-1 text-[12px] text-ink-dim">どれも簡単な方 = 映像1 の線形静的解析</p>}
            <p className="mt-3 text-sm font-bold">名前に出ない項目(協議で聞く)</p>
            <ul className="mt-1 space-y-0.5 text-[13px]">
              {r.hidden.map((h) => (
                <li key={h}>・{h}</li>
              ))}
            </ul>
            {r.warn.length > 0 && (
              <ul className="mt-3 space-y-0.5 text-[12px] font-bold text-yield">
                {r.warn.map((w) => (
                  <li key={w}>! {w}</li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-[11px] text-ink-dim">名前の付け方はソフトや分野で少しずつ違います(大変形 = 有限変位 = 幾何学的非線形)。「何を選んだか」を項目ごとに確かめるのが確実です。</p>
          </Card>
        </div>
      }
      note="補剛材つきの鋼板(水をためる鋼製の水槽の側板)を単純にした模式図(側板と水平の補剛桁3本)。色・変形・座屈の波・揺れは、選んだ項目で何が見えるようになるかを示す絵で、計算値ではありません。名前の付け方は一般的な例です。"
    />
  );
}
