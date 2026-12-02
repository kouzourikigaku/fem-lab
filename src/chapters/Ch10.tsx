import { useState, type ReactNode, type RefObject } from 'react';
import { CHAPTERS } from '../chapters.ts';
import { minerSum, stageShare } from '../physics/stage.ts';
import { Ch10Show, EX0, FAT_REF, PROP, SHARE, STAGE, zRatio, type Lab10 } from '../three/ch10.ts';
import type { ShowBase } from '../three/kit.ts';
import { Card, LabMore, LabSlider, Readout } from '../ui/Story.tsx';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type Info10 = { phase: number; F1: number; F2: number; F1all: number; F2all: number };

/** 施工の順序の比べ(計算値) */
const ShareTable = ({ i }: { i: Info10 }) => (
  <div className={box}>
    <div className={`${card} border-studio-600`}>
      <p className="text-[11px] font-bold text-ink">ばねの力(計算値。自重 {STAGE.W}・荷重 {STAGE.P}、硬さは同じ)</p>
      <table className="mt-0.5 w-full text-[11.5px] leading-snug">
        <thead>
          <tr className="text-ink-dim">
            <th className="text-left font-normal" />
            <th className="text-right font-normal">既設</th>
            <th className="text-right font-normal">補強</th>
          </tr>
        </thead>
        <tbody className="num">
          <tr>
            <td>順序を入れたモデル</td>
            <td className="text-right font-bold">{i.F1.toFixed(0)}</td>
            <td className="text-right font-bold">{i.F2.toFixed(0)}</td>
          </tr>
          <tr className="text-yield">
            <td>最初から入れたモデル</td>
            <td className="text-right">{i.F1all.toFixed(0)}</td>
            <td className="text-right">{i.F2all.toFixed(0)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
);

/** 実験室の初期値(舞台の初期値と同じ) */
const LAB10_0: Lab10 = { before: 1, k2: 1, P: 50 };
function Lab12View({ show }: { show: RefObject<ShowBase | null> }) {
  // 舞台は場面を移っても作り直さないので、前に動かした値から始める(つまみと 3D をそろえる)
  const [lab, setLab] = useState<Lab10>(() => ({ ...((show.current as Ch10Show | null)?.lab ?? LAB10_0) }));
  const change = (p: Partial<Lab10>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Ch10Show).lab = next;
  };
  const r = stageShare({ k1: 1, k2: lab.k2, W: STAGE.W, P: lab.P, before: lab.before });
  const diff = r.F2all - r.F2;
  return (
    <Card title="補強を足す時期を変える" onReset={() => change(LAB10_0)}>
      <LabSlider label="補強を足す前の自重" hint="100% = 自重がかかった後、0% = 最初から" value={lab.before} min={0} max={1} step={0.05} show={`${Math.round(lab.before * 100)}%`} color="#1f2a44" onChange={(v) => change({ before: v })} />
      <LabSlider label="補強の硬さ" hint="既設を 1 として" value={lab.k2} min={0} max={3} step={0.1} show={`${lab.k2.toFixed(1)} 倍`} color="#0284c7" onChange={(v) => change({ k2: v })} />
      <LabSlider label="補強の後の荷重" hint={`自重は ${STAGE.W} kN`} value={lab.P} min={0} max={100} step={5} show={`${lab.P} kN`} color="#ea580c" onChange={(v) => change({ P: v })} />
      <Readout
        cols={3}
        items={[
          { label: '既設の力', value: `${r.F1.toFixed(1)} kN`, sub: `全体の ${Math.round((r.F1 / (STAGE.W + lab.P)) * 100)}%`, big: true },
          { label: '補強の力', value: `${r.F2.toFixed(1)} kN`, sub: `全体の ${Math.round((r.F2 / (STAGE.W + lab.P)) * 100)}%`, big: true },
          { label: '最初から入れた場合の補強', value: `${r.F2all.toFixed(1)} kN`, sub: diff > 0.05 ? `${diff.toFixed(1)} kN 多く見る` : '差なし', color: diff > 0.05 ? '#c0392b' : undefined },
        ]}
      />
      <LabMore>
        <p>力の合計は 自重 {STAGE.W} kN + 補強の後の荷重 {lab.P} kN = {STAGE.W + lab.P} kN。条件を変えても合計は同じで、分け方だけが変わります。</p>
        <p>補強が受けるのは、取り付けた後に増えた荷重の分だけ。足す前にかかっていた自重が多いほど、最初から入れたモデルとの差が大きくなります。</p>
      </LabMore>
    </Card>
  );
}

