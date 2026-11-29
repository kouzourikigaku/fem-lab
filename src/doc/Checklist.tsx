/**
 * 補足「点検表」: 解析を頼むとき・受け取るときに確かめる項目。
 * (チェックを付けて残す・印刷の形にするのは、後の段階で)
 */
const GROUPS: { name: string; ch: number[]; items: string[] }[] = [
  {
    name: '発注と計画',
    ch: [13, 15],
    items: [
      '解析の目的、要求性能、確かめる限界状態(使用性・安全性)が決まっている',
      '採用する基準、照査の方法、合否の決め方を、解析の前に合意している',
      '起こりうる壊れ方を並べ、モデルで再現できない壊れ方をどう照査するか決めている',
      '解析の手法・精度・確かめ方を選んだ理由がある',
      '受け取るもの(入力・根拠・ログ・結果・再現の手順)と、第三者の確かめ・再利用の条件を仕様に書いている',
    ],
  },
  {
    name: 'モデル化と入力',
    ch: [3, 4, 5, 6, 7, 12],
    items: [
      '2D か 3D か、対称で切るか、要素の種類に根拠がある',
      '切り出しの範囲と人工の境界の影響を、変えて確かめている',
      '支え・接合・接触・剛域・ばねが、実物を表している',
      '荷重の位置・向き・組合せ・かける順に、抜けや重なりがない',
      '材料の値・材料の決まり(構成則)・硬さ・強さに根拠がある',
      '安全係数をどこで掛けたか、二重・掛け忘れがない',
      '既にある劣化・初めの応力・初期不整・残留応力・施工の段階を入れている(要るとき)',
      '単位・座標・質量の分布・単位奥行きが正しい',
      '要素の大きさと形、要素の数値の癖を確かめている',
    ],
  },
  {
    name: '解析の実行',
    ch: [7, 8, 9, 10, 11],
    items: [
      '要る非線形(材料・形・接触)を入れている',
      '荷重の刻み・時間の刻み・制御の方法が合っている',
      '収束の許容値・残り・繰り返しの履歴・終わった理由を確かめている',
      'ソフトの版・初期設定・安定化の影響を記録している',
      '揺れの解析: 入力の位置・波の定義(E・2E・E+F)・境界・向き・波の数・減衰の根拠',
    ],
  },
  {
    name: '検証・結果・照査',
    ch: [6, 14, 15],
    items: [
      '力とモーメントが釣り合っている(入れた荷重のとおりに解けている)',
      '変形・壊れ方・揺れ方が、物理としておかしくない',
      '手計算・理論解・実験・実測・これまでの知見と比べている',
      '照査に使う値で細かさを確かめ、特異点・軟化に対応している',
      '大事な値の感度で、結論が揺れないことを確かめている',
      '出力の座標・符号・単位と、照査する量・限界の値の対応が合っている',
      '強さや係数の設定で、壊れ方が入れ替わらないか確かめている',
      '入力・ログ・結果・根拠が、再現できる形で出ている',
      '不確かさ・使える範囲・追加で検討することが書かれている',
    ],
  },
];

export function ChecklistChapter({ onStage }: { onStage: (n: number, part?: number) => void }) {
  return (
    <div className="mt-4 space-y-3">
      <p className="text-sm leading-relaxed">
        解析を頼む前の計画から、受け取った結果の確かめまで、この表で確かめます。当てはまらない項目は、その理由を記録します。最後に「妥当と判断 / 条件付きで採用 / 追加の検討・再解析」のどれかを決めます。四角は印刷して書き込む欄です(画面では押せません)。
      </p>
      {GROUPS.map((g) => (
        <section key={g.name} className="rounded-2xl border border-studio-600 bg-studio-900 p-4">
          <h3 className="text-base font-bold">{g.name}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-ink-dim">関係する章:</span>
            {g.ch.map((n) => (
              <button key={n} onClick={() => onStage(n)} className="rounded-md border border-comp/50 bg-white px-2 py-0.5 font-bold text-comp">
                ▶ {n}章
              </button>
            ))}
          </div>
          <ul className="mt-2 space-y-1.5 text-sm leading-snug">
            {g.items.map((it) => (
              <li key={it} className="flex gap-2">
                <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded border border-studio-600" aria-hidden />
                {it}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <button onClick={() => onStage(15)} className="rounded-lg border border-comp bg-studio-900 px-3 py-2 text-sm font-bold text-comp">
        ▶ 15章で見る: 検証・妥当性確認と品質管理
      </button>
    </div>
  );
}
