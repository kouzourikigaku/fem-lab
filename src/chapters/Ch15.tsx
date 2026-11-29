import { CHAPTERS } from '../chapters.ts';
import { SEG10 } from '../stages/Stage8.tsx';
import { Ch15Show, LIMIT_MM, SENS } from '../three/ch15.ts';
import { openFormulas } from '../ui/Story.tsx';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const SEG_N: Segment<{ phase: number }> = {
  make: (c) => new Ch15Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ phase: (s as Ch15Show).info.phase }),
  same: nearlySame,
  info0: { phase: -1 },
  overlay: (at, i) =>
    at !== 3 || i.phase < 0 ? null : (
      <div className="pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[320px] flex-col gap-1.5 sm:left-4">
        <div className="rounded-xl border border-violet-300 bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm">
          <p className="text-[11px] font-bold text-ink">擁壁の例: 限界状態から採否まで</p>
          <ol className="mt-0.5 space-y-0.5 text-[11.5px] leading-snug">
            {WALL_STEPS.map((x, k) => (
              <li key={x} className={k === i.phase ? 'font-bold text-comp' : k < i.phase ? 'text-ink' : 'text-ink-dim'}>
                {x}
              </li>
            ))}
          </ol>
        </div>
      </div>
    ),
};

const WALL_STEPS = [
  '① 要求性能: 倒れない・滑らない・ひび割れの幅が許せる(13章)',
  '② 評価する量と限界: 滑りの比・壁の根元の曲げ・ひび割れの幅(13・14章)',
  '③ 確かめ: 手計算と釣り合い(検証)、似た壁の実測の変位(妥当性確認)',
  '④ 採否: 地盤の値の感度で合否が変わらないか → 採用 / 条件付き / 追加の調査・再解析',
];

/** 擁壁の照査表(教育用の仮の値。計算した値ではない) */
const WALL_TABLE: [string, string, string, string, string][] = [
  ['滑り(安全性)', '抵抗 ÷ 押す力', '1.5 以上', '1.62', '○'],
  ['壁の根元の曲げ(安全性)', '断面力 ÷ 耐力', '1.0 以下', '0.84', '○'],
  ['ひび割れの幅(使用性)', '幅', '0.2 mm 以下', '0.17 mm', '○'],
  ['検証', '手計算の土圧と反力', '桁と釣り合いが合う', '合う', '○'],
  ['妥当性確認', '似た壁の実測の変位', '解析と比べられる資料', 'なし', '△'],
  ['感度', '底面の摩擦角 −3°', '滑り 1.5 以上', '1.44', '×'],
];
const WallCheck = () => (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">照査表の例(教育用の仮の値)</p>
    <table className="mt-1 w-full">
      <thead>
        <tr className="text-ink-dim">
          <th className="text-left font-normal">項目</th>
          <th className="text-left font-normal">限界・基準</th>
          <th className="text-right font-normal">結果</th>
          <th className="text-right font-normal" />
        </tr>
      </thead>
      <tbody>
        {WALL_TABLE.map(([n, q, l, v, j]) => (
          <tr key={n} className="border-t border-studio-700 align-top">
            <td className="py-0.5 pr-1">
              <b>{n}</b>
              <br />
              <span className="text-ink-dim">{q}</span>
            </td>
            <td className="py-0.5 pr-1">{l}</td>
            <td className="num py-0.5 text-right">{v}</td>
            <td className={`py-0.5 text-right font-bold ${j === '×' ? 'text-yield' : j === '△' ? 'text-gold' : 'text-comp'}`}>{j}</td>
          </tr>
        ))}
      </tbody>
    </table>
    <p className="mt-1">
      <b>判断: 条件付きで採用はしない → 地盤の追加の調査をしてから再解析。</b>計算は正しく解けていても(検証 ○)、実物と比べる資料がなく(妥当性 △)、地盤の強さ(摩擦角)の不確かさで滑りの合否が入れ替わる(感度 ×)ため。沈下には地盤の硬さ、滑りには地盤の強さが効く、と分けて考えます。
    </p>
    <p className="mt-1 text-ink-dim">表の数字は判断の流れを示すための仮の値で、この教材で計算した値ではありません。</p>
  </div>
);

const UNCERT = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">不確かさは3つに分けて聞く</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>入力: 材料の強さ・地盤の硬さ・劣化・荷重</li>
      <li>モデル化: 支えの仮定・切り出しの範囲・材料の決まり・接合</li>
      <li>数値計算: 要素の細かさ・時間の刻み・許容値・安定化の設定</li>
    </ul>
    <p className="mt-1">役割を分けます。<b>検証</b>は計算の誤差、<b>妥当性確認</b>は実物の再現(実験・実測・信頼できる事例との比較)、<b>感度</b>は仮定が揺れたときの結論の頑健さ。</p>
  </div>
);

