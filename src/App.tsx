import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Formulas from './stages/Formulas.tsx';
import ComingChapter from './stages/Coming.tsx';
import Ch01 from './chapters/Ch01.tsx';
import Ch02 from './chapters/Ch02.tsx';
import Ch03 from './chapters/Ch03.tsx';
import Ch07 from './chapters/Ch07.tsx';
import Ch13 from './chapters/Ch13.tsx';
import Ch14 from './chapters/Ch14.tsx';
import Ch15 from './chapters/Ch15.tsx';
import Ch08 from './chapters/Ch08.tsx';
import Ch09 from './chapters/Ch09.tsx';
import Ch10 from './chapters/Ch10.tsx';
import Ch11 from './chapters/Ch11.tsx';
import Ch06 from './chapters/Ch06.tsx';
import Ch04 from './chapters/Ch04.tsx';
import Ch05 from './chapters/Ch05.tsx';
import type { ComponentType } from 'react';
import { CHAPTERS, FIELDS, visibleChapters } from './chapters.ts';
import { ChapterMap } from './ui/ChapterMap.tsx';
import { PrioBadge } from './ui/PrioBadge.tsx';

/**
 * 章の中身。いまは前の版の映像を、移し先の章に仮に差し込んでいる(段階ごとに章の映像として作り直す)。
 * 2つある章は、章の中の切り替えで見せる
 */
const PARTS: Record<number, { name: string; C: ComponentType<{ start?: number }> }[]> = {
  1: [{ name: '', C: Ch01 }],
  2: [{ name: '', C: Ch02 }],
  3: [{ name: '', C: Ch03 }],
  4: [{ name: '', C: Ch04 }],
  5: [{ name: '', C: Ch05 }],
  6: [{ name: '', C: Ch06 }],
  7: [{ name: '', C: Ch07 }],
  8: [{ name: '', C: Ch08 }],
  9: [{ name: '', C: Ch09 }],
  10: [{ name: '', C: Ch10 }],
  11: [{ name: '', C: Ch11 }],
  13: [{ name: '', C: Ch13 }],
  14: [{ name: '', C: Ch14 }],
  15: [{ name: '', C: Ch15 }],
};
/** 前の版の映像のまま差し込んでいる章(作り直しの予定) */
const OLD = new Set<number>([]);
/** 中身ができている章(ほかは準備中) */
const READY = new Set<number>(Object.keys(PARTS).map(Number));