const SEG_N: Segment<Info10> = {
  make: (c) => new Ch10Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch10Show).info }),
  same: nearlySame,
  info0: { phase: -1, F1: 0, F2: 0, F1all: 0, F2all: 0 },
  // 比べの表は、荷重をかけ終えた後だけ(途中の値と最後の値を比べない)
  overlay: (at, i) => (at === 2 && i.phase >= 3 ? <ShareTable i={i} /> : null),
  Lab: ({ show }) => <Lab12View show={show} />,
};

const list = (title: string, items: ReactNode[]) => (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">{title}</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      {items.map((t, k) => (
        <li key={k}>{t}</li>
      ))}
    </ul>
  </div>
);

const note = (t: string) => <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">{t}</p>;

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '既設の初期状態',
      head: '既設は「すでに力がかかった状態」から始まる',
      body: '既設の構造には、自重の応力・たわみ・ひび割れが、解析の前からあります。新しい荷重だけを解くと、余裕を大きく見誤ります。',
    },
    seg: 0,
    at: 0,
    cond: `説明用の例の値(自重の応力 ${EX0.dead}、新しい荷重 ${EX0.add}、降伏 ${EX0.fy} N/mm²)。足し合わせは線形の範囲だけ`,
    side: list('既設の初期状態で聞くこと', [
      '何から作ったか(図書・調査・実測・補修や改造の履歴)',
      '自重の応力・ひび割れ・残留応力を、どう入れたか',
      '分からない値に幅を持たせ、結果がどれだけ変わるか(感度)を見たか',
      '新しい荷重だけの解析なら、既設の応力と足してよい範囲(線形)か',
    ]),
  },
  {
    text: {
      kicker: '劣化と断面の欠け',
      head: '劣化は「減った断面」で入れる',
      body: `さびでフランジが外から 4 mm ずつ減ると、弾性断面係数は約 ${Math.round((1 - zRatio(4)) * 100)}% 下がり、初めて降伏する曲げも同じだけ下がります。座屈を含む耐力は別に確かめます。`,
    },
    seg: 0,
    at: 1,
    cond: 'H-600×300×12×20 の強軸の弾性断面係数(計算値)。板厚は見やすく 2 倍に描いています',
    side: list('劣化で確かめること', [
      '板厚の減り・断面の欠け・穴の位置と大きさ(実測の値か)',
      'コンクリートのひび割れ・鉄筋の腐食、材料試験の値',
      'ボルト・溶接など、接合部の状態',
      '欠けた所のまわりは、応力が集まる(6章の特異点・集中と同じ見方)',
      '板が薄くなると幅と厚さの比が大きくなり、局部座屈もしやすくなる(8章)',
    ]),
  },
  {
    text: {
      kicker: '施工の順序',
      head: '後から足した部材は、「足した後の荷重」だけを受ける',
      body: '自重がかかった後に補強を無応力で足すと、補強はそれまでの自重を負担しません。最初から入れたモデルは、補強の力を大きく、既設の力を小さく見積もります。',
    },
    seg: 0,
    at: 2,
    cond: `2本のばね(硬さは同じ。上の板は回転せず鉛直にだけ動く)の計算値。順序を入れると補強 ${SHARE.F2.toFixed(0)}、最初から入れると ${SHARE.F2all.toFixed(0)}`,
    side: list('施工の順序で聞くこと', [
      '段階の順番(部材の追加・撤去、掘削、打設、支保工・仮設の撤去)',
      '足した部材を無応力で入れたか。前の段階の変位・応力を引き継いだか',
      'クリープ・乾燥収縮・支保工の撤去・ジャッキアップなどで、分担が変わる所',
      '施工の途中と完成時の、それぞれの段階で照査したか(途中がいちばん厳しいこともある)。段階の結果を単純に足してよいのは線形のときだけ',
    ]),
  },
  {
    text: {
      kicker: '支えを外す',
      head: '支えを外すと、「支えの力」が構造へ移る',
      body: `仮の支えを外すことは、支えが受けていた力を逆向きにかけることです。この例では真ん中の曲げの向きが逆になり、大きさは ${Math.abs(PROP.Mmid_after / PROP.Mmid_cont)} 倍になります。`,
    },
    seg: 0,
    at: 3,
    cond: '2径間の連続梁(一様な荷重 w、径間 L)から真ん中の支えを外す。曲げは計算値、たわみは誇張',
  },
  {
    text: {
      kicker: '地盤・水・温度',
      head: '連成は「要るかどうか」をまず決める',
      body: '地盤・水・温度は、構造の力や動きを変えることがあります。無視できるかをまず判断し、要るなら等価なばね・付加質量などの表し方から、互いに解く連成までを選びます。',
    },
    seg: 0,
    at: 4,
    cond: '模式図',
    side: (
      <>
        {list('連成で聞くこと', [
          '地盤: ばねの硬さの根拠と、ひずみによる低下。接触・滑り。揺れでは波を逃がす境界',
          '水: 付加質量か、水を要素で入れたか。水位の条件',
          '温度: 打設の熱、季節の温度差、クリープ・乾燥収縮・材齢',
          '表し方(等価なばね・付加質量・与えた温度分布・一方向の受け渡し・互いに解く連成)と、それを選んだ理由',
          '入れなかったものと、その理由',
        ])}
        {note('付加質量は、水を縮まないものとし、水面の揺れ(スロッシング)を無視するなどの仮定に立つ近似です。水の深さ・形・揺れの周期によっては、水を要素で入れた連成の解析が要ります。')}
      </>
    ),
  },
  {
    text: {
      kicker: '疲労',
      head: '疲労で効くのは、「応力の幅」と回数',
      body: 'くり返す力を受ける鋼の溶接継手では、最大の応力ではなく応力の幅と回数で寿命が決まります。この線では、幅が半分なら回数は 8 倍です。',
    },
    seg: 0,
    at: 5,
    cond: `S-N の線(回数は幅の3乗に反比例、幅 ${FAT_REF.ds} N/mm² で ${FAT_REF.N / 1e4}万回)の計算値。疲労の限界は入れていない`,
    side: list('疲労で聞くこと', [
      '応力の幅を、どのくり返す荷重(大きさと回数)から出したか',
      'どの位置・どの応力で照査したか(基準の決まりに合わせているか)',
      '継手の形と、それに合う S-N の線',
      `幅がいろいろなら、幅ごとに「経験した回数 ÷ その幅での寿命」を足す(マイナー則 D = Σ nᵢ/Nᵢ)。例: 幅 100 で 100万回 + 幅 50 で 800万回 → D = ${minerSum([{ ds: 100, n: 1e6 }, { ds: 50, n: 8e6 }], FAT_REF).toFixed(1)}。判定の値は採用する基準に従う`,
      'き裂の進展は別の解析(破壊力学)',
    ]),
  },
];

