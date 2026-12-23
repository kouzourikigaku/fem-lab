import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { go } from '../route.ts';
import { resetView } from '../three/view.ts';
import { At, Grip, HowSheet, Num, Tag, place, type How } from '../ui/fig.tsx';
import { Key, useShow } from '../ui/Story.tsx';
import type { Side, TopicShow } from './kit3d.ts';
import { Fold, SymTex, nb } from './parts.tsx';
import { TOPICS, nextTopic, type TopicId } from './topics.ts';

/**
 * くわしく の題のページ。問いと答え → 動く図(切り替え)→ 報告書で見る所 → 折りたたみ(式・確かめ・文献)。
 * 題ごとの中身(3D・図の値・下の節)は Def で受け取る。
 */
export interface GripDef {
  vertical?: boolean;
  label: string;
  text: string;
  t: number;
  hintText?: string;
  onMove: (t: number) => void;
  onStep?: (dir: number) => void;
  onEnd?: () => void;
}
export interface View {
  /** 図の言いたいことまで動かしたか */
  done: boolean;
  grip: GripDef;
  tags?: ReactNode;
  graph?: ReactNode;
}
export interface ViewArgs<V> {
  fig: number;
  v: V;
  set: (p: Partial<V>) => void;
  ask: (h: How) => void;
  /** 3D の側の動きの進み(TopicShow.live) */
  live: number;
  /** この図の言いたいことに届いたか */
  got: boolean;
}
export interface Way {
  title: string;
  /** 出てくるもの・起きること */
  out: string;
  check: string;
}
export interface Def<V> {
  id: TopicId;
  make: (c: HTMLCanvasElement) => TopicShow<V>;
  init: V;
  /** グラフを重ねる所(図ごと) */
  sides: Side[];
  view: (a: ViewArgs<V>) => View;
  /** 図の下の「報告書では、ここを見る」 */
  waysTitle: string;
  ways: Way[];
  outLabel?: string;
  /** 折りたたみ。eq は、記号を押せる式 */
  folds: (p: { eq: (tex: string) => ReactNode; ask: (h: How) => void }) => [string, ReactNode][];
  syms?: Record<string, How>;
}

const PANEL: Record<Side, string> = {
  right: 'bottom-[46px] right-1.5 top-1.5 w-[58%] sm:right-2 sm:top-2 lg:w-[55%]',
  top: 'inset-x-1.5 top-1.5 h-[44%] sm:inset-x-2 sm:top-2',
  none: 'hidden',
};

