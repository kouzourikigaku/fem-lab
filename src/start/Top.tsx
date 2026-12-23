import { Suspense, lazy, useEffect, useState } from 'react';
import { go } from '../route.ts';
import { START } from './scenes.ts';
import { loadSaved } from './saved.ts';

const Hero = lazy(() => import('./Hero.tsx'));

/** トップ: このサイトで何ができるようになるかと、3つの入口 */
export default function Top() {
  const [saved] = useState(loadSaved);
  useEffect(() => {
    document.title = 'FEMラボ — 解析の結果の、どこを疑うかが分かる';
  }, []);
  const n = saved.done.length;
  const all = n >= START.length;
  const mid = n > 0 && !all;
  const next = START.findIndex((_, i) => !saved.done.includes(i + 1)) + 1;
  return (
    <div className="mx-auto max-w-6xl px-4 pb-6 sm:px-6">
      <header className="flex h-14 items-center">
        <p className="text-[19px] font-bold tracking-wide">FEMラボ</p>
      </header>
      <section className="grid items-center gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="lg:order-1">
          <h1 className="text-[26px] font-bold leading-[1.4] sm:text-[36px]">
            {['解析の結果を', '渡されたとき、', 'どこを疑うかが', '分かる。'].map((s) => (
              <span key={s} className="inline-block">{s}</span>
            ))}
          </h1>
          <p className="mt-3 text-[16px] leading-relaxed text-ink-dim sm:text-[17px]">
            構造の FEM 解析を頼む人・受け取る人のための教材です。ソフトの操作は扱いません。1本の桁を自分の手で動かして、答えがどんな仮定で変わるかをつかみます。
          </p>
        </div>
        <div className="relative h-[210px] overflow-hidden rounded-2xl border border-studio-600 sm:h-[268px] lg:order-2">
          <Suspense fallback={null}>
            <Hero />
          </Suspense>
        </div>
      </section>

      <section className="mt-6 grid gap-3 lg:grid-cols-[1.5fr_1fr_1fr]" aria-label="入口">
        <article className="flex flex-col rounded-2xl border-2 border-comp bg-white p-5">
          <h2 className="text-[24px] font-bold text-comp">はじめて</h2>
          <p className="mt-1 text-[16px] leading-relaxed">1本の桁を、8つの場面で順に動かします。FEM が何を計算し、答えが何で変わるかを、通しでつかみます。目安は 10〜15 分です。</p>
          <ol className="mt-3 grid gap-x-4 gap-y-0.5 text-[14px] sm:grid-cols-2">
            {START.map((s, i) => (
              <li key={s.head}>
                <button onClick={() => go(`start-${i + 1}`)} className="flex min-h-8 w-full items-baseline gap-2 text-left hover:text-comp">
                  <span className={`num w-4 shrink-0 text-right font-bold ${saved.done.includes(i + 1) ? 'text-comp' : 'text-ink-dim'}`}>{saved.done.includes(i + 1) ? '✓' : i + 1}</span>
                  <span>{s.head}</span>
                </button>
              </li>
            ))}
          </ol>
          <div className="mt-auto flex flex-wrap gap-2 pt-4">
            <button onClick={() => go(`start-${mid ? next : 1}`)} className="h-13 min-h-[52px] flex-1 rounded-xl bg-comp px-6 text-[17px] font-bold text-white">
              {mid ? `場面 ${next} から続ける ▶` : all ? 'もう一度はじめから ▶' : 'はじめる ▶'}
            </button>
          </div>
        </article>
        <article className="flex flex-col rounded-2xl border border-studio-600 bg-white p-5">
          <h2 className="text-[20px] font-bold">くわしく</h2>
          <p className="mt-1 text-[15px] leading-relaxed">座屈・メッシュ・揺れなど、18 の問いから、気になったものを引く所です。順に読む必要はありません。</p>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-dim">1つの問いに、答えと動く図、報告書で見る所を付けています。</p>
          <div className="mt-auto space-y-2 pt-4">
            <button onClick={() => go('more')} className="min-h-[48px] w-full rounded-xl bg-comp px-4 text-[16px] font-bold text-white">問いから選ぶ</button>
            <button onClick={() => go('ch-1-1')} className="min-h-[48px] w-full rounded-xl border border-comp px-4 text-[16px] font-bold text-comp">前の形の映像(0〜15章)</button>
          </div>
        </article>
        <article className="flex flex-col rounded-2xl border border-studio-600 bg-white p-5">
          <h2 className="text-[20px] font-bold">実践</h2>
          <p className="mt-1 text-[15px] leading-relaxed">架空の解析の報告書を読み、採用するか、やり直しを頼むかを決めます。</p>
          <p className="mt-2 text-[14px] leading-relaxed text-ink-dim">先に「はじめて」を通すと、読む所が分かります。</p>
          <div className="mt-auto pt-4">
            <button onClick={() => go('ch-16-1')} className="min-h-[48px] w-full rounded-xl border border-comp px-4 text-[16px] font-bold text-comp">報告書を読む</button>
          </div>
        </article>
      </section>
    </div>
  );
}
