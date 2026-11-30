import { useEffect, useState } from 'react';
import { loadChecks, saveChecks, VERDICTS, type Checks } from '../checklist.ts';

/**
 * 補足「点検表」: 解析を頼むとき・受け取るときに確かめる項目。
 * チェックと結論・メモはこの端末に残す(checklist.ts)。印刷すると、この表だけが紙に出る(index.css の [data-print])。
 */
/** ch: 章の番号、または [章, 最初に開く場面] */
type Item = { id: string; text: string; ch: (number | [number, number])[] };
const chNo = (c: number | [number, number]) => (Array.isArray(c) ? c[0] : c);
const GROUPS: { name: string; items: Item[] }[] = [
  {
    name: '発注と計画',
    items: [
      { id: 'p1', text: '解析の目的、要求性能、確かめる限界状態(使用性・安全性)が決まっている', ch: [13] },
      { id: 'p2', text: '採用する基準、照査の方法、合否の決め方を、解析の前に合意している', ch: [13, 15] },
      { id: 'p3', text: '起こりうる壊れ方を並べ、モデルで再現できない壊れ方をどう照査するか決めている', ch: [13] },
      { id: 'p4', text: '解析の手法・精度・確かめ方を選んだ理由がある', ch: [15] },
      { id: 'p5', text: '受け取るもの(入力・根拠・ログ・結果・再現の手順)と、第三者の確かめ・再利用の条件を仕様に書いている', ch: [15] },
    ],
  },
  {
    name: 'モデル化と入力',
    items: [
      { id: 'm1', text: '2D か 3D か、対称で切るか、要素の種類に根拠がある', ch: [3, [4, 6]] },
      { id: 'm2', text: '切り出しの範囲と人工の境界の影響を、変えて確かめている', ch: [4] },
      { id: 'm3', text: '支え・接合・接触・剛域・ばねが、実物を表している', ch: [4, 9] },
      { id: 'm4', text: '荷重の位置・向き・組合せ・かける順に、抜けや重なりがない', ch: [5] },
      { id: 'm5', text: '材料の値・材料の決まり(構成則)・硬さ・強さに根拠がある', ch: [7] },
      { id: 'm6', text: '安全係数をどこで掛けたか、二重・掛け忘れがない', ch: [13] },
      { id: 'm7', text: '既にある劣化・初めの応力・初期不整・残留応力・施工の段階を入れている(要るとき)', ch: [12, [5, 3], 8] },
      { id: 'm8', text: '単位・座標・質量の分布・単位奥行きが正しい', ch: [[3, 1], 5, 14] },
      { id: 'm9', text: '要素の大きさと形、要素の数値の癖(要素の定式化・積分の方法)を確かめている', ch: [6] },
    ],
  },
  {
    name: '解析の実行',
    items: [
      { id: 'r1', text: '要る非線形(材料・形・接触)を入れている', ch: [7, 8, 9] },
      { id: 'r2', text: '荷重の刻み・時間の刻み・制御の方法が合っている', ch: [10, 11] },
      { id: 'r3', text: '収束の許容値・残り・繰り返しの履歴・終わった理由を確かめている', ch: [10] },
      { id: 'r4', text: 'ソフトの版・初期設定・安定化の影響を記録している', ch: [15] },
      { id: 'r5', text: '揺れの解析: 入力の位置・波の定義(E・2E・E+F)・境界・向き・波の数・減衰の根拠(降伏で吸う分と二重に数えていないか)', ch: [11] },
    ],
  },
  {
    name: '検証・結果・照査',
    items: [
      { id: 'v1', text: '力とモーメントが釣り合っている(入れた荷重のとおりに解けている。揺れの解析では慣性力・減衰の力も含めて)', ch: [[5, 4], 14] },
      { id: 'v2', text: '変形・壊れ方・揺れ方が、物理としておかしくない', ch: [14] },
      { id: 'v3', text: '手計算・理論解・実験・実測・これまでの知見と比べている', ch: [15] },
      { id: 'v4', text: '照査に使う値で細かさを確かめ、特異点・軟化に対応している', ch: [6] },
      { id: 'v5', text: '大事な値の感度で、結論が揺れないことを確かめている', ch: [15] },
      { id: 'v6', text: '出力の座標・符号・単位と、照査する量・限界の値の対応が合っている', ch: [14] },
      { id: 'v7', text: '強さや係数の設定で、壊れ方が入れ替わらないか確かめている', ch: [13] },
      { id: 'v8', text: '入力・ログ・結果・根拠が、再現できる形で出ている', ch: [15] },
      { id: 'v9', text: '不確かさ・使える範囲・追加で検討することが書かれている', ch: [15] },
    ],
  },
];
const ALL = GROUPS.flatMap((g) => g.items);