export default function Topic<V extends object>({ def, fig: figIn }: { def: Def<V>; fig: number }) {
  const topic = TOPICS[def.id];
  const N = topic.figs.length;
  const fig = Math.min(N, figIn);
  const [v, setV] = useState<V>(def.init);
  const [live, setLive] = useState(0);
  const [touched, setTouched] = useState(false);
  const [got, setGot] = useState(false);
  const [sheet, setSheet] = useState<How | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const report = useRef<HTMLElement>(null);
  const figRef = useRef(fig);
  figRef.current = fig;

  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const w = def.make(c);
      w.side = def.sides[figRef.current - 1];
      w.setScene(figRef.current);
      return w;
    },
    (w) => {
      place(layer.current, w);
      setLive((o) => (o === w.live ? o : w.live));
    },
  );
  useEffect(() => {
    resetView();
  }, []);
  useEffect(() => {
    if (show.current) {
      show.current.v = { ...def.init };
      show.current.side = def.sides[fig - 1];
      show.current.setScene(fig);
    }
    setV(def.init);
    setLive(0);
    setTouched(false);
    setGot(false);
    document.title = `${topic.q} — FEMラボ くわしく`;
  }, [fig, show, def, topic]);

  const set = (p: Partial<V>) => {
    setTouched(true);
    if (show.current) Object.assign(show.current.v, p);
    setV((o) => ({ ...o, ...p }));
  };
  const ask = useCallback((h: How) => setSheet(h), []);
  const close = useCallback(() => setSheet(null), []);
  const w = def.view({ fig, v, set, ask, live, got });
  useEffect(() => {
    if (w.done) setGot(true);
  }, [w.done]);
  const t = topic.figs[fig - 1];
  const next = nextTopic(def.id);
  const eq = (tex: string) => <SymTex tex={tex} syms={def.syms ?? {}} ask={ask} />;

  return (
    <div className="mx-auto max-w-[1400px]">
      <header className="topic-bar flex h-11 items-center gap-3 px-2 sm:h-12 sm:px-4">
        <button onClick={() => go('more')} className="h-10 whitespace-nowrap rounded-lg px-2 text-[14px] font-bold text-comp">◀ くわしく</button>
        <p className="text-[14px] font-bold text-ink-dim">{topic.name}</p>
      </header>

      <main className="topic">
        <div className="topic-qa px-4 lg:px-0">
          <h1 className="topic-q jp text-[19px] font-bold leading-snug sm:text-[27px]">{nb(topic.q)}</h1>
          <p className="jp-text mt-1 text-[15px] leading-[1.6] sm:text-[18px]">{nb(topic.a)}</p>
        </div>

        <div className="topic-tabs px-3 lg:px-0" role="tablist" aria-label="図" style={{ '--tabs': N } as React.CSSProperties}>
          {N > 1 &&
            topic.figs.map((x, i) => {
              const on = fig === i + 1;
              return (
                <button key={x.tab} role="tab" aria-selected={on} onClick={() => go(`more-${def.id}-${i + 1}`)} className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2 text-left font-bold lg:min-h-[54px] lg:px-3 ${on ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-white text-ink'}`}>
                  <span className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] ${on ? 'bg-white text-comp' : 'bg-studio-700 text-ink-dim'} max-lg:hidden`}>{i + 1}</span>
                  <span className="w-full text-center text-[13px] leading-tight lg:hidden">{x.tab}</span>
                  <span className="hidden text-[17px] leading-snug lg:block">{x.head}</span>
                </button>
              );
            })}
        </div>

        <div className="topic-fig relative overflow-hidden border-y border-studio-600 sm:rounded-2xl sm:border">
          <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
          {w.graph && <div className={`absolute rounded-xl border border-studio-600 bg-white/85 ${PANEL[def.sides[fig - 1]]}`}>{w.graph}</div>}
          <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg className="absolute inset-0 h-full w-full" aria-hidden>
              <line data-track stroke="#6d28d9" strokeOpacity={0.35} strokeWidth={5} strokeLinecap="round" style={{ visibility: 'hidden' }} />
            </svg>
            {w.tags}
            <Grip key={fig} show={show} hint={!touched} {...w.grip} />
          </div>
          <p className="pointer-events-none absolute bottom-1 left-1.5 max-w-[74%] rounded-md bg-white/85 px-1.5 py-0.5 text-[13px] leading-tight text-ink-dim">{t.cond}</p>
          <button onClick={resetView} className="absolute bottom-1 right-1.5 h-9 rounded-lg bg-white/80 px-2 text-[13px] font-bold text-ink-dim" title="背景をなぞると回せます。元の向きに戻す">向きを戻す</button>
        </div>
        <p ref={capRef} hidden />

        <div className="topic-text px-4 lg:px-0">
          <h2 className="topic-head jp text-[18px] font-bold leading-snug lg:hidden">{t.head}</h2>
          <p key={`${fig}-${got}`} className="topic-say telop jp-text min-h-[6.2em] text-[15.5px] leading-[1.55] sm:min-h-[4.7em] sm:text-[17px] lg:min-h-[6.6em] lg:text-[19px] lg:leading-[1.65]" aria-live="polite"><Key text={nb(got ? t.got : t.ask)} /></p>
          <button
            data-next
            data-done={got ? '1' : '0'}
            onClick={() => (fig < N ? go(`more-${def.id}-${fig + 1}`) : report.current?.scrollIntoView({ behavior: 'smooth' }))}
            className={`mt-1.5 h-12 w-full rounded-xl px-5 text-[15px] font-bold ${got ? 'bg-comp text-white' : 'border border-comp bg-white text-comp'}`}
          >
            {fig < N ? '次の図 ▶' : '報告書で見る所 ▼'}
          </button>
        </div>
      </main>

      <div className="space-y-3 px-3 pb-10 pt-4 sm:px-4">
        <section ref={report} className="scroll-mt-3">
          <h2 className="jp text-[20px] font-bold sm:text-[22px]">{def.waysTitle}</h2>
          <div className={`mt-2 grid gap-3 ${def.ways.length === 2 ? 'lg:grid-cols-2' : 'lg:grid-cols-3'}`}>
            {def.ways.map((x) => (
              <article key={x.title} className="rounded-2xl border border-studio-600 bg-white p-4">
                <h3 className="jp text-[17px] font-bold leading-snug">{nb(x.title)}</h3>
                <dl className="mt-2 text-[15.5px] leading-relaxed">
                  <dt className="text-[13px] font-bold text-ink-dim">{def.outLabel ?? '起きること'}</dt>
                  <dd>{nb(x.out)}</dd>
                  <dt className="mt-2 text-[13px] font-bold text-gold">確かめること</dt>
                  <dd className="font-bold">{nb(x.check)}</dd>
                </dl>
              </article>
            ))}
          </div>
        </section>
        {def.folds({ eq, ask }).map(([title, body]) => (
          <Fold key={title} title={title}>{body}</Fold>
        ))}
        {next && (
          <button onClick={() => go(`more-${next}-1`)} className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-comp bg-white px-4 text-left text-[16px] font-bold text-comp sm:px-6">
            <span><span className="mr-3 text-[13px] text-ink-dim">次の問い</span><span className="jp">{TOPICS[next].q}</span></span>
            <span aria-hidden>▶</span>
          </button>
        )}
      </div>
      {sheet && <HowSheet h={sheet} onClose={close} />}
    </div>
  );
}

/** 文献と、つながる映像へのボタン。old = 前の形の映像の場所(章-場面) */
export function Refs({ list, old, more }: { list: string[]; old?: [string, string][]; more?: ReactNode }) {
  return (
    <>
      <ul className="list-disc space-y-1.5 pl-5">
        {list.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2 pt-1">
        {more}
        {old?.map(([label, to]) => (
          <button key={to} onClick={() => go(to)} className="min-h-[48px] rounded-xl border border-studio-600 px-4 text-[15px] font-bold text-ink-dim">{label}</button>
        ))}
      </div>
    </>
  );
}
/** 図の点に付いて動く、押せる数値 / ただの札 */
export const Mark = (p: { id: string; h: How; ask: (h: How) => void; tone?: string; big?: boolean; dx?: number; dy?: number; children: ReactNode }) => (
  <At id={p.id} dx={p.dx} dy={p.dy}><Num h={p.h} ask={p.ask} tone={p.tone} big={p.big}>{p.children}</Num></At>
);
export const Label = (p: { id: string; dx?: number; dy?: number; tone?: string; children: ReactNode }) => (
  <At id={p.id} dx={p.dx} dy={p.dy}><Tag tone={p.tone}>{p.children}</Tag></At>
);
/** 求め方の窓の中身を短く書く */
export const how = (title: string, steps: [string, string][], note?: string): How => ({ title, steps, note });
export const given = (title: string, text: string, note?: string): How => ({ title, given: true, steps: [['決めた値', text]], note });
export const syms = (o: Record<string, [string, string]>): Record<string, How> => Object.fromEntries(Object.entries(o).map(([k, [title, d]]) => [k, { title, label: '記号', steps: [['意味', d]] }]));
export const fmt = (x: number, d = 0) => (Object.is(x, -0) || Math.abs(x) < 0.5 * 10 ** -d ? 0 : x).toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
