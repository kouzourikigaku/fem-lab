import { COURSE_STEPS } from '../course.ts';

/** 要点コースを始める(App が受け取る)。i は始める場面の番号(0 から) */
export const startCourse = (i = 0) => window.dispatchEvent(new CustomEvent('start-course', { detail: i }));

/** 要点コースの帯: いまの場面・押さえること・前へ / 次へ・一覧・やめる */
export function CourseBar({ i, onGo, onQuit }: { i: number; onGo: (i: number) => void; onQuit: () => void }) {
  const n = COURSE_STEPS.length;
  const s = COURSE_STEPS[i];
  const last = i >= n - 1;
  return (
    <div className="relative mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border-2 border-gold bg-gold/10 px-2.5 py-1">
      <span className="shrink-0 rounded-md bg-gold px-1.5 py-0.5 text-[12px] font-bold text-ink">要点コース</span>
      <span className="num shrink-0 text-[12.5px] font-bold">
        {i + 1} / {n}
      </span>
      <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-studio-600" aria-hidden>
        <span className="block h-full rounded-full bg-gold" style={{ width: `${((i + 1) / n) * 100}%` }} />
      </span>
      <span className="shrink-0 text-[13px] leading-snug">
        <span className="text-ink-dim">{s.ch}章 </span>
        <b>{s.title}</b>
      </span>
      <details className="group min-w-0 basis-full text-[12px] sm:basis-auto sm:flex-1">
        <summary className="cursor-pointer text-[12.5px] leading-snug">
          <b>押さえること:</b> {s.take}
          <span className="ml-1.5 font-bold text-ink-dim">(一覧 ▼)</span>
        </summary>
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-[60vh] overflow-y-auto rounded-xl border border-studio-600 bg-white px-3 py-2 shadow-lg">
          <ol className="grid gap-x-3 gap-y-0.5 sm:grid-cols-2">
            {COURSE_STEPS.map((c, k) => (
              <li key={k}>
                <button onClick={() => onGo(k)} className={`w-full rounded px-1 text-left leading-snug ${k === i ? 'bg-gold/30 font-bold' : 'hover:bg-studio-800'}`}>
                  <span className="num mr-1 text-ink-dim">{k + 1}.</span>
                  {c.part === COURSE_STEPS[k - 1]?.part ? '' : `【${c.part}】`}
                  {c.ch}章 {c.title}
                </button>
              </li>
            ))}
          </ol>
          <button onClick={onQuit} className="mt-1.5 rounded-md border border-studio-600 bg-white px-2 py-0.5 font-bold text-ink-dim">
            コースをやめる(いまの章はそのまま)
          </button>
        </div>
      </details>
      <span className="ml-auto flex shrink-0 gap-1">
        <button onClick={() => onGo(i - 1)} disabled={i === 0} className="rounded-md border border-studio-600 bg-white px-2 py-0.5 text-[12.5px] font-bold disabled:opacity-30">
          ◀ 前
        </button>
        <button onClick={() => (last ? onQuit() : onGo(i + 1))} className="rounded-md bg-comp px-2.5 py-0.5 text-[12.5px] font-bold text-white">
          {last ? 'コースを終える ✓' : '次の要点へ ▶'}
        </button>
      </span>
    </div>
  );
}
