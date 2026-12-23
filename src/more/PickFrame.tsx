import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { go } from '../route.ts';
import type { FigShow } from '../three/fig.ts';
import { resetView } from '../three/view.ts';
import { Grip, HowSheet, place, type How } from '../ui/fig.tsx';
import { useShow } from '../ui/Story.tsx';
import type { GripDef } from './Topic.tsx';

/** 選択肢の題(食い違い → なぜ → 並べる → 選び方 → 自分で選ぶ の5段)で共通の、画面の枠と部品 */

export interface PickDef {
  /** URL の #pick-<id>-<段> */
  id: string;
  name: string;
  heads: string[];
  /** 図の左下の断り(段ごと) */
  cond: string[];
}

/** 図とその値。段を移ると、値は初めに戻る */
export function usePick<V extends object, S extends FigShow & { v: V }>(def: PickDef, step: number, make: (c: HTMLCanvasElement) => S, v0: V) {
  const [v, setV] = useState<V>(v0);
  const [touched, setTouched] = useState(false);
  const [got, setGot] = useState<Record<number, boolean>>({});
  const [sheet, setSheet] = useState<How | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const stepRef = useRef(step);
  stepRef.current = step;
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const w = make(c);
      w.setScene(stepRef.current);
      return w;
    },
    (w) => place(layer.current, w),
  );
  useEffect(() => {
    resetView();
  }, []);
  useEffect(() => {
    if (show.current) {
      show.current.v = { ...v0 };
      show.current.setScene(step);
    }
    setV({ ...v0 });
    setTouched(false);
    document.title = `${def.heads[step - 1]} — FEMラボ ${def.name} ${step}/${def.heads.length}`;
  }, [step, show, def, v0]);
  const set = (p: Partial<V>) => {
    setTouched(true);
    if (show.current) Object.assign(show.current.v, p);
    setV((o) => ({ ...o, ...p }));
  };
  const ask = useCallback((h: How) => setSheet(h), []);
  const close = useCallback(() => setSheet(null), []);
  /** 図を最後まで動かしたか。一度動かせば、戻しても説明は残る */
  const useDone = (reached: boolean) => {
    useEffect(() => {
      if (reached) setGot((o) => (o[step] ? o : { ...o, [step]: true }));
    }, [reached, step]);
    return !!got[step];
  };
  return { v, set, show, canvasRef, capRef, layer, touched, sheet, ask, close, useDone };
}

interface FrameProps {
  def: PickDef;
  step: number;
  done: boolean;
  fig: Pick<ReturnType<typeof usePick<object, FigShow & { v: object }>>, 'show' | 'canvasRef' | 'capRef' | 'layer' | 'touched' | 'sheet' | 'close'>;
  tags: ReactNode;
  grip?: GripDef;
  /** 比べる表(PC は図の下、スマホは文の下)。wait = 出る前の一言 */
  table?: { wide: ReactNode; narrow: ReactNode; wait: string };
  report: ReactNode;
  children: ReactNode;
}
export function Frame({ def, step, done, fig, tags, grip, table, report, children }: FrameProps) {
  const N = def.heads.length;
  return (
    <div className="mx-auto max-w-[1400px] pb-8">
      <header className="flex h-12 items-center gap-2 px-2 sm:px-4">
        <button onClick={() => go('more')} className="h-10 whitespace-nowrap rounded-lg px-2 text-[14px] font-bold text-comp">◀ くわしく</button>
        <p className="hidden text-[14px] font-bold text-ink-dim sm:block">{def.name}</p>
        <nav className="ml-auto flex gap-1.5" aria-label="段">
          {def.heads.map((h, i) => (
            <button key={h} onClick={() => go(`pick-${def.id}-${i + 1}`)} aria-label={`${i + 1} ${h}`} aria-current={step === i + 1 ? 'step' : undefined} className={`num h-9 rounded-full border text-[14px] font-bold ${step === i + 1 ? 'w-12 border-comp bg-comp text-white' : 'w-9 border-studio-600 bg-white text-ink-dim'}`}>{i + 1}</button>
          ))}
        </nav>
      </header>
      <main className="pick">
        <div className="pick-left" data-under={table ? '1' : '0'}>
          <div className="pick-fig overflow-hidden border-y border-studio-600 bg-studio-900 lg:rounded-2xl lg:border">
            <canvas ref={fig.canvasRef} className="absolute inset-0 block h-full w-full" />
            <div ref={fig.layer} className="pointer-events-none absolute inset-0 overflow-hidden">
              <svg className="absolute inset-0 h-full w-full" aria-hidden>
                <line data-track stroke="#6d28d9" strokeOpacity={0.35} strokeWidth={5} strokeLinecap="round" style={{ visibility: 'hidden' }} />
              </svg>
              {tags}
              {grip && <Grip key={step} show={fig.show} hint={!fig.touched} {...grip} />}
            </div>
            <p className="pointer-events-none absolute bottom-1 left-1.5 max-w-[74%] rounded-md bg-white/85 px-1.5 py-0.5 text-[13px] leading-tight text-ink-dim">{def.cond[step - 1]}</p>
            <button onClick={resetView} className="absolute bottom-1 right-1.5 h-9 rounded-lg bg-white/80 px-2 text-[13px] font-bold text-ink-dim" title="背景をなぞると回せます。元の向きに戻す">向きを戻す</button>
          </div>
          {table && <div className="pick-wide">{done ? table.wide : <p className="mt-3 rounded-2xl border border-dashed border-studio-600 px-4 py-6 text-center text-[15px] text-ink-dim">{table.wait}</p>}</div>}
        </div>
        <p ref={fig.capRef} hidden />
        <div className="space-y-3 px-4 pt-3 lg:px-0 lg:pt-0">
          <div>
            <p className="text-[14px] font-bold text-ink-dim">{def.name} {step} / {N}</p>
            <h1 className="jp text-[22px] font-bold leading-snug sm:text-[26px]">{def.heads[step - 1]}</h1>
          </div>
          {children}
          {table && done && <div className="pick-narrow">{table.narrow}</div>}
          <div className="flex gap-2 pt-1">
            {step > 1 && <button onClick={() => go(`pick-${def.id}-${step - 1}`)} className="h-12 w-24 rounded-xl border border-studio-600 bg-white text-[15px] font-bold text-ink-dim">◀ 戻る</button>}
            <button data-next data-done={done ? '1' : '0'} onClick={() => go(step < N ? `pick-${def.id}-${step + 1}` : 'more')} className={`h-12 flex-1 rounded-xl px-4 text-[15px] font-bold ${done ? 'bg-comp text-white' : 'border border-comp bg-white text-comp'}`}>{step < N ? '次へ ▶' : 'くわしくの一覧へ'}</button>
          </div>
        </div>
      </main>
      {step === N && done && report}
      {fig.sheet && <HowSheet h={fig.sheet} onClose={fig.close} />}
    </div>
  );
}

