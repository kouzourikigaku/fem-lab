import type { Prio } from '../chapters.ts';

/** 優先度の札。S は赤系、A は青系、2つの水準を持つ章は2色 */
export function PrioBadge({ prio, size = 'sm' }: { prio: Prio; size?: 'sm' | 'md' }) {
  const s = size === 'md' ? 'h-6 min-w-6 px-1.5 text-[13px]' : 'h-[18px] min-w-[18px] px-1 text-[11px]';
  const bg = prio === 'S' ? 'bg-yield text-white' : prio === 'A' ? 'bg-comp text-white' : 'bg-[linear-gradient(90deg,var(--color-yield)_50%,var(--color-comp)_50%)] text-white';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded font-bold leading-none ${s} ${bg}`} title={`優先度 ${prio}`}>
      {prio}
    </span>
  );
}
