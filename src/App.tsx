import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Formulas from './stages/Formulas.tsx';
import ComingChapter from './stages/Coming.tsx';
import Ch00 from './chapters/Ch00.tsx';
import Ch01 from './chapters/Ch01.tsx';
import Ch16 from './chapters/Ch16.tsx';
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
import Ch12 from './chapters/Ch12.tsx';
import Ch06 from './chapters/Ch06.tsx';
import Ch04 from './chapters/Ch04.tsx';
import Ch05 from './chapters/Ch05.tsx';
import type { ComponentType } from 'react';
import { CHAPTERS, FIELDS, INTRO } from './chapters.ts';
import { CourseBar } from './ui/CourseBar.tsx';
import { COURSE_STEPS } from './course.ts';
import { go, mark, type Route } from './route.ts';

/** 章の中身(章の映像の部品)。start は最初に開く場面(補足のリンクから途中の場面へ飛ぶとき) */
const PARTS: Record<number, ComponentType<{ start?: number }>> = {
  0: Ch00,
  1: Ch01,
  2: Ch02,
  3: Ch03,
  4: Ch04,
  5: Ch05,
  6: Ch06,
  7: Ch07,
  8: Ch08,
  9: Ch09,
  10: Ch10,
  11: Ch11,
  12: Ch12,
  13: Ch13,
  14: Ch14,
  15: Ch15,
  16: Ch16,
};
/** 中身ができている章(ほかは準備中) */
const READY = new Set<number>(Object.keys(PARTS).map(Number));

/** 章の中身を出す。まだ無い章は fallback(準備中の案内) */
function ChapterBody({ no, part = 0, fallback }: { no: number; part?: number; fallback: ReactNode }) {
  const P = PARTS[no];
  if (!P) return <>{fallback}</>;
  return <P key={no} start={part} />;
}

const KEY = 'fem-lab-progress-v5';
/** 前の版の保存(章の番号の並べ替えの前)。10・11・12章は、いまの 11・12・10章 */
const OLD_KEY = 'fem-lab-progress-v4';
const OLD_NO: Record<string, number> = { 10: 11, 11: 12, 12: 10 };
function loadBest(): Record<number, number> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      const old = JSON.parse(localStorage.getItem(OLD_KEY) ?? '{}');
      if (!old || typeof old !== 'object') return {};
      const v: Record<number, number> = {};
      for (const k in old) v[OLD_NO[k] ?? Number(k)] = old[k];
      return v;
    }
    const v = JSON.parse(raw);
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

