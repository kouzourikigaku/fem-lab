import { lazy, useEffect, type ComponentType } from 'react';
import { go } from '../route.ts';
import { nb } from './parts.tsx';
import { SHELVES, TOPICS, type TopicId } from './topics.ts';

type Page = ComponentType<{ fig: number }>;
const page = (f: () => Promise<{ default: Page }>) => lazy(f);
// 題ごとに、開いたときに読む
const PAGES: Record<TopicId, Page> = {
  dim: page(() => import('./Dim.tsx')),
  elem: page(() => import('./Elem.tsx')),
  support: page(() => import('./Support.tsx')),
  cut: page(() => import('./Cut.tsx')),
  load: page(() => import('./Load.tsx')),
  yield: page(() => import('./Yield.tsx')),
  conc: page(() => import('./Conc.tsx')),
  pdelta: page(() => import('./Pdelta.tsx')),
  buckling: page(() => import('./Buckling.tsx')),
  contact: page(() => import('./Contact.tsx')),
  dyn: page(() => import('./Dyn.tsx')),
  stage: page(() => import('./StageTopic.tsx')),
  mesh: page(() => import('./Mesh.tsx')),
  quirk: page(() => import('./Quirk.tsx')),
  nonlin: page(() => import('./Nonlin.tsx')),
  avg: page(() => import('./Avg.tsx')),
  read: page(() => import('./ReadTopic.tsx')),
  base: page(() => import('./Base.tsx')),
};

export default function More({ topic, fig }: { topic?: TopicId; fig: number }) {
  if (!topic) return <Shelves />;
  const P = PAGES[topic];
  return <P key={topic} fig={fig} />;
}

/** くわしく の一覧: 4つの棚に、18の問い */
function Shelves() {
  useEffect(() => {
    document.title = 'くわしく — FEMラボ';
  }, []);
  return (
    <div className="mx-auto max-w-6xl px-4 pb-8 sm:px-6">
      <header className="flex h-12 items-center">
        <button onClick={() => go('top')} className="h-10 rounded-lg pr-2 text-[14px] font-bold text-comp">◀ トップ</button>
      </header>
      <h1 className="text-[24px] font-bold sm:text-[30px]">くわしく</h1>
      <p className="mt-1 text-[16px] text-ink-dim">気になった問いを選んでください。どれも、動く図で確かめられます。順番はありません。</p>
      <section className="mt-4 rounded-2xl border-2 border-gold bg-white p-3">
        <h2 className="text-[14px] font-bold text-gold">新しい形: 何を決めつけて解くか</h2>
        {[
          ['pick-elem-1', 'どの要素で解くか', '梁・シェル・ソリッド'],
          ['pick-mesh-1', 'どのくらい細かく切るか', '細かさと、1次・2次の要素'],
        ].map(([to, q, sub]) => (
          <button key={to} onClick={() => go(to)} className="mt-1.5 flex min-h-[56px] w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-studio-800">
            <span className="flex-1">
              <span className="jp block text-[17px] font-bold leading-snug">{q}</span>
              <span className="block text-[13px] text-ink-dim">{sub}</span>
            </span>
            <span aria-hidden className="text-gold">▶</span>
          </button>
        ))}
      </section>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {[[0, 3], [1, 2]].map((col) => (
          <div key={col[0]} className="space-y-4">
            {col.map((k) => (
              <section key={k} aria-label={SHELVES[k].name}>
                <h2 className="text-[15px] font-bold text-ink-dim">{SHELVES[k].name}</h2>
                <ul className="mt-1.5 overflow-hidden rounded-2xl border border-studio-600 bg-white">
                  {SHELVES[k].ids.map((id) => (
                    <li key={id} className="border-b border-studio-600 last:border-0">
                      <button onClick={() => go(`more-${id}-1`)} className="flex min-h-[52px] w-full items-center gap-3 px-4 py-1.5 text-left hover:bg-studio-800">
                        <span className="flex-1">
                          <span className="jp block text-[16px] font-bold leading-snug">{nb(TOPICS[id].q)}</span>
                          <span className="block text-[13px] text-ink-dim">{TOPICS[id].name}</span>
                        </span>
                        <span aria-hidden className="text-comp">▶</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