const SENS_TABLE = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12px] leading-snug">
    <p className="text-[13px] font-bold">沈下の感度(4章の地盤の層。計算値)</p>
    <table className="mt-1 w-full">
      <tbody className="num">
        <tr className="text-ink-dim">
          <td>基準のケース</td>
          <td className="text-right" colSpan={2}>
            {SENS.base.toFixed(1)} mm
          </td>
        </tr>
        {SENS.rows.map((r) => (
          <tr key={r.name} className="border-t border-studio-700">
            <td className="pr-1">{r.name}</td>
            <td className="text-right">
              {r.loLab}: {r.lo.toFixed(1)}
            </td>
            <td className={`text-right ${r.hi > LIMIT_MM ? 'font-bold text-yield' : ''}`}>
              {r.hiLab}: {r.hi.toFixed(1)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <p className="mt-1 text-ink-dim">限界 {LIMIT_MM} mm は教育用の値。合否が入れ替わったのは地盤の硬さだけ → 地盤の追加の調査が効く、と分かる。</p>
  </div>
);

const DELIV = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">成果として受け取るもの</p>
    <p className="mt-0.5">入力ファイル、モデル化の根拠、材料の値、ソフトの名前と版、主な設定(要素・積分・材料の決まり・初期設定・安定化)、計算のログ、結果、再現の手順。ソフトの中身を出せないときの代わりの確かめ方は、契約の前に決めます。</p>
    <button onClick={() => openFormulas('点検表')} className="mt-1.5 font-bold text-comp underline">
      ▶ 補足: 点検表
    </button>
  </div>
);

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '検証と妥当性確認',
      head: '「正しく解いた」と「目的に合う」は別のこと',
      body: '検証は、計算を正しく解いたか(理論解・手計算・細かさ・釣り合い)。妥当性確認は、そのモデルが目的に合い実物を再現するか(実験・実測・信頼できる事例との比較)。両端固定のモデルを正しく解いても、実物の支えがピンに近ければ、答えは合いません。',
    },
    seg: 0,
    at: 0,
    cond: '一様な弾性の梁、真ん中に集中荷重。たわみの比は梁の式の値',
    side: UNCERT,
  },
  {
    text: {
      kicker: '感度',
      head: '大事な値を変えて、「合否が入れ替わるか」を見る',
      body: '入力の値を、あり得る範囲で変えて解き直します(感度解析)。結論が入れ替わるなら、その値を追加で調べる・モデルを見直す・安全側に判断する。感度が小さいことは、モデルが正しい証明ではありません。',
    },
    seg: 0,
    at: 1,
    cond: '4章と同じ地盤の層(平面ひずみ・線形弾性)。沈下は計算値',
    side: SENS_TABLE,
  },
  {
    text: {
      kicker: '発注から成果まで',
      head: '品質は、「発注の前」から決まる',
      body: '発注の前に、受け取るもの(入力・根拠・ログ・再現の手順)と第三者の確かめの条件を決めます。計画で目的・要求性能・壊れ方・照査と合否の決め方を合意し、実行の記録をもらい、成果で検証・妥当性確認・感度を確かめます。',
    },
    seg: 0,
    at: 2,
    cond: '模式図',
    side: DELIV,
  },
  {
    text: {
      kicker: '1つの例で通す',
      head: '限界状態から採否まで、「1本の道」でつなぐ',
      body: '擁壁を例に、要求性能 → 評価する量と限界の値 → 検証と妥当性確認 → 感度 → 採否、を1本につなぎます。高度な解析を求めるだけでなく、要らない理由を説明できることも、頼む側の力です。',
    },
    seg: 0,
    at: 3,
    cond: '擁壁の形は模式図。照査表の数字は教育用の仮の値',
    side: <WallCheck />,
  },
];

/** 15章 検証・妥当性確認と品質管理 */
export default function Ch15({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[14]}
      segments={[SEG_N, SEG10]}
      scenes={scenes}
      lab={{ seg: 1, at: 2, text: { kicker: '実験室', head: '依頼する解析を「組み立てて」、見えるものを確かめる', body: '要素・材料・形・荷重と時間・座屈の評価・初期不整を選ぶと、解析の呼び名と、見えるもの・見えないものが分かります。解析の名前は、この選び方の組合せです。' }, cond: '鋼板の色・変形は模式図' }}
      hint="梁のたわみの比と沈下は計算値。発注の流れ・擁壁・鋼板の色は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={`検証と妥当性確認の場面: 一様な弾性の梁の真ん中に集中荷重。両端固定と両端ピンの真ん中のたわみの比は 1 : 4(梁の式)。感度の場面: 4章と同じ地盤の層(厚さ 10 m、E = 30,000 kN/m²、ν = 0.3、基礎の幅 4 m に 100 kN/m²、側面は中心から 16 m)を基準に、値を1つずつ変えて解き直した沈下。限界 ${LIMIT_MM} mm は教育用の値。発注の流れと擁壁の場面は模式図です。`}
    />
  );
}
