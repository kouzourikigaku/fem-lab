import { FIELDS, LEVEL, type Chapter } from '../chapters.ts';
import { PrioBadge } from '../ui/PrioBadge.tsx';

/** まだ作っていない章の場所取り。目的・身につけること・場面の予定を見せる */
export default function ComingChapter({ ch }: { ch: Chapter }) {
  const field = FIELDS[ch.field - 1];
  const levels = ch.prio === 'S' ? ['S'] : ch.prio === 'A' ? ['A'] : ch.prio === 'S/A' ? ['S', 'A'] : ['S', 'B'];
  return (
    <section className="mt-2 rounded-2xl border border-studio-600 bg-studio-900 p-4 sm:p-5">
      <p className="text-xs font-bold text-ink-dim">
        分野{field.no} {field.name} ・ {ch.no}章 ・ <span className="text-yield">準備中</span>
      </p>
      <h2 className="mt-1 flex items-center gap-2 text-xl font-bold">
        <PrioBadge prio={ch.prio} size="md" />
        {ch.title}
      </h2>
      <p className="mt-0.5 text-sm text-ink-dim">{ch.sub}</p>
      <div className="mt-3 rounded-xl bg-studio-800 px-3 py-2">
        <p className="text-[13px] font-bold">この章で身につけること</p>
        <p className="mt-0.5 text-sm leading-relaxed">{ch.goal}</p>
        <ul className="mt-1.5 space-y-0.5 text-[12.5px] leading-snug text-ink-dim">
          {levels.map((l) => (
            <li key={l}>
              <b className="text-ink">{l}</b>: {LEVEL[l as keyof typeof LEVEL]}
            </li>
          ))}
        </ul>
        {ch.prioNote && <p className="mt-1 text-[12.5px] leading-snug">{ch.prioNote}</p>}
      </div>
      <p className="mt-3 text-[13px] font-bold">場面の予定</p>
      <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-sm leading-snug">
        {ch.scenes.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="mt-4 text-xs text-ink-dim">この章の映像は準備中です。できあがった章から順に公開します。</p>
    </section>
  );
}