/** 章の中身を出す。部品が2つある章は切り替えのボタンを付ける */
function ChapterBody({ no, part = 0, fallback }: { no: number; part?: number; fallback: ReactNode }) {
  const parts = PARTS[no];
  // 部品が2つある章では part は前半・後半、1つの章では最初に開く場面
  const [i, setI] = useState(parts && parts.length > 1 ? part : 0);
  if (!parts) return <>{fallback}</>;
  const P = parts[Math.min(i, parts.length - 1)].C;
  return (
    <>
      {OLD.has(no) && (
        <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[13px] leading-snug text-ink">
          この章の映像は、前の版のものです(章の流れに合わせた作り直しを準備中)。中の「映像n」「6項目」の言い方は前の版のままです。
        </p>
      )}
      {parts.length > 1 && (
        <div className="mt-2 flex gap-1.5" role="group" aria-label="章の前半と後半">
          {parts.map((p, k) => (
            <button
              key={p.name}
              onClick={() => setI(k)}
              aria-pressed={k === i}
              className={`rounded-lg border px-3 py-1 text-[13px] font-bold ${k === i ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-studio-900 text-ink-dim'}`}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
      <P key={`${no}-${i}`} start={parts.length > 1 ? 0 : part} />
    </>
  );
}

const KEY = 'fem-lab-progress-v4';
function loadBest(): Record<number, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}
function saveBest(v: Record<number, number>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* 保存できなくても動く */
  }
}
const pct = (x: number) => `${Math.round(x * 100)}%`;

export default function App() {
  // メインは映像。「式と Q&A」は補足として開き、閉じると映像の同じ場面・同じ位置へ戻る
  const [view, setView] = useState<'movie' | 'doc'>('movie');
  const [stage, setStage] = useState(1);
  /** 章の中の部品(前半・後半)。補足のリンクから後半を開くときに使う */
  const [part, setPart] = useState({ no: 0, n: 0 });
  const [tab, setTab] = useState({ name: '知識体系の地図', n: 0 });
  const [cur, setCur] = useState({ scene: 0, total: 1 });
  const [best, setBest] = useState<Record<number, number>>(loadBest);
  const [onlyS, setOnlyS] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  // 選んだ章のボタンを、横に流れる帯の見える所へ
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    fieldRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [stage, onlyS]);
  const scroll = useRef({ movie: 0, doc: 0 });
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const viewRef = useRef(view);
  viewRef.current = view;

  /** 章を開く。p(前半・後半)を指定したとき、または章が変わるときだけ、章の中身を最初から作り直す */
  const openStage = (n: number, p?: number) => {
    const changed = n !== stageRef.current;
    if (changed) setCur({ scene: 0, total: 0 });
    if (changed || p !== undefined) setPart((o) => ({ no: p ?? 0, n: o.n + 1 }));
    if (viewRef.current === 'doc') scroll.current.doc = window.scrollY;
    const same = n === stageRef.current;
    setView('movie');
    setStage(n);
    const y = same && viewRef.current === 'doc' ? scroll.current.movie : 0;
    requestAnimationFrame(() => window.scrollTo({ top: y }));
  };
  const openDoc = (tabName?: string, id?: string) => {
    if (viewRef.current === 'movie') scroll.current.movie = window.scrollY;
    if (tabName) setTab((t) => ({ name: tabName, n: t.n + 1 }));
    setView('doc');
    const y = tabName ? 0 : scroll.current.doc;
    requestAnimationFrame(() => window.scrollTo({ top: y }));
    // 節を指定されたら、描き終わってからその節へ
    if (id) setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 120);
  };
  const back = () => openStage(stageRef.current);

  // 映像のページから「式と Q&A」の指定のタブを開く
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ tab: string; id?: string }>).detail;
      openDoc(d.tab, d.id);
    };
    window.addEventListener('open-formulas', on);
    return () => window.removeEventListener('open-formulas', on);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 映像の場面が進んだら、進み具合を記録する(映像ごとに、いちばん先まで見た割合)。
  // 子の useEffect より先に受け取りを始めるため useLayoutEffect
  useLayoutEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ scene: number; total: number }>).detail;
      setCur(d);
      const f = (d.scene + 1) / d.total;
      setBest((b) => {
        const k = stageRef.current;
        if ((b[k] ?? 0) >= f) return b;
        const next = { ...b, [k]: f };
        saveBest(next);
        return next;
      });
    };
    window.addEventListener('scene-change', on);
    return () => window.removeEventListener('scene-change', on);
  }, []);

  // 入口の全体の地図: 初めて来た人には開いて見せ、閉じたら次からは閉じたまま
  const [mapOpen, setMapOpen] = useState(() => {
    try {
      return !localStorage.getItem('fem-lab-map-closed');
    } catch {
      return true;
    }
  });
  const toggleMap = (open: boolean) => {
    setMapOpen(open);
    try {
      if (open) localStorage.removeItem('fem-lab-map-closed');
      else localStorage.setItem('fem-lab-map-closed', '1');
    } catch {
      /* 保存できなくても動く */
    }
  };

  const movie = view === 'movie';
  // 全体の進み具合は、公開している章(中身のある章)の平均
  const open = CHAPTERS.filter((c) => READY.has(c.no));
  const all = open.length ? open.reduce((a, c) => a + (best[c.no] ?? 0), 0) / open.length : 0;
  const st = CHAPTERS[stage - 1];
  const shown = visibleChapters(onlyS, stage);
  return (
    <div className="mx-auto max-w-7xl px-3 pb-12 sm:px-4">
      <header className="pt-3 pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="whitespace-nowrap text-lg font-bold tracking-wide sm:text-xl">FEMラボ</h1>
          <button
            onClick={() => openStage(stage)}
            aria-current={movie ? 'page' : undefined}
            className={`rounded-xl border-2 px-4 py-1.5 text-left transition-colors ${movie ? 'border-comp bg-comp text-white' : 'border-comp bg-studio-900 text-comp'}`}
          >
            <span className="block text-[15px] font-bold leading-tight">映像で学ぶ</span>
            <span className="block text-[11px] leading-tight opacity-80">公開 {open.length}章・全体 {pct(all)}</span>
          </button>
          <button
            onClick={() => (movie ? openDoc() : undefined)}
            aria-current={!movie ? 'page' : undefined}
            className={`rounded-lg border px-3 py-1.5 text-left text-ink transition-colors ${!movie ? 'border-ink bg-studio-800' : 'border-studio-600 bg-studio-900'}`}
          >
            <span className="block text-[13px] font-bold leading-tight">式と Q&amp;A</span>
            <span className="block text-[10px] leading-tight opacity-70">補足</span>
          </button>
        </div>
        {movie && (
          <div ref={fieldRef} className="mt-2 -mx-3 flex items-center gap-1.5 overflow-x-auto px-3" role="group" aria-label="分野">
            <label className="flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap pr-1 text-[12.5px] font-bold text-ink-dim">
              <input type="checkbox" checked={onlyS} onChange={(e) => setOnlyS(e.target.checked)} className="accent-[var(--color-yield)]" />
              S を含む章だけ
            </label>

            {FIELDS.map((f) => {
              const on = st.field === f.no;
              return (
                <button
                  key={f.no}
                  onClick={() => openStage(CHAPTERS.find((c) => c.field === f.no)!.no)}
                  aria-pressed={on}
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[12.5px] font-bold ${on ? 'border-ink bg-ink text-white' : 'border-studio-600 bg-studio-900 text-ink-dim hover:border-ink-dim'}`}
                >
                  <span className="mr-1 opacity-60">{f.no}</span>
                  {f.name}
                </button>
              );
            })}
          </div>
        )}
        {movie && (
          <nav ref={navRef} className="mt-1.5 -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" aria-label="章">
            {shown.map((c) => {
              const on = c.no === stage;
              const b = best[c.no] ?? 0;
              const dim = onlyS && !c.hasS && c.weakS;
              // 絞り込みの対象でないのに、選んでいるので残している章
              const kept = onlyS && !c.hasS && !c.weakS;
              const ready = READY.has(c.no);
              return (
                <button
                  key={c.no}
                  onClick={() => openStage(c.no)}
                  aria-current={on ? 'page' : undefined}
                  className={`shrink-0 rounded-lg border px-2.5 pt-1.5 pb-1 text-left transition-colors ${
                    on ? 'border-comp bg-studio-700 text-ink' : 'border-studio-600 bg-studio-900 text-ink-dim hover:border-ink-dim'
                  } ${dim ? 'opacity-60' : ''}`}
                >
                  <span className="flex items-center gap-1 text-[14.5px] font-bold leading-tight">
                    <span className="num text-xs opacity-60">{c.no}</span>
                    <PrioBadge prio={c.prio} />
                    {c.title}
                  </span>
                  <span className="block text-[11px] leading-tight opacity-70">{kept ? '選んでいるため表示' : dim ? c.prioNote : c.sub}</span>
                  {ready ? (
                    <span className="mt-1 flex items-center gap-1.5" aria-label={`見た割合 ${pct(b)}`}>
                      <span className="h-1 flex-1 overflow-hidden rounded-full bg-studio-600">
                        <span className="block h-full rounded-full bg-comp" style={{ width: pct(b) }} />
                      </span>
                      <span className="num text-[10px] leading-none">{b >= 1 ? '✓' : pct(b)}</span>
                    </span>
                  ) : (
                    <span className="mt-1 block text-[10px] font-bold leading-none text-yield">準備中</span>
                  )}
                </button>
              );
            })}
          </nav>
        )}
        {movie && (
          <details
            open={mapOpen}
            onToggle={(e) => {
              const o = (e.currentTarget as HTMLDetailsElement).open;
              if (o !== mapOpen) toggleMap(o);
            }}
            className="mt-1.5 rounded-xl border border-studio-600 bg-studio-800/60 px-3 py-1.5"
          >
            <summary className="cursor-pointer text-[14px] font-bold text-comp">全体の地図: 6分野・15章で FEM 解析の全体像をつかむ</summary>
            <div className="mt-1.5 pb-1.5">
              <ChapterMap
                cur={stage}
                ready={(n) => READY.has(n)}
                onStage={(n) => {
                  toggleMap(false);
                  openStage(n);
                }}
              />
            </div>
          </details>
        )}
      </header>
      <div hidden={!movie}>
        <ChapterBody key={`${stage}-${part.n}`} no={stage} part={part.no} fallback={<ComingChapter ch={st} />} />
      </div>
      <div hidden={movie} className="pb-20">
        <Formulas key={tab.n} initial={tab.name} onStage={openStage} />
      </div>
      {!movie && (
        <button
          onClick={back}
          className="fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-comp px-4 py-2.5 text-left text-white shadow-lg shadow-black/20"
        >
          <span className="text-lg font-bold">◀</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight">{READY.has(stage) ? '映像に戻る' : '章の案内に戻る'}</span>
            <span className="block truncate text-[11px] leading-tight opacity-90">
              {READY.has(stage) && cur.total > 0 ? `${stage}章「${st.title}」 場面 ${cur.scene + 1} / ${cur.total} の続きから` : `${stage}章「${st.title}」`}
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
