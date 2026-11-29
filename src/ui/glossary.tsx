import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

/** 用語の説明。short=ひとことで、body=くわしく、ex=たとえ、sym=記号、see=関連する用語 */
interface Entry {
  title: string;
  short: string;
  body: string;
  ex?: string;
  sym?: string;
  see?: string[];
  /** 本文の中でこの用語として拾う書き方(長いものを優先して拾う) */
  match?: string[];
}

export const GLOSSARY: Record<string, Entry> = {
  fem: {
    title: '有限要素法(FEM)',
    short: '形を小さな部品に切って、全体の動きと力を計算する方法。',
    body: '複雑な形は、そのままでは手計算で解けません。小さな部品(要素)に切り、部品ごとの硬さをつなぎ合わせて、全体をまとめて解きます。',
    see: ['element', 'node', 'stiffness'],
    match: ['有限要素法', 'FEM'],
  },
  element: {
    title: '要素',
    short: '形を切り分けた、1つ1つの小さな部品。',
    body: '要素には、線・面・立体などの種類があります。どれを選ぶかで、見えるものが変わります。',
    see: ['node', 'fem'],
    match: ['要素'],
  },
  node: {
    title: '節点',
    short: '要素と要素のつなぎ目の点。',
    body: 'FEM がまず求めるのは、節点がどれだけ動いたかです。応力は、その動きから後で計算します。',
    see: ['element', 'disp'],
    match: ['節点'],
  },
  stiffness: {
    title: '剛性',
    short: '変形のしにくさ。',
    body: '同じだけ動かすのに大きな力が要るほど、硬い(剛性が高い)と言います。バネなら、1 縮めるのに要る力です。',
    sym: 'k(バネ1本)、K(全体)',
    see: ['fem', 'E'],
    match: ['剛性'],
  },
  disp: {
    title: '変位',
    short: '点がどれだけ動いたか。',
    body: 'FEM で最初に出る答えです。動きの差から伸び縮みを、そこから応力を計算します。',
    sym: 'u',
    see: ['strain', 'stress'],
    match: ['変位'],
  },
  strain: {
    title: 'ひずみ',
    short: '長さ 1 あたりの伸び縮み。',
    body: '1000 mm の棒が 1 mm 縮めば、ひずみは 0.001 です。',
    sym: 'ε(イプシロン)',
    see: ['stress', 'E'],
    match: ['ひずみ'],
  },
  kmat: {
    title: '剛性マトリクス(全体の剛性 K)',
    short: 'どの節点を動かすと、どこにどれだけ力が要るかの表。',
    body: '要素ごとの硬さの表を、全部足し合わせて作ります。FEM の計算は、この表を使って解くことです。',
    sym: 'K',
    see: ['stiffness', 'node', 'bc'],
    match: ['全体の剛性', '剛性マトリクス'],
  },
  bc: {
    title: '支え(境界条件)',
    short: 'どこを止め、どこにどんな力をかけるか、の約束。',
    body: '支え方と荷重のかけ方で、答えは何倍も変わります。報告書でまず確かめる所です。',
    see: ['kmat', 'reaction'],
    match: ['境界条件'],
  },
  reaction: {
    title: '反力',
    short: '支えが押し返す力。',
    body: '反力の合計は、荷重の合計と同じになるはずです。モデルの確かめに使えます。',
    see: ['bc'],
    match: ['反力'],
  },
  dof: {
    title: '未知数(自由度)',
    short: 'FEM が求める、節点の動きの数。',
    body: '平面の板なら節点1つに横と縦の2つ、立体なら3つ。はりやシェルでは回転も加わります。多いほど計算は重くなります。',
    see: ['node', 'disp'],
    match: ['未知数', '自由度'],
  },
  linear: {
    title: '線形静的解析',
    short: '荷重と答えが比例する、いちばん基本の解析。',
    body: '材料は降伏せず、動きは小さく、荷重はゆっくり、と考えて解きます。荷重が2倍なら答えも2倍。降伏や座屈は出てきません。',
    see: ['superpose', 'kmat'],
    match: ['線形静的解析', '線形静的'],
  },
  superpose: {
    title: '足し合わせ(重ね合わせ)',
    short: '別々に解いた答えを、足して組み合わせること。',
    body: '線形の解析ならできます。ただしミーゼス応力どうしは足せません。応力の成分を足してから計算します。',
    see: ['linear', 'mises'],
    match: ['足し合わせ', '重ね合わせ'],
  },
  mises: {
    title: 'ミーゼス応力',
    short: '降伏しやすさを1つの値にまとめた応力。',
    body: '向きの違う応力をまとめて、降伏の応力と比べられるようにした値です。引張か圧縮かは分かりません。',
    see: ['stress', 'yield'],
    match: ['ミーゼス応力'],
  },
  beamEl: {
    title: 'ビーム要素',
    short: '部材を1本の線で表す要素。断面は数字で持つ。',
    body: '軽くて、骨組み全体を見るのに向きます。断面を弾性の数字で持つビームでは、縁が降伏に届く所まで分かり、断面の中の降伏の広がりは見えません(断面をファイバーにしたり塑性ヒンジを入れたりすれば降伏も扱える)。板の波打ちはどれでも見えません。',
    see: ['fiberEl', 'shellEl', 'planeSec'],
    match: ['ビーム要素'],
  },
  fiberEl: {
    title: 'ファイバー要素',
    short: '線のまま、断面だけを細かい区画に分けたビーム。',
    body: '区画ごとに降伏を判定するので、外側から降伏が広がる様子が見えます。区画は貼り合わせた1本の一部で、束ねたものではありません。板の波打ちは見えません。',
    see: ['beamEl', 'yield', 'planeSec'],
    match: ['ファイバー要素'],
  },
  shellEl: {
    title: 'シェル要素',
    short: '板を厚みのない面で表す要素。',
    body: '板の応力や、板が波打つ局部座屈を表せます。水槽の壁や鋼の箱桁のような、薄い板の構造の基本です。',
    see: ['solidEl', 'localBuck'],
    match: ['シェル要素'],
  },
  solidEl: {
    title: 'ソリッド要素',
    short: '立体のまま、小さな箱に切る要素。',
    body: 'ピンや孔のまわりなど、立体的な所に向きます。そのかわり計算は重く、薄い板に使うと硬すぎる答えになることがあります。',
    see: ['shellEl', 'locking'],
    match: ['ソリッド要素'],
  },
  planeSec: {
    title: '平面保持',
    short: '曲がっても、断面は平らなまま、という約束。',
    body: 'ビームとファイバーの前提です。板の波打ちや断面のゆがみは表せません。',
    see: ['beamEl', 'fiberEl'],
    match: ['平面保持'],
  },
  localBuck: {
    title: '局部座屈',
    short: '部材の中の板が、波打つように座屈すること。',
    body: '薄い板ほど起きやすく、表すにはシェルかソリッドが要ります。',
    see: ['shellEl'],
    match: ['局部座屈'],
  },
  submodel: {
    title: 'サブモデル',
    short: '全体の答えを、細かい部分のモデルに渡して解く方法。',
    body: '全体は軽い要素で解き、気になる所だけ細かく解き直します。切り口は、応力が集まる所から離します。',
    see: ['bc'],
    match: ['サブモデル'],
  },
  locking: {
    title: 'ロッキング',
    short: '要素が実際より硬くふるまう現象。',
    body: '変形や応力を小さく見積もってしまいます。薄い板をソリッドで、少ない層で切ったときなどに起きます。',
    see: ['solidEl'],
    match: ['ロッキング'],
  },
  myield: {
    title: '降伏モーメント',
    short: '断面のいちばん外が、ちょうど降伏する曲げ。',
    body: 'さらに曲げると降伏が内側へ広がり、全部が降伏すると頭打ちです。H形鋼では、その頭打ちは約 1.1 倍です。',
    sym: 'My',
    see: ['yield', 'fiberEl'],
    match: ['降伏モーメント'],
  },
  elastoplastic: {
    title: '弾塑性解析(材料の非線形)',
    short: '鋼が降伏した後まで追う解析。',
    body: '降伏した所は力が増えず、増えた荷重はまわりへ回ります。どこまで持つか(耐力)が分かります。座屈を見るには、形の非線形も要ります。',
    see: ['yield', 'redistrib', 'capacity'],
    match: ['弾塑性解析', '弾塑性', '材料の非線形'],
  },
  redistrib: {
    title: '応力の再配分',
    short: '1か所が降伏しても、まわりが受け持つこと。',
    body: 'だから「どこかが降伏した = 壊れる」ではありません。',
    see: ['elastoplastic', 'capacity'],
    match: ['応力の再配分', '再配分'],
  },
  capacity: {
    title: '耐力',
    short: 'これ以上の荷重を受けられない限界。',
    body: '降伏が広がって頭打ちになる所、または座屈する所で決まります。',
    see: ['elastoplastic', 'myield'],
    match: ['耐力'],
  },
  newton: {
    title: 'ニュートン法(収束計算)',
    short: '「解く → 直す」を、釣り合うまで繰り返す解き方。',
    body: '降伏すると硬さが変わるので、一度では解けません。荷重を少しずつ増やし、そのたびに繰り返します。',
    see: ['elastoplastic'],
    match: ['ニュートン法'],
  },
  stress: {
    title: '応力',
    short: '物の中で踏ん張っている力(面積あたり)。',
    body: '押されたり引かれたりすると、物の中に逆らう力が生まれます。それを面積あたりで表したものです。',
    ex: '満員電車で押されたとき、体が押し返している力のようなもの。',
    sym: 'σ(シグマ)',
    see: ['comp', 'tens', 'yield'],
    match: ['応力'],
  },
  comp: {
    title: '圧縮',
    short: '押し縮められて、押し返している状態。',
    body: '縮んだバネが押し返すのと同じです。図では青。',
    see: ['tens', 'stress'],
    match: ['圧縮'],
  },
  tens: {
    title: '引張(ひっぱり)',
    short: '引き伸ばされて、引き戻そうとしている状態。',
    body: '伸びたバネが縮もうとするのと同じです。図ではオレンジ。',
    see: ['comp', 'stress'],
    match: ['引張'],
  },
  yield: {
    title: '降伏(こうふく)',
    short: '材料が、力を抜いても戻らない伸び(塑性)を始めること。',
    body: '鋼はある所までは、力を抜けば戻るバネのようにふるまいます。それを超えると、戻らない伸びが残り始めます。この映像では、降伏した後は力が増えない「完全弾塑性」で表します(実際の鋼は、伸びが進むと少し力が増える(硬化))。図では赤。',
    ex: '針金を強く曲げると、手を離しても元に戻らなくなる状態。',
    sym: '降伏するときの応力 σy',
    see: ['stress'],
    match: ['降伏'],
  },
  I: {
    title: '断面二次モーメント',
    short: '断面の形で決まる、曲げにくさ。',
    body: '中心から遠くに材料があるほど、大きくなります。H形鋼が曲げに強いのはこのためです。',
    sym: 'I',
    see: ['E'],
    match: ['断面二次モーメント', '断面2次モーメント'],
  },
  Zsec: {
    title: '断面係数',
    short: '曲げを、縁の応力に直す数。',
    body: '縁の応力 = 曲げ ÷ 断面係数。大きいほど、同じ曲げでも縁の応力は小さくなります。',
    sym: 'Z(塑性断面係数は Zp)',
    see: ['I', 'myield'],
    match: ['断面係数'],
  },
  E: {
    title: 'ヤング係数',
    short: '材料そのものの硬さ。',
    body: '鋼は約 200,000 N/mm² で、アルミの約3倍です。鋼の強さの種類を変えても、ほとんど変わりません。',
    sym: 'E',
    see: ['stiffness', 'strain'],
    match: ['ヤング係数'],
  },
  amp: {
    title: '誇張について',
    short: '変形は小さすぎるので、拡大して描いています。',
    body: '鋼の構造物の変形は長さの数百分の1ほどで、そのままでは見えません。倍率は各映像の注記を見てください。',
    match: ['誇張'],
  },
  model: {
    title: '模式図',
    short: 'しくみを伝えるための、単純化した絵。',
    body: '計算結果そのものではありません。見やすいように描いています。',
    match: ['模式図'],
  },
};

