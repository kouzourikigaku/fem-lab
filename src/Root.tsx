import { Suspense, lazy, useEffect } from 'react';
import { parseRoute, useHash } from './route.ts';
import Top from './start/Top.tsx';

// 入口は軽く、章の映像は開いたときに読む
const Start = lazy(() => import('./start/Start.tsx'));
const More = lazy(() => import('./more/More.tsx'));
const Pick = lazy(() => import('./more/Pick.tsx'));
const MeshPick = lazy(() => import('./more/MeshPick.tsx'));
const App = lazy(() => import('./App.tsx'));

export default function Root() {
  const r = parseRoute(useHash());
  const key = r.page === 'start' ? `start${r.scene}` : r.page === 'more' ? `more${r.topic ?? ''}` : r.page === 'pick' ? `pick${r.id}${r.step}` : r.page;
  useEffect(() => {
    window.scrollTo(0, 0); // 値を返さない(新しいブラウザでは Promise が返り、後始末の関数と取り違えられる)
  }, [key]);
  return (
    <Suspense fallback={<p className="p-6 text-[15px] text-ink-dim">読み込み中…</p>}>
      {r.page === 'top' ? <Top /> : r.page === 'start' ? <Start scene={r.scene} /> : r.page === 'more' ? <More topic={r.topic} fig={r.fig} /> : r.page === 'pick' ? r.id === 'mesh' ? <MeshPick step={r.step} /> : <Pick step={r.step} /> : <App route={r} />}
    </Suspense>
  );
}
