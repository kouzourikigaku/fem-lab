/**
 * 要点コース: S の章の要の場面だけを、解析1本の流れの順に1本につないだ道(約 50 分)。
 * ch は章(0〜16)、at はその章の場面(0 から)、take は「この場面で押さえること」。
 */

export interface CourseStep {
  ch: number;
  at: number;
  title: string;
  take: string;
}
export interface CoursePart {
  name: string;
  steps: CourseStep[];
}

export const COURSE: CoursePart[] = [
  {
    name: '全体像',
    steps: [
      { ch: 0, at: 0, title: 'FEM で分かること', take: 'FEM は「どこが・どれだけ」を出す道具。判断するのは人' },
      { ch: 0, at: 1, title: '答えは模型の答え', take: '支えの仮定だけで、たわみが 4 倍変わる' },
      { ch: 0, at: 2, title: 'どこまで現実を入れるか', take: '入れなかった現象は、答えに出てこない' },
      { ch: 0, at: 3, title: '解析1本の流れ', take: '仕組み → 模型 → 現実 → 解く → 読む → 確かめる' },
    ],
  },
  {
    name: '① 仕組み',
    steps: [
      { ch: 1, at: 0, title: '力の流れ', take: '解析の前に、荷重の道と壊れそうな所を予想する' },
      { ch: 1, at: 2, title: '剛性と耐力', take: '硬いことと、強いことは別' },
      { ch: 2, at: 0, title: 'なぜ FEM か', take: '手計算の平均では、穴の縁の集中が見えない' },
      { ch: 2, at: 4, title: '④ 解く', take: '未知数は節点の変位。全部の節点の釣り合いをまとめて解く' },
      { ch: 2, at: 5, title: '答えへ', take: '変位 → ひずみ → 応力 → 限界と比べる' },
      { ch: 2, at: 8, title: '積分点と平均', take: '要素の中でも値は違う。節点の値は平均したもの' },
    ],
  },
  {
    name: '② 模型',
    steps: [
      { ch: 3, at: 0, title: '2D か 3D か', take: '3つ目の向きで変わらないなら、断面だけで解ける' },
      { ch: 3, at: 7, title: '要素の比べ', take: '要素ごとに、見えるもの・見えないものが違う' },
      { ch: 4, at: 1, title: '止め方の過不足', take: '止め足りないと解けず、止めすぎると力がこもる' },
      { ch: 4, at: 2, title: '接合の回転', take: 'ピンか固定かで、答えがどちら側にも外れる' },
      { ch: 5, at: 0, title: '荷重のかけ方', take: '1点の荷重は特異。実物の範囲に分けてかける' },
      { ch: 5, at: 4, title: '釣り合いの確かめ', take: '反力は、入れた荷重とだけ釣り合う。入れ忘れは荷重の一覧と照らす' },
      { ch: 6, at: 0, title: 'メッシュ', take: '照査に使う値で、細かさを変えて落ち着くかを見る' },
      { ch: 6, at: 1, title: '特異点', take: '増え続ける所は、無視も平均もせず、照査を決め直す' },
    ],
  },
  {
    name: '③ 現実',
    steps: [
      { ch: 7, at: 0, title: '線形の限界', take: '線形は降伏を知らない。超えた所は現実にない値' },
      { ch: 7, at: 3, title: '梁の降伏と耐力', take: '縁が降伏しても、耐力はまだ上' },
      { ch: 7, at: 7, title: '降伏だけでは足りない', take: '座屈は、形の非線形と初期不整がないと出てこない' },
      { ch: 10, at: 0, title: '既設の初期状態', take: '既設は、すでに力がかかった状態から始まる' },
      { ch: 10, at: 2, title: '施工の順序', take: '後から足した補強は、その後の荷重しか受けない' },
    ],
  },
  {
    name: '⑤ 読む・照らす',
    steps: [
      { ch: 13, at: 1, title: '再現できない壊れ方', take: '模型にない壊れ方は出てこない。別の照査で補う' },
      { ch: 13, at: 3, title: '安全係数の位置', take: '非線形では、掛ける場所で結論が変わることがある' },
      { ch: 14, at: 2, title: '局所の応力か、断面力か', take: '何を照査するかで、読む量と位置を決める' },
      { ch: 14, at: 4, title: '手計算', take: '桁が合うかを、梁の式などで確かめる' },
    ],
  },
  {
    name: '⑥ 確かめる',
    steps: [
      { ch: 15, at: 0, title: '検証と妥当性確認', take: '正しく解いたか と 目的に合う模型か は別の問い' },
      { ch: 15, at: 1, title: '感度', take: '仮定を振って合否が入れ替わるなら、結論は頑健でない' },
    ],
  },
  {
    name: '演習',
    steps: [
      { ch: 0, at: 4, title: '4つの問い', take: '目的・模型・確かめ・使い方で成果物を読む' },
      { ch: 16, at: 2, title: '報告書の模型を直す', take: '支えと既設の重さを直すと 85 → 185 N/mm²' },
      { ch: 16, at: 5, title: '結論が入れ替わる', take: '解き方が正しくても、仮定で結論が変わる。再解析を依頼する' },
    ],
  },
];

/** 一続きの並び(部の名前つき) */
export const COURSE_STEPS: (CourseStep & { part: string })[] = COURSE.flatMap((p) => p.steps.map((s) => ({ ...s, part: p.name })));
