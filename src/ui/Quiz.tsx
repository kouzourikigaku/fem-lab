import { useState } from 'react';
import { QUIZ } from '../quiz.ts';

/** 選んだ答えの保存(この端末)。問いの id → 選んだ番号 */
const KEY = 'fem-lab-quiz-v1';
function load(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
function save(v: Record<string, number>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* 保存できなくても答えは画面に出る */
  }
}

/** 章の下の確認問題。答えを選ぶと正誤と解説が出る。go は場面を開く(見直す) */
export function Quiz({ ch, go }: { ch: number; go: (scene: number) => void }) {
  const qs = QUIZ[ch];
  const [ans, setAns] = useState<Record<string, number>>(load);
  if (!qs?.length) return null;
  const pick = (id: string, k: number) =>
    setAns((o) => {
      const next = { ...o, [id]: k };
      save(next);
      return next;
    });
  const reset = () =>
    setAns((o) => {
      const next = { ...o };
      for (const q of qs) delete next[q.id];
      save(next);
      return next;
    });
  const done = qs.filter((q) => ans[q.id] !== undefined);
  const right = done.filter((q) => ans[q.id] === q.ok).length;
  return (
    <section id="quiz" className="mt-4 rounded-2xl border-2 border-comp/40 bg-white px-3 py-3 sm:px-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-bold">
          確認問題 <span className="text-[13px] font-normal text-ink-dim">({qs.length}問。報告書や協議で出会う判断)</span>
        </h2>
        <p className="num text-[13px] font-bold text-ink-dim">
          {done.length ? `正解 ${right} / ${done.length}` : '未回答'}
          {done.length > 0 && (
            <button onClick={reset} className="ml-2 rounded-md border border-studio-600 px-2 py-0.5 text-[12px] font-bold text-ink-dim">
              やり直す
            </button>
          )}
        </p>
      </div>
      <ol className="mt-2 space-y-3">
        {qs.map((q, n) => {
          const a = ans[q.id];
          const answered = a !== undefined;
          return (
            <li key={q.id} className="rounded-xl border border-studio-600 px-3 py-2">
              <p className="text-[15px] font-bold leading-snug">
                問{n + 1}. {q.q}
              </p>
              <div className="mt-1.5 grid gap-1.5">
                {q.choices.map((c, k) => {
                  const isOk = k === q.ok;
                  const chosen = a === k;
                  const cls = !answered
                    ? 'border-studio-600 bg-studio-900 hover:border-comp'
                    : isOk
                      ? 'border-emerald-500 bg-emerald-50 font-bold'
                      : chosen
                        ? 'border-rose-400 bg-rose-50'
                        : 'border-studio-700 bg-white text-ink-dim';
                  return (
                    <button key={k} disabled={answered} onClick={() => pick(q.id, k)} className={`rounded-lg border px-3 py-2 text-left text-[14px] leading-snug ${cls}`}>
                      <span className="mr-1.5 font-bold">{'ABC'[k] ?? k + 1}.</span>
                      {c}
                      {answered && isOk && <span className="ml-1 text-emerald-700"> ✓ 正解</span>}
                      {answered && chosen && !isOk && <span className="ml-1 text-yield"> ✗</span>}
                    </button>
                  );
                })}
              </div>
              {answered && (
                <div className={`mt-2 rounded-lg px-3 py-2 text-[14px] leading-relaxed ${a === q.ok ? 'bg-emerald-50' : 'bg-rose-50'}`}>
                  <p className="font-bold">{a === q.ok ? '正解です' : `正解は ${'ABC'[q.ok]}`}</p>
                  <p className="mt-0.5">{q.why}</p>
                  {q.at !== undefined && (
                    <button
                      onClick={() => {
                        go(q.at!);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="mt-1 rounded-md border border-comp/50 bg-white px-2 py-0.5 text-[12.5px] font-bold text-comp"
                    >
                      ▶ この場面を見直す(場面 {q.at + 1})
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
