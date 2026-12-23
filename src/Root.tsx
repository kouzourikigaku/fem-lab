import { Suspense, lazy, useEffect } from 'react';
import { parseRoute, useHash } from './route.ts';
import Top from './start/Top.tsx';

// 入口は軽く、章の映像は開いたときに読む
const Start = lazy(() => import('./start/Start.tsx'));
const Buckling = lazy(() => import('./more/Buckling.tsx'));
const App = lazy(() => import('./App.tsx'));

export default function Root() {
  const r = parseRoute(useHash());
  const key = r.page === 'start' ? `start${r.scene}` : r.page;
  useEffect(() => {
    window.scrollTo(0, 0); // 値を返さない(新しいブラウザでは Promise が返り、後始末の関数と取り違えられる)
  }, [key]);
  return (
    <Suspense fallback={<p className="p-6 text-[15px] text-ink-dim">読み込み中…</p>}>
      {r.page === 'top' ? <Top /> : r.page === 'start' ? <Start scene={r.scene} /> : r.page === 'more' ? <Buckling fig={r.fig} /> : <App route={r} />}
    </Suspense>
  );
}
