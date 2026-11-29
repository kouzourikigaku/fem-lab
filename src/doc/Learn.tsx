import { CHAPTERS } from '../chapters.ts';
import { PrioBadge } from '../ui/PrioBadge.tsx';
import { Callout, P, Section, Toc } from './ui.tsx';

/**
 * 補足「学び方」(節の id は lp…): 学ぶ5つの段階と配分の目安、解析を頼む・確かめる側として考える8つの問い。
 */

type Go = { onStage: (n: number, part?: number) => void };

const ChLinks = ({ chs, onStage }: { chs: number[]; onStage: Go['onStage'] }) => (
  <span className="flex flex-wrap gap-1">
    {chs.map((n) => {
      const c = CHAPTERS[n - 1];
      return (
        <button key={n} onClick={() => onStage(n)} className="inline-flex items-center gap-1 rounded-md border border-comp/50 bg-white px-1.5 py-0.5 text-[12px] font-bold text-comp" title={c.title}>
          ▶ {n}章
          <PrioBadge prio={c.prio} />
        </button>
      );
    })}
  </span>
);

const STAGES: { name: string; what: string; chs: number[]; share: string }[] = [
  { name: '1 基礎', what: '力の流れと硬さ、FEM の仕組み、次元と要素、範囲と境界、荷重、メッシュ', chs: [1, 2, 3, 4, 5, 6], share: '25%' },
  { name: '2 非線形', what: '材料・形・接触の非線形、座屈と初期不整、解き方と収束', chs: [7, 8, 9, 10], share: '20%' },
  { name: '3 振動・耐震', what: '固有値、減衰、応答スペクトルと時刻歴、地震動の入れ方', chs: [11], share: '15%' },
  { name: '4 既設・実際の構造', what: '劣化、施工の順序、地盤・水・温度との連成、疲労', chs: [12], share: '20%' },
  { name: '5 評価と品質管理', what: '壊れ方と安全係数、結果の読み方と照査、検証・不確かさ・発注と確かめ', chs: [13, 14, 15], share: '20%' },
];

const QUESTIONS: { q: string; think: string; chs: number[] }[] = [
  { q: '何を確かめたいか', think: '解析の目的、求める性能、どの限界状態で判断するか', chs: [13] },
  { q: 'どんな壊れ方がありうるか', think: '力の流れと、起こりうる壊れ方をすべて並べる', chs: [1, 13] },
  { q: 'その現象を再現できるモデルか', think: '次元・要素・材料の決まり・形の非線形・接触が、その壊れ方を表せるか', chs: [3, 7, 8, 9] },
  { q: '与えた条件は正しいか', think: '荷重・支えと境界・材料の値・初期の状態(既設・施工の順序)', chs: [4, 5, 12] },
  { q: '数値計算は適切か', think: 'メッシュ、荷重や時間の刻み、収束、要素の数値の癖', chs: [6, 10] },
  { q: '実物と合うか', think: '手計算・実験・実測との比べ、大事な値の感度', chs: [15] },
  { q: '安全を正しく評価しているか', think: '照査する量と限界の値、安全係数を掛ける場所', chs: [13, 14] },
  { q: '何を判断するか', think: '採用する・条件を付けて採用する・追加で調べる・補強や計画を変える', chs: [15] },
];

export function LearnChapter({ onStage }: Go) {
  return (
    <div>
      <Toc
        items={[
          ['lp', '学ぶ5つの段階と、時間の配分'],
          ['lp-q', '解析を頼む・確かめる側の8つの問い'],
        ]}
      />
      <Section id="lp" no="学び方1" title="学ぶ5つの段階と、時間の配分" lead="章の番号は学ぶ順番の目安です。下の配分は、既設の構造物の改修を重く見たときの一例で、担当する仕事に合わせて変えます。">
        <div className="mt-3 space-y-2">
          {STAGES.map((s) => (
            <div key={s.name} className="rounded-xl border border-studio-600 bg-studio-900 px-3 py-2">
              <p className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-bold">{s.name}</span>
                <span className="num text-sm font-bold text-comp">{s.share}</span>
              </p>
              <p className="text-[13.5px] leading-snug text-ink-dim">{s.what}</p>
              <div className="mt-1">
                <ChLinks chs={s.chs} onStage={onStage} />
              </div>
            </div>
          ))}
        </div>
        <Callout title="5 は初めから並行して">
          <P>評価と品質管理(13〜15章)は最後にまとめて学ぶものではありません。実務では、解析の目的と照査の仕方・確かめ方を最初に決めます。基礎を学ぶ間も、13〜15章を並行して読み進めます。</P>
        </Callout>
      </Section>
      <Section id="lp-q" no="学び方2" title="解析を頼む・確かめる側の8つの問い" lead="報告書や提案を受け取ったら、上から順に問いを立てます。答えに詰まった所が、関係する章へ戻って確かめる所です。">
        <ol className="mt-3 space-y-2">
          {QUESTIONS.map((x, i) => (
            <li key={x.q} className="flex gap-2.5 rounded-xl border border-studio-600 bg-studio-900 px-3 py-2">
              <span className="num mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-comp text-[13px] font-bold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold leading-snug">{x.q}</p>
                <p className="text-[13.5px] leading-snug text-ink-dim">{x.think}</p>
                <div className="mt-1">
                  <ChLinks chs={x.chs} onStage={onStage} />
                </div>
              </div>
            </li>
          ))}
        </ol>
        <Callout tone="check" title="点検表と合わせて">
          <P>8つの問いは考える順番、点検表は確かめる項目の一覧です。問いで当たりをつけ、点検表で抜けがないかを確かめます。</P>
        </Callout>
      </Section>
    </div>
  );
}
