/**
 * FEMラボの筋書き: 映像1 で FEM の原理(線形静的)を押さえたら、映像2 で
 * 「シェルモデルによる弾塑性大変形解析」のような解析の名前を6つの項目に分けて読む。映像3〜7 は項目ごとに
 * 2つの選び方を対比する(材料 → 形 → 要素 → 初期不整と座屈の評価 → 荷重と時間)。映像8〜10 はどの解析にも共通(境界条件・答えを疑う・解析を選ぶ)。
 * 各映像の最初の場面の横の欄(`SeriesCard`)と、映像3〜7 の頭のカード(`ItemsCard`)で同じ地図を見せる。
 */
import type { ReactNode } from 'react';

/** 解析の名前の6項目。a = 簡単な方(線形静的の選び方)、b = もう一方。film = 対比する映像、inName = 名前に出るか */
export const ITEMS: { k: string; name: string; a: string; b: string; film: number; inName: string }[] = [
  { k: 'mat', name: '材料', a: '弾性', b: '弾塑性', film: 3, inName: '出る' },
  { k: 'geo', name: '形', a: '微小変位', b: '大変形(有限変位)', film: 4, inName: '大変形なら出る' },
  { k: 'el', name: '要素', a: 'ビーム・ファイバー', b: 'シェル・ソリッド', film: 5, inName: '出る' },
  { k: 'imp', name: '初期不整', a: '考慮しない', b: '考慮する', film: 6, inName: '出ないことが多い' },
  { k: 'buck', name: '座屈の評価', a: '別途照査', b: '固有値座屈・FEM の中で', film: 6, inName: '出ないことが多い' },
  { k: 'load', name: '荷重と時間', a: '静的', b: '動的', film: 7, inName: '静的は省かれる' },
];

/** 各映像の役割。items = その映像で対比する項目、ask = 知りたいこと */
export const SERIES: { n: number; title: string; items?: string[]; ask: string }[] = [
  { n: 1, title: 'FEM の考え方', ask: '原理: 切ってバネでつなぎ、一度に解く(線形静的解析)' },
  { n: 2, title: '解析の名前を読む', ask: '解析の名前は6つの選択の組合せ。名前に出ない項目もある' },
  { n: 3, title: '材料', items: ['mat'], ask: '降伏した後も、まだ持つか(余力・耐力)' },
  { n: 4, title: '形', items: ['geo'], ask: '動くと力のかかり方が変わり、曲げが増えるか' },
  { n: 5, title: '要素', items: ['el'], ask: '形を線・面・立体のどれで表すか。見えるものが違う' },
  { n: 6, title: '初期不整と座屈', items: ['imp', 'buck'], ask: '細長い部材が急に曲がって壊れる荷重を、どう出すか' },
  { n: 7, title: '荷重と時間', items: ['load'], ask: '地震などで揺れたとき、どれだけ揺れて、どこがきついか' },
  { n: 8, title: '境界条件', ask: 'どこを、どの向きに止め、荷重をどうかけるか。答えが何倍も変わる' },
  { n: 9, title: '答えを疑う', ask: 'どの解析でも共通: 切り方・特異点・手計算で確かめる' },
  { n: 10, title: '解析を選ぶ', ask: '知りたいことから、6項目の選び方を決める(協議)' },
];

const itemName = (k: string) => ITEMS.find((i) => i.k === k)!.name;