export function ChecklistChapter({ onStage }: { onStage: (n: number, part?: number) => void }) {
  const [s, setS] = useState<Checks>(() => loadChecks());
  const [saved, setSaved] = useState(true);
  useEffect(() => setSaved(saveChecks(s)), [s]);
  const toggle = (id: string) =>
    setS((p) => {
      const checked = { ...p.checked };
      if (checked[id]) delete checked[id];
      else checked[id] = true;
      return { ...p, checked };
    });
  const done = ALL.filter((it) => s.checked[it.id]).length;
  const clear = () => {
    if (window.confirm('チェック・結論・メモをすべて消します。よろしいですか?')) setS({ checked: {}, verdict: '', memo: '' });
  };
  return (
    <div className="mt-4 space-y-3" data-print>
      <h2 className="hidden text-lg font-bold print:block">解析の点検表</h2>
      <p className="text-sm leading-relaxed">
        解析を頼む前の計画から、受け取った結果の確かめまで、この表で確かめます。当てはまらない項目は、その理由をメモに残します。最後に結論を1つ選びます。
        <span className="print:hidden">チェックと結論・メモはこの端末だけに残ります(送られません)。</span>
      </p>
      {!saved && (
        <p className="rounded-lg border border-yield bg-yield/5 px-3 py-1.5 text-sm font-bold text-yield print:hidden">この端末では保存できません。画面を閉じる前に印刷してください。</p>
      )}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <span className="num text-sm font-bold">
          {done} / {ALL.length} 項目
        </span>
        <button onClick={() => window.print()} className="rounded-lg border border-comp bg-comp px-3 py-1.5 text-sm font-bold text-white">
          印刷する
        </button>
        <button onClick={clear} className="rounded-lg border border-studio-600 bg-white px-3 py-1.5 text-sm text-ink-dim">
          チェックを消す
        </button>
      </div>
      {GROUPS.map((g) => (
        <section key={g.name} className="rounded-2xl border border-studio-600 bg-studio-900 p-4 print:break-inside-avoid print:rounded-none print:border-0 print:border-t print:p-0 print:pt-1.5">
          <h3 className="flex items-baseline justify-between text-base font-bold">
            {g.name}
            <span className="num text-xs font-normal text-ink-dim">
              {g.items.filter((it) => s.checked[it.id]).length} / {g.items.length}
            </span>
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm leading-snug print:mt-1 print:space-y-0.5 print:text-[11px]">
            {g.items.map((it) => (
              <li key={it.id} className="flex items-start gap-2">
                <input id={`ck-${it.id}`} type="checkbox" checked={!!s.checked[it.id]} onChange={() => toggle(it.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-comp print:h-3 print:w-3" />
                <label htmlFor={`ck-${it.id}`} className="flex-1 cursor-pointer">
                  {it.text}
                </label>
                <span className="flex shrink-0 gap-1 print:hidden">
                  {it.ch.map((c) => (
                    <button key={chNo(c)} onClick={() => (Array.isArray(c) ? onStage(c[0], c[1]) : onStage(c))} className="rounded-md border border-comp/50 bg-white px-1.5 py-0.5 text-[11px] font-bold text-comp" aria-label={`${chNo(c)}章へ`}>
                      ▶{chNo(c)}章
                    </button>
                  ))}
                </span>
                <span className="hidden shrink-0 text-[10px] text-ink-dim print:inline">{it.ch.map((c) => `${chNo(c)}章`).join('・')}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="rounded-2xl border border-studio-600 bg-studio-900 p-4 print:break-inside-avoid print:rounded-none print:border-0 print:border-t print:p-0 print:pt-1.5">
        <h3 className="text-base font-bold">結論</h3>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm print:text-[11px]">
          {VERDICTS.map((v) => (
            <label key={v} className="flex cursor-pointer items-center gap-1.5">
              <input type="radio" name="verdict" checked={s.verdict === v} onChange={() => setS((p) => ({ ...p, verdict: v }))} className="h-4 w-4 accent-comp print:h-3 print:w-3" />
              {v}
            </label>
          ))}
        </div>
        <label className="mt-2 block text-xs text-ink-dim" htmlFor="ck-memo">
          メモ(当てはまらない項目の理由、追加で確かめること)
        </label>
        <textarea
          id="ck-memo"
          value={s.memo}
          onChange={(e) => setS((p) => ({ ...p, memo: e.target.value }))}
          rows={3}
          className="mt-1 w-full rounded-lg border border-studio-600 bg-white p-2 text-sm print:hidden"
        />
        <div className="hidden min-h-[4rem] whitespace-pre-wrap rounded border border-studio-600 p-1.5 text-[11px] print:block">{s.memo}</div>
      </section>
      <button onClick={() => onStage(15)} className="rounded-lg border border-comp bg-studio-900 px-3 py-2 text-sm font-bold text-comp print:hidden">
        ▶ 15章で見る: 検証・妥当性確認と品質管理
      </button>
    </div>
  );
}
