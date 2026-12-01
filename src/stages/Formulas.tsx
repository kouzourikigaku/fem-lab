import { useState } from 'react';
import Derive from '../doc/Derive.tsx';
import Mech from '../doc/Mech.tsx';
import { MapChapter, QAChapter, ReadChapter, SymChapter } from '../doc/Chapters.tsx';
import { ChecklistChapter } from '../doc/Checklist.tsx';
import { LearnChapter } from '../doc/Learn.tsx';
import { CaseChapter } from '../doc/CaseReport.tsx';

/** 章。中身は src/doc/(Derive・Mech・Chapters) */
const TABS: { name: string; sub: string; plan: string }[] = [
  { name: '知識体系の地図', sub: '6分野・15章と、解析の名前の読み方', plan: '' },
  { name: '通しの事例', sub: '架空の報告書をレビュー(16章)', plan: '' },
  { name: '仕組みをくわしく', sub: '映像の続き', plan: '' },
  { name: '式の導出', sub: 'K u = F から', plan: 'K u = F の組み立て、荷重を刻む収束計算、K_G と固有値座屈、K − ω²M、運動方程式。' },
  { name: '報告書の読み方', sub: 'チェック表と協議の論点', plan: '6項目のチェック表に、支え方・メッシュ・結果の読み方・足し合わせの可否・検証の欄。課題 → 手法の対応。' },
  { name: '質問と回答', sub: 'Q&A', plan: 'FEM のミーゼス応力と座屈の許容値を比べてよいか、固有値座屈の倍率の意味、弾塑性解析で座屈は分かるか、など。' },
  { name: '点検表', sub: '解析のレビュー用', plan: '解析を頼むとき・受け取るときに確かめる項目を、計画/モデル化と入力/実行/検証・結果・照査の4つに分けて並べます。チェックを付けて端末に残し、印刷して使えるようにします。各項目から関係する章へ飛べます。' },
  { name: '学び方', sub: '段階と考える順番', plan: '学ぶ5つの段階と時間配分の目安、解析を頼む・確かめる側として考える8つの問い(目的 → 起こりうる壊れ方 → 再現できるモデルか → 条件 → 数値計算 → 実現象と合うか → 安全の評価 → 判断)と、それぞれに当たる章を並べます。' },
  { name: '記号', sub: '一覧', plan: '記号の一覧(同じ文字を別の意味で使わない)。' },
];

export default function Formulas({ initial, onStage }: { onStage: (n: number, part?: number) => void; initial?: string }) {
  const [tab, setTab] = useState(TABS.some((t) => t.name === initial) ? initial! : TABS[0].name);
  const go = (t: string) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };
  const idx = TABS.findIndex((t) => t.name === tab);
  const cur = TABS[idx];
  return (
    <div className="mx-auto mt-1 max-w-4xl">
      <div className="sticky top-0 z-20 -mx-3 border-b border-studio-600 bg-studio-950/95 px-3 py-2 backdrop-blur">
        <div className="flex gap-1.5 overflow-x-auto">
          {TABS.map((t, i) => (
            <button
              key={t.name}
              onClick={() => go(t.name)}
              aria-current={tab === t.name ? 'page' : undefined}
              className={`shrink-0 rounded-xl border px-3 py-1.5 text-left ${tab === t.name ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-studio-900 text-ink'}`}
            >
              <span className="block text-[14px] font-bold leading-tight">
                <span className="num mr-1 text-[11px] opacity-70">{i + 1}</span>
                {t.name}
              </span>
              <span className="block text-[10px] leading-tight opacity-75">{t.sub}</span>
            </button>
          ))}
        </div>
      </div>

      {tab === '式の導出' ? (
        <Derive onStage={onStage} />
      ) : tab === '仕組みをくわしく' ? (
        <Mech onStage={onStage} />
      ) : tab === '通しの事例' ? (
        <CaseChapter onStage={onStage} />
      ) : tab === '知識体系の地図' ? (
        <MapChapter onStage={onStage} />
      ) : tab === '報告書の読み方' ? (
        <ReadChapter onStage={onStage} />
      ) : tab === '質問と回答' ? (
        <QAChapter onStage={onStage} />
      ) : tab === '点検表' ? (
        <ChecklistChapter onStage={onStage} />
      ) : tab === '学び方' ? (
        <LearnChapter onStage={onStage} />
      ) : tab === '記号' ? (
        <SymChapter />
      ) : (
      <section className="mt-4 rounded-2xl border border-studio-600 bg-studio-900 p-5">
        <p className="text-xs font-bold text-ink-dim">準備中</p>
        <h2 className="mt-1 text-xl font-bold">{cur.name}</h2>
        <p className="mt-3 text-sm leading-relaxed">{cur.plan}</p>
      </section>
      )}

      <div className="mt-10 flex items-center justify-between gap-2 border-t border-studio-600 pt-4">
        {idx > 0 ? (
          <button onClick={() => go(TABS[idx - 1].name)} className="rounded-xl border border-studio-600 bg-studio-900 px-4 py-3 text-left text-sm">
            <span className="block text-xs text-ink-dim">◀ 前のタブ</span>
            <span className="font-bold">{TABS[idx - 1].name}</span>
          </button>
        ) : (
          <span />
        )}
        {idx < TABS.length - 1 && (
          <button onClick={() => go(TABS[idx + 1].name)} className="rounded-xl bg-comp px-4 py-3 text-right text-sm text-white">
            <span className="block text-xs opacity-80">次のタブ ▶</span>
            <span className="font-bold">{TABS[idx + 1].name}</span>
          </button>
        )}
      </div>
    </div>
  );
}