const Ctx = createContext<(id: string) => void>(() => {});

/** 用語のポップアップを出す仕組み。アプリの外側に1つ置く */
export function GlossaryProvider({ children }: { children: ReactNode }) {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    const on = (e: KeyboardEvent) => e.key === 'Escape' && setId(null);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [id]);
  const e = id ? GLOSSARY[id] : null;
  return (
    <Ctx.Provider value={setId}>
      {children}
      {e && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6" onClick={() => setId(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={e.title}
            onClick={(ev) => ev.stopPropagation()}
            className="max-h-[78dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-studio-900 p-5 shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-bold">{e.title}</h2>
              <button onClick={() => setId(null)} className="-mr-1 -mt-1 h-10 w-10 shrink-0 rounded-full text-2xl text-ink-dim" aria-label="閉じる">
                ×
              </button>
            </div>
            <p className="mt-2 rounded-xl bg-studio-800 px-3 py-2 text-lg font-bold leading-snug text-comp">{e.short}</p>
            <p className="mt-3 text-base leading-relaxed">{e.body}</p>
            {e.ex && (
              <p className="mt-3 border-l-4 border-gold pl-3 text-[15px] leading-relaxed">
                <span className="font-bold text-gold">たとえば </span>
                {e.ex}
              </p>
            )}
            {e.sym && (
              <p className="mt-3 text-sm text-ink-dim">
                <span className="font-bold">記号・式 </span>
                {e.sym}
              </p>
            )}
            {e.see && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-sm text-ink-dim">関連</span>
                {e.see.map((k) => (
                  <button key={k} onClick={() => setId(k)} className="rounded-full border border-studio-600 px-3 py-1 text-sm font-bold text-comp">
                    {GLOSSARY[k].title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

/** 押すと説明が出る言葉 */
export function Term({ id, children }: { id: string; children?: ReactNode }) {
  const open = useContext(Ctx);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        open(id);
      }}
      className="pointer-events-auto cursor-help border-b-2 border-dotted border-comp/70 font-[inherit] leading-[inherit] text-inherit"
      aria-label={`${GLOSSARY[id].title}の説明を見る`}
    >
      {children ?? GLOSSARY[id].title}
    </button>
  );
}

// 本文から用語を拾うための表(長い書き方を先に)
const SURFACE: [string, string][] = Object.entries(GLOSSARY)
  .flatMap(([id, e]) => (e.match ?? []).map((m) => [m, id] as [string, string]))
  .sort((a, b) => b[0].length - a[0].length);
const RE = new RegExp(SURFACE.map(([m]) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
const ID_OF = new Map(SURFACE);

/** 文の中の用語を、押すと説明が出る言葉に変える(同じ用語は最初の1回だけ) */
export function Rich({ text }: { text: string }) {
  const parts = useMemo(() => {
    const out: ReactNode[] = [];
    const seen = new Set<string>();
    let last = 0;
    for (const m of text.matchAll(RE)) {
      const id = ID_OF.get(m[0])!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (m.index! > last) out.push(text.slice(last, m.index));
      out.push(
        <Term key={m.index} id={id}>
          {m[0]}
        </Term>,
      );
      last = m.index! + m[0].length;
    }
    out.push(text.slice(last));
    return out;
  }, [text]);
  return <>{parts}</>;
}