export const P = ({ children }: { children: ReactNode }) => <p className="jp-text text-[16.5px] leading-[1.8] sm:text-[17px]">{children}</p>;
/** 図を動かした後に足す説明 */
export const After = ({ done, children }: { done: boolean; children: ReactNode }) =>
  done ? <div className="telop space-y-3" data-after>{children}</div> : <p className="rounded-xl border border-dashed border-gold/50 px-3 py-2 text-[14px] text-gold">図を動かすと、続きの説明が出ます。</p>;
/** 選び方の決まり */
export const Rule = ({ children }: { children: ReactNode }) => (
  <div className="rounded-2xl border-2 border-gold bg-white p-4">
    <p className="text-[14px] font-bold text-gold">選び方</p>
    <p className="jp-text mt-1 text-[17px] font-bold leading-[1.75]">{children}</p>
  </div>
);
/** 押すと意味が出る言葉 */
export const Term = ({ word, ask, children }: { word: [string, string]; ask: (h: How) => void; children: ReactNode }) => (
  <button onClick={() => ask({ title: word[0], label: '言葉', steps: [['意味', word[1]]] })} className="border-b-2 border-dotted border-comp font-bold text-comp">{children}</button>
);

/** 横の棒で、値を比べる */
export function Bars({ rows, title, limit }: { rows: [string, number, string, string][]; title: string; limit?: [number, string] }) {
  return (
    <div className="rounded-xl border border-studio-600 bg-white px-3 py-2.5">
      <div className="flex justify-between text-[13px] font-bold text-ink-dim"><span>{title}</span>{limit && <span className="text-yield">縦の線 = {limit[1]}</span>}</div>
      {rows.map(([name, k, val, c]) => (
        <div key={name} className="mt-1.5">
          <div className="flex justify-between text-[14px] font-bold"><span>{name}</span><span className="num">{val}</span></div>
          <div className="relative mt-0.5 h-3 rounded-full bg-studio-700">
            <div className={`h-full rounded-full ${c}`} style={{ width: `${Math.min(100, Math.max(0, k * 100))}%` }} />
            {limit && <div className="absolute -inset-y-0.5 w-[2.5px] rounded bg-yield" style={{ left: `${limit[0] * 100}%` }} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 3つを比べる表。short はスマホで縦に並べるときの名前。hot = 目立たせる行 */
export function Table({ names, short, rows, hot, cards = false }: { names: string[]; short: string[]; rows: [string, ReactNode, ReactNode, ReactNode][]; hot: number; cards?: boolean }) {
  if (cards)
    return (
      <div className="telop divide-y divide-studio-600 rounded-2xl border border-studio-600 bg-white">
        {rows.map(([h, ...c], i) => (
          <div key={h} className={`px-3 py-2.5 ${i === hot ? 'bg-gold/5' : ''}`}>
            <p className={`text-[14px] font-bold ${i === hot ? 'text-gold' : 'text-ink-dim'}`}>{h}</p>
            {c.map((x, j) => (
              <div key={j} className="mt-1 grid grid-cols-[76px_1fr] text-[15px] leading-snug">
                <span className="font-bold">{short[j]}</span>
                <span className="jp-text">{x}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    );
  return (
    <div className="telop mt-3 overflow-x-auto rounded-2xl border border-studio-600 bg-white">
      <table className="w-full min-w-[560px] table-fixed border-collapse text-[14.5px] leading-snug">
        <thead>
          <tr className="border-b-2 border-studio-600 text-left text-[15px]">
            <th className="w-[92px] px-2 py-2" />
            {names.map((k) => <th key={k} className="px-2 py-2">{k}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([h, ...c], i) => (
            <tr key={h} className={`border-b border-studio-600 last:border-0 ${i === hot ? 'bg-gold/5' : ''}`}>
              <th className={`px-2 py-2 text-left align-top text-[13px] ${i === hot ? 'text-gold' : 'text-ink-dim'}`}>{h}</th>
              {c.map((x, j) => <td key={j} className={`jp px-2 py-2 align-top ${i === hot ? 'font-bold' : ''}`}>{x}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 段5: 場面を読んで選ぶ。k = 選んだ番号、say = [一言, 説明] */
export interface Question<K extends string> {
  q: string;
  ok: K;
  opts: { k: K; label: string; say: [string, string] }[];
}
export function Choose<K extends string>({ quiz, q, ans, lead, onPick, onNext }: { quiz: Question<K>[]; q: number; ans: Record<number, K>; lead: string; onPick: (k: K) => void; onNext: (q: number) => void }) {
  const z = quiz[q];
  const a = ans[q];
  const o = z.opts.find((x) => x.k === a);
  const good = a === z.ok;
  return (
    <>
      <div className="flex gap-1.5" role="tablist" aria-label="問い">
        {quiz.map((_, i) => (
          <button key={i} role="tab" aria-selected={i === q} onClick={() => onNext(i)} className={`h-9 flex-1 rounded-lg border text-[14px] font-bold ${i === q ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-white text-ink-dim'}`}>問い {i + 1}{ans[i] ? ' ✓' : ''}</button>
        ))}
      </div>
      <p className="jp-text text-[18px] font-bold leading-[1.7]">{z.q}</p>
      <p className="text-[14px] text-ink-dim">{lead}</p>
      <div className="grid grid-cols-3 gap-2">
        {z.opts.map(({ k, label }) => (
          <button key={k} data-pick={k} onClick={() => onPick(k)} aria-pressed={a === k} className={`jp min-h-[52px] rounded-xl border-2 px-1 py-1.5 font-bold leading-snug ${label.length > 5 ? 'text-[14.5px]' : 'text-[16px]'} ${a === k ? (k === z.ok ? 'border-comp bg-comp text-white' : 'border-yield bg-white text-yield') : 'border-studio-600 bg-white text-ink'}`}>{label}</button>
        ))}
      </div>
      {o && (
        <div key={`${q}${a}`} className={`telop rounded-2xl border-2 bg-white p-4 ${good ? 'border-comp' : 'border-yield'}`} aria-live="polite">
          <p className={`text-[17px] font-bold ${good ? 'text-comp' : 'text-yield'}`}>{o.say[0]}</p>
          <p className="jp-text mt-1 text-[16px] leading-[1.75]">{o.say[1]}</p>
          {!good && <p className="mt-2 text-[14px] text-ink-dim">ほかの答えも選んでみてください。</p>}
        </div>
      )}
      {good && q < quiz.length - 1 && <button onClick={() => onNext(q + 1)} className="h-12 w-full rounded-xl border border-comp bg-white text-[15px] font-bold text-comp">問い {q + 2} へ ▶</button>}
    </>
  );
}

/** 最後に、報告書で聞くこと */
export const Asks = ({ title, items, children }: { title: string; items: [string, string][]; children: ReactNode }) => (
  <div className="space-y-3 px-3 pt-5 sm:px-4">
    <section className="rounded-2xl border border-studio-600 bg-white p-4 sm:p-6">
      <h2 className="jp text-[20px] font-bold">{title}</h2>
      <ol className="mt-2 list-decimal space-y-2 pl-6 text-[16.5px] leading-[1.75]">
        {items.map(([a, b]) => <li key={a}><b>{a}</b>{b}</li>)}
      </ol>
    </section>
    {children}
  </div>
);