/** シリーズの地図(原理 → 名前を読む → 項目ごとの対比 → 共通) */
export function SeriesMap({ on }: { on?: number }) {
  const row = (n: number) => {
    const s = SERIES[n - 1];
    const a = on === n;
    return (
      <li key={n} className={`rounded-lg px-1.5 py-0.5 ${a ? 'bg-comp/15 ring-1 ring-comp' : ''}`}>
        <p className="text-[12px] leading-snug">
          <b className={a ? 'text-comp' : ''}>
            映像{n} {s.title}
          </b>
          {s.items && (
            <span className="ml-1 text-[10.5px] text-ink-dim">
              {s.items
                .map((k) => {
                  const it = ITEMS.find((i) => i.k === k)!;
                  return `${it.a} ⇔ ${it.b}`;
                })
                .join(' / ')}
            </span>
          )}
        </p>
        <p className="text-[11px] leading-snug text-ink-dim">{s.ask}</p>
      </li>
    );
  };
  return (
    <div className="rounded-xl border border-studio-700 bg-studio-900 px-3 py-2">
      <p className="text-xs font-bold text-ink">FEMラボの地図: なぜこの順番か</p>
      <ul className="mt-1 space-y-0.5">{[1, 2].map(row)}</ul>
      <p className="mt-1.5 text-[11px] font-bold text-ink-dim">名前の項目を1つずつ、2つの選び方で対比する</p>
      <ul className="mt-0.5 space-y-0.5 border-l-2 border-gold/50 pl-1.5">{[3, 4, 5, 6, 7].map(row)}</ul>
      <p className="mt-1.5 text-[11px] font-bold text-ink-dim">どの解析にも共通</p>
      <ul className="mt-0.5 space-y-0.5">{[8, 9, 10].map(row)}</ul>
    </div>
  );
}

/** 各映像の最初の場面に出す「この映像の位置」 */
export function SeriesCard({ n }: { n: number }) {
  const s = SERIES[n - 1];
  return (
    <details className="rounded-xl border-2 border-comp/50 bg-comp/5 px-3 py-2" open>
      <summary className="cursor-pointer text-xs font-bold text-comp">なぜこの映像? — 映像{n} の位置</summary>
      <p className="mt-1 text-[13px] leading-snug">
        {s.items && <b className="mr-1 text-gold">6項目のうち「{s.items.map(itemName).join('・')}」を対比する。</b>}
        知りたいこと: <b>{s.ask}</b>
      </p>
      <div className="mt-1.5">
        <SeriesMap on={n} />
      </div>
    </details>
  );
}

/** 映像3〜7 の頭のふり返りの長さ(秒)と、時刻ごとの段階・説明文。段階 0 = 6項目の表、1 = 今回の項目を光らせる、2 = 知りたいこと */
export const PRELUDE_LEN = 11;
export function prelude(film: number) {
  const s = SERIES[film - 1];
  const its = (s.items ?? []).map((k) => ITEMS.find((i) => i.k === k)!);
  return {
    len: PRELUDE_LEN,
    at: (t: number) => {
      const step = t < 4 ? 0 : t < 7.5 ? 1 : 2;
      const caption =
        step === 0
          ? '解析の名前は、6つの項目の選び方でできている(映像2)'
          : step === 1
            ? `この映像は「${its.map((i) => i.name).join('・')}」: ${its.map((i) => `${i.a} ⇔ ${i.b}`).join('、')}`
            : `知りたいこと: ${s.ask}`;
      return { step, caption };
    },
  };
}