/** 10章 既設構造物と施工段階 */
export default function Ch10({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[9]}
      segments={[SEG_N]}
      scenes={scenes}
      lab={{
        seg: 0,
        at: 6,
        text: { kicker: '実験室', head: '補強を足す時期と硬さを変えて、分担を比べる', body: '補強を足す前にかかっていた自重・補強の硬さ・その後の荷重を変えます。最初から入れたモデルとの差がどう変わるかを見ます。' },
        cond: '2本のばね(既設の硬さ 1)の計算値',
      }}
      hint="たわみ・縮みは見やすく誇張しています。力・断面係数・曲げ・S-N の線は計算値、連成の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={`既設の初期状態: 説明用の例の値で、応力の足し合わせは線形の範囲だけで成り立つ。劣化: H-600×300×12×20 のフランジが外から 4 mm ずつ減る(外の寸法も減る)としたときの断面係数の比。施工の順序: 既設のばね(硬さ ${STAGE.k1})に自重 ${STAGE.W} をかけた後、補強のばね(硬さ ${STAGE.k2})を無応力で足し、荷重 ${STAGE.P} をかける。補強の力 = 補強の硬さ × 取り付けた後の縮み。比べは最初から2本で全部を受けるとした値。支えを外す: 径間 L の2径間の連続梁(一様な荷重 w)の真ん中の支えの力 5wL/4 を逆向きにかけ、長さ 2L の単純梁にした値。疲労: 鋼の溶接継手を想定した S-N の線 N = N₀(Δσ₀/Δσ)³(m = 3)。どれも小さな模型で、クリープ・地盤の非線形・き裂の進展は入れていない。`}
    />
  );
}