export default function App({ route }: { route: Extract<Route, { page: 'ch' | 'doc' }> }) {
  // メインは映像。「式と Q&A」は補足として開き、閉じると映像の同じ場面・同じ位置へ戻る
  const [view, setView] = useState<'movie' | 'doc'>(route.page === 'doc' ? 'doc' : 'movie');
  // 開く章と場面は URL から
  const [stage, setStage] = useState(route.page === 'ch' ? route.ch : 1);
  /** 章の中の部品(前半・後半)。補足のリンクから後半を開くときに使う */
  const [part, setPart] = useState({ no: route.page === 'ch' ? route.scene - 1 : 0, n: 0 });
  const [tab, setTab] = useState({ name: (route.page === 'doc' && route.tab) || '知識体系の地図', n: 0 });
  const [cur, setCur] = useState({ scene: part.no, total: 1 });
  const [best, setBest] = useState<Record<number, number>>(loadBest);
  const navRef = useRef<HTMLElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  // 選んだ章のボタンを、横に流れる帯の見える所へ
  useEffect(() => {
    navRef.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    fieldRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [stage]);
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
  // いまの章・場面(補足ならタブ)を URL に書く。場面ごとに共有・しおりができる
  useEffect(() => {
    if (view === 'doc') mark(`doc-${encodeURIComponent(tab.name)}`);
    else if (cur.total > 0) mark(`ch-${stage}-${cur.scene + 1}`);
  }, [view, tab, stage, cur]);
  // URL の側が変わったとき(戻る・進む、リンク)は、そこを開く
  const at = route.page === 'doc' ? `d${route.tab}` : `c${route.ch}/${route.scene}`;
  const firstAt = useRef(at);
  useEffect(() => {
    if (firstAt.current === at) return;
    firstAt.current = at;
    if (route.page === 'doc') openDoc(route.tab || undefined);
    else openStage(route.ch, route.scene - 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  // 要点コース: いまの場面の番号(null = コースの外)。この端末に残す
  const [course, setCourse] = useState<number | null>(() => {
    try {
      const v = localStorage.getItem('fem-lab-course-v1');
      const k = v === null ? NaN : Number(v);
      return Number.isInteger(k) && k >= 0 && k < COURSE_STEPS.length ? k : null;
    } catch {
      return null;
    }
  });
  const goCourse = (k: number | null) => {
    setCourse(k);
    try {
      if (k === null) localStorage.removeItem('fem-lab-course-v1');
      else localStorage.setItem('fem-lab-course-v1', String(k));
    } catch {
      /* 保存できなくても進める */
    }
    if (k !== null) openStage(COURSE_STEPS[k].ch, COURSE_STEPS[k].at);
  };
  const goCourseRef = useRef(goCourse);
  goCourseRef.current = goCourse;
  useEffect(() => {
    const on = (e: Event) => goCourseRef.current((e as CustomEvent<number>).detail ?? 0);
    window.addEventListener('start-course', on);
    return () => window.removeEventListener('start-course', on);
  }, []);
  // 最後の場面(実験室を含む)の「次の章へ」: 帯の並びで次の章を開く(0章の次は 1章)
  useEffect(() => {
    const on = () => {
      const nx = CHAPTERS.find((c) => c.no === stageRef.current + 1);
      if (nx) openStage(nx.no);
    };
    const open = (e: Event) => openStage((e as CustomEvent<number>).detail);
    window.addEventListener('next-chapter', on);
    window.addEventListener('open-chapter', open);
    return () => {
      window.removeEventListener('next-chapter', on);
      window.removeEventListener('open-chapter', open);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const movie = view === 'movie';
  // 全体の進み具合は、公開している章(中身のある章)の平均
  const open = CHAPTERS.filter((c) => READY.has(c.no));
  const all = open.length ? open.reduce((a, c) => a + (best[c.no] ?? 0), 0) / open.length : 0;
  const st = stage === 0 ? INTRO : CHAPTERS[stage - 1];
  return (
    <div className={`mx-auto max-w-7xl px-3 pb-12 sm:px-4 ${course !== null ? 'in-course' : ''}`}>
      <header className="pt-3 pb-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <h1 className="whitespace-nowrap text-lg font-bold tracking-wide sm:text-xl">
            <button onClick={() => go('top')} className="font-bold" title="トップへ">
              <span className="mr-1 text-comp">◀</span>FEMラボ
            </button>
          </h1>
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
            <button
              onClick={() => openStage(0)}
              aria-pressed={stage === 0}
              className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[12.5px] font-bold ${stage === 0 ? 'border-ink bg-ink text-white' : 'border-comp bg-white text-comp'}`}
            >
              <span className="mr-1 opacity-60">0</span>
              全体像
            </button>
            {course === null && (
              <button
                onClick={() => goCourse(0)}
                className="shrink-0 rounded-full border border-gold bg-gold/15 px-2.5 py-0.5 text-[12.5px] font-bold text-ink"
                title="各章の要の場面だけを、解析の流れの順につないだ道"
              >
                要点コース(約50分)
              </button>
            )}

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
            {[INTRO, ...CHAPTERS].map((c) => {
              const on = c.no === stage;
              const b = best[c.no] ?? 0;
              const ready = READY.has(c.no);
              return (
                <button
                  key={c.no}
                  onClick={() => openStage(c.no)}
                  aria-current={on ? 'page' : undefined}
                  className={`shrink-0 rounded-lg border px-2.5 pt-1.5 pb-1 text-left transition-colors ${
                    on ? 'border-comp bg-studio-700 text-ink' : 'border-studio-600 bg-studio-900 text-ink-dim hover:border-ink-dim'
                  }`}
                >
                  <span className="flex items-center gap-1 text-[14.5px] font-bold leading-tight">
                    <span className="num text-xs opacity-60">{c.no}</span>
                    {c.title}
                  </span>
                  <span className="block text-[11px] leading-tight opacity-70">{c.sub}</span>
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
      </header>
      {movie && course !== null && <CourseBar i={course} onGo={(k) => goCourse(Math.max(0, Math.min(COURSE_STEPS.length - 1, k)))} onQuit={() => goCourse(null)} />}
      <div hidden={!movie}>
        <ChapterBody key={`${stage}-${part.n}`} no={stage} part={part.no} fallback={<ComingChapter ch={st} />} />
      </div>
      <div hidden={movie} className="pb-24">
        <Formulas key={tab.n} initial={tab.name} onStage={openStage} />
      </div>
      {!movie && (
        // 補足の下端の専用の帯(本文はこの帯の上で終わる。帯は不透明で、本文の上に浮かせない)
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-studio-600 bg-studio-950 px-3 py-2 print:hidden">
        <button
          onClick={back}
          className="mx-auto flex w-full max-w-md items-center gap-2 rounded-xl bg-comp px-4 py-2 text-left text-white"
        >
          <span className="text-lg font-bold">◀</span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight">{READY.has(stage) ? '映像に戻る' : '章の案内に戻る'}</span>
            <span className="block truncate text-[11px] leading-tight opacity-90">
              {READY.has(stage) && cur.total > 0 ? `${stage}章「${st.title}」 場面 ${cur.scene + 1} / ${cur.total} の続きから` : `${stage}章「${st.title}」`}
            </span>
          </span>
        </button>
        </div>
      )}
    </div>
  );
}