/** 映像の上に出す6項目のカード(段階は ShowBase.preStep)。今回の項目を光らせ、2つの選び方を並べる */
export function ItemsCard({ film, step }: { film: number; step: number }) {
  const s = SERIES[film - 1];
  const on = s.items ?? [];
  const hi = step >= 1;
  return (
    <div className="pointer-events-none absolute left-2 top-[var(--hdr,64px)] z-[4] w-[94%] max-w-[480px] sm:left-4 sm:w-[50%] sm:max-w-[400px]">
      <div className="rounded-2xl border-2 border-comp/50 bg-white/95 px-3 py-2 shadow-lg sm:px-4 sm:py-3">
        <p className="text-[12px] font-bold text-comp sm:text-sm">解析の名前の6項目(左 = 簡単な方)</p>
        <table className="mt-1 w-full text-[12px] leading-snug sm:text-[13.5px]">
          <tbody>
            {ITEMS.map((it) => {
              const me = on.includes(it.k);
              return (
                <tr key={it.k} className={`transition-opacity duration-500 ${hi && !me ? 'opacity-35' : ''} ${hi && me ? 'bg-gold/15' : ''}`}>
                  <td className={`whitespace-nowrap py-0.5 pl-1.5 pr-2 font-bold ${hi && me ? 'text-gold' : ''}`}>{it.name}</td>
                  <td className="py-0.5">
                    {it.a} <span className="text-ink-dim">⇔</span> <b>{it.b}</b>
                  </td>
                  <td className="whitespace-nowrap py-0.5 pr-1.5 text-right text-[11px] text-ink-dim">{hi && me ? <span className="rounded bg-gold px-1.5 font-bold text-white">この映像</span> : `映像${it.film}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {step >= 2 && <p className="mt-1.5 rounded-lg bg-comp/10 px-2 py-1 text-[12.5px] font-bold leading-snug text-comp sm:text-[14px]">知りたいこと: {s.ask}</p>}
      </div>
    </div>
  );
}

/**
 * 入口の全体の地図(映像の上に開け閉めできる欄)。10本の並びを
 * 原理 → 名前を読む → 項目ごとの対比 → 共通 の4段で見せ、押すとその映像へ
 */
export function OverviewMap({ onStage, cur }: { onStage: (n: number) => void; cur: number }) {
  const Go = ({ n, children }: { n: number; children?: ReactNode }) => (
    <button
      onClick={() => onStage(n)}
      className={`whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[12px] font-bold leading-tight ${cur === n ? 'border-comp bg-comp text-white' : 'border-comp/50 bg-white text-comp hover:bg-comp/10'}`}
    >
      映像{n}
      {children}
    </button>
  );
  const Step = ({ no, title, children }: { no: string; title: string; children: ReactNode }) => (
    <li className="relative rounded-xl border border-studio-600 bg-white px-3 py-2">
      <p className="text-[13px] font-bold text-ink">
        <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-comp text-[12px] text-white">{no}</span>
        {title}
      </p>
      <div className="mt-1 text-[13px] leading-snug text-ink">{children}</div>
    </li>
  );
  return (
    <div className="space-y-2">
      <p className="text-[13px] leading-snug text-ink-dim">
        FEM の解析は、どれも「同じ原理」に、6つの項目の「選び方」を重ねたものです。10本は次の4段で並んでいます。
      </p>
      <ol className="grid gap-2 lg:grid-cols-4">
        <Step no="1" title="原理">
          <p>形を細かく切ってバネでつなぎ、一度に解く。いちばん簡単な<b>線形静的解析</b>。</p>
          <p className="mt-1">
            <Go n={1} /> FEM の考え方
          </p>
        </Step>
        <Step no="2" title="名前を読む">
          <p>
            「シェルモデルによる弾塑性大変形解析」のような名前は、<b>6つの項目の選び方</b>の組合せ。
          </p>
          <p className="mt-1">
            <Go n={2} /> 解析の名前を読む
          </p>
        </Step>
        <Step no="3" title="項目ごとに対比">
          <table className="w-full text-[12.5px] leading-snug">
            <tbody>
              {ITEMS.map((it) => (
                <tr key={it.k} className="border-t border-studio-700 first:border-t-0">
                  <td className="whitespace-nowrap py-0.5 pr-1.5 font-bold">{it.name}</td>
                  <td className="py-0.5 pr-1">
                    {it.a} <span className="text-ink-dim">⇔</span> {it.b}
                  </td>
                  <td className="py-0.5 text-right">
                    <Go n={it.film} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[12px] text-ink-dim">全部左を選ぶと線形静的解析。右を選ぶほど現実に近く、重くなる。</p>
        </Step>
        <Step no="4" title="どの解析にも共通">
          <ul className="space-y-1">
            <li>
              <Go n={8} /> 境界条件(支え方・荷重のかけ方)
            </li>
            <li>
              <Go n={9} /> 答えを疑う(メッシュ・特異点・手計算)
            </li>
            <li>
              <Go n={10} /> 解析を選ぶ(課題 → 手法 → 協議)
            </li>
          </ul>
        </Step>
      </ol>
      <p className="rounded-lg bg-gold/10 px-3 py-1.5 text-[13px] leading-snug text-ink">
        要の一言: 「弾塑性の FEM をした」だけでは、座屈まで解いたとは限らない。座屈を別に照査したか、FEM の中で起こしたかを確かめる(<button onClick={() => onStage(6)} className="font-bold text-comp underline">映像6</button>)。
      </p>
    </div>
  );
}
