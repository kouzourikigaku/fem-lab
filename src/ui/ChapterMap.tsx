import { CHAPTERS, FIELDS, LEVEL } from '../chapters.ts';
import { PrioBadge } from './PrioBadge.tsx';

/** 入口の全体の地図: 6分野・15章と優先度。押すとその章へ */
export function ChapterMap({ onStage, cur, ready }: { onStage: (n: number) => void; cur: number; ready: (n: number) => boolean }) {
  return (
    <div className="space-y-2">
      <p className="text-[13px] leading-snug text-ink-dim">
        FEM 解析を頼む・確かめる技術者が身につけることを、6つの分野・15の章に並べました。章の番号は<b className="text-ink">学ぶ順番の目安</b>で、重要度の順位ではありません。
      </p>
      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => onStage(1)} className="rounded-lg bg-comp px-3 py-1.5 text-left text-[13px] font-bold text-white">
          はじめてなら ▶ 01章から順に
        </button>
        <button onClick={() => onStage(13)} className="rounded-lg border border-comp bg-white px-3 py-1.5 text-left text-[13px] font-bold text-comp">
          実務の確かめなら ▶ 13〜15章(評価・検証・品質管理)から
        </button>
      </div>
      <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <li key={f.no} className="rounded-xl border border-studio-600 bg-white px-3 py-2">
            <p className="text-[13px] font-bold text-ink">
              <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-comp text-[12px] text-white">{f.no}</span>
              {f.name}
            </p>
            <p className="text-[11.5px] leading-snug text-ink-dim">{f.topics}</p>
            <ul className="mt-1 space-y-0.5">
              {CHAPTERS.filter((c) => c.field === f.no).map((c) => (
                <li key={c.no}>
                  <button
                    onClick={() => onStage(c.no)}
                    className={`flex w-full items-start gap-1.5 rounded-md px-1 py-0.5 text-left text-[13px] leading-tight ${cur === c.no ? 'bg-comp/10 font-bold text-comp' : 'hover:bg-studio-800'}`}
                  >
                    <span className="num w-5 shrink-0 text-right text-[11px] text-ink-dim">{c.no}</span>
                    <PrioBadge prio={c.prio} />
                    <span className="min-w-0 flex-1">
                      {c.title}
                      {c.prioNote && <span className="block text-[10.5px] font-normal leading-snug text-ink-dim">{c.prioNote}</span>}
                    </span>
                    {!ready(c.no) && <span className="shrink-0 text-[10.5px] text-ink-dim">準備中</span>}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <div className="grid gap-1.5 rounded-lg bg-studio-800 px-3 py-1.5 text-[12.5px] leading-snug sm:grid-cols-2">
        <p>
          <PrioBadge prio="S" /> 最重要: {LEVEL.S}
        </p>
        <p>
          <PrioBadge prio="A" /> 重要: {LEVEL.A}
        </p>
        <p className="sm:col-span-2 text-ink-dim">S/A: 章の中の論点によって S と A に分かれる。S〜B: 担当によって S から B まで変わる。B: {LEVEL.B}。この優先度は学ぶ順番を決めるための提案で、公式の基準ではありません。</p>
      </div>
      <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[13px] leading-snug text-ink">
        いま公開しているのは、共通の基礎(1〜7章)、形の非線形・接触・非線形の解き方(8〜10章)、評価・検証・品質管理(13〜15章)です。11章は前の版の映像のまま、12章は準備中です。地震の応答(11章)や既設の構造物の改修(12章)を担当する人にとっては、まだ公開していない大事な範囲があります。
      </p>
      <p className="rounded-lg bg-gold/10 px-3 py-1.5 text-[13px] leading-snug text-ink">
        実務では、解析の目的と照査の仕方、品質の確かめ方(13〜15章)を最初に決めます。学ぶ順番と、仕事で考える順番は同じではありません。
      </p>
    </div>
  );
}
