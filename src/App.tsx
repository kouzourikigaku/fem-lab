import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Formulas from './stages/Formulas.tsx';
import Coming from './stages/Coming.tsx';
import Stage1 from './stages/Stage1.tsx';
import Stage2 from './stages/Stage2.tsx';
import Stage3 from './stages/Stage3.tsx';
import Stage4 from './stages/Stage4.tsx';
import Stage5 from './stages/Stage5.tsx';
import Stage6 from './stages/Stage6.tsx';
import Stage7 from './stages/Stage7.tsx';
import Stage8 from './stages/Stage8.tsx';
import StageName from './stages/StageName.tsx';
import StageBC from './stages/StageBC.tsx';
import { OverviewMap } from './ui/Series.tsx';

/**
 * 映像の並び: 原理 → 解析の名前を読む(6項目)→ 項目ごとの対比(材料・形・要素・初期不整と座屈・荷重と時間)
 * → 共通(境界条件・答えを疑う・解析を選ぶ)。comp は中身の部品(作った順の番号のまま)
 */
export const STAGES = [
  { no: 1, title: 'FEM の考え方', sub: '原理: 切ってバネでつなぐ', plan: '' },
  { no: 2, title: '解析の名前を読む', sub: '6つの項目', plan: '' },
  { no: 3, title: '材料', sub: '弾性 ⇔ 弾塑性', plan: '' },
  { no: 4, title: '形', sub: '微小変位 ⇔ 大変形', plan: '' },
  { no: 5, title: '要素', sub: 'ビーム ⇔ シェル・ソリッド', plan: '' },
  { no: 6, title: '初期不整と座屈', sub: '座屈の評価は3通り', plan: '' },
  { no: 7, title: '荷重と時間', sub: '静的 ⇔ 動的', plan: '' },
  { no: 8, title: '境界条件', sub: '支え方と荷重のかけ方', plan: '' },
  { no: 9, title: '答えを疑う', sub: 'メッシュ・特異点・手計算', plan: '' },
  { no: 10, title: '解析を選ぶ', sub: '課題 → 手法 → 協議', plan: '' },
];

const KEY = 'fem-lab-progress-v3';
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
  const [tab, setTab] = useState({ name: '分類の地図', n: 0 });
  const [cur, setCur] = useState({ scene: 0, total: 1 });
  const [best, setBest] = useState<Record<number, number>>(loadBest);
  const scroll = useRef({ movie: 0, doc: 0 });
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const viewRef = useRef(view);
  viewRef.current = view;

  const openStage = (n: number) => {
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
  const all = STAGES.reduce((a, s) => a + (best[s.no] ?? 0), 0) / STAGES.length;
  const st = STAGES[stage - 1];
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
            <span className="block text-[11px] leading-tight opacity-80">{STAGES.length}本・全体 {pct(all)}</span>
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
          <nav className="mt-2 -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1" aria-label="映像">
            {STAGES.map((s) => {
              const on = s.no === stage;
              const b = best[s.no] ?? 0;
              return (
                <button
                  key={s.no}
                  onClick={() => openStage(s.no)}
                  aria-current={on ? 'page' : undefined}
                  className={`shrink-0 rounded-lg border px-3 pt-1.5 pb-1 text-left transition-colors ${
                    on ? 'border-comp bg-studio-700 text-ink' : 'border-studio-600 bg-studio-900 text-ink-dim hover:border-ink-dim'
                  }`}
                >
                  <span className="block text-[15px] font-bold leading-tight">
                    <span className="mr-1 text-xs opacity-60">{s.no}</span>
                    {s.title}
                  </span>
                  <span className="block text-[11px] leading-tight opacity-70">{s.sub}</span>
                  <span className="mt-1 flex items-center gap-1.5" aria-label={`見た割合 ${pct(b)}`}>
                    <span className="h-1 flex-1 overflow-hidden rounded-full bg-studio-600">
                      <span className="block h-full rounded-full bg-comp" style={{ width: pct(b) }} />
                    </span>
                    <span className="num text-[10px] leading-none">{b >= 1 ? '✓' : pct(b)}</span>
                  </span>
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
            <summary className="cursor-pointer text-[14px] font-bold text-comp">全体の地図: 10本で FEM 解析の全体像をつかむ</summary>
            <div className="mt-1.5 pb-1.5">
              <OverviewMap
                cur={stage}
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
        {stage === 1 ? <Stage1 /> : stage === 2 ? <StageName /> : stage === 3 ? <Stage3 /> : stage === 4 ? <Stage4 /> : stage === 5 ? <Stage2 /> : stage === 6 ? <Stage5 /> : stage === 7 ? <Stage6 /> : stage === 8 ? <StageBC /> : stage === 9 ? <Stage7 /> : stage === 10 ? <Stage8 /> : <Coming key={stage} no={st.no} title={st.title} plan={st.plan} />}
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
            <span className="block text-[15px] font-bold leading-tight">映像に戻る</span>
            <span className="block truncate text-[11px] leading-tight opacity-90">
              映像{stage}「{st.title}」 場面 {cur.scene + 1} / {cur.total} の続きから
            </span>
          </span>
        </button>
      )}
    </div>
  );
}
