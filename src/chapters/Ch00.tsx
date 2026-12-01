import { CHAPTERS, CH_Q, FLOW, FIELDS, INTRO, REVIEW_Q } from '../chapters.ts';
import { Ch00Show } from '../three/ch00.ts';
import { PrioBadge } from '../ui/PrioBadge.tsx';
import { startCourse } from '../ui/CourseBar.tsx';
import { COURSE_STEPS } from '../course.ts';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[48%] max-w-[310px] flex-col gap-1.5 sm:left-4';

/** 章を開く(App が受け取る) */
export const openChapter = (no: number) => window.dispatchEvent(new CustomEvent('open-chapter', { detail: no }));

/** 分野 → 章の番号 */
const chsOf = (field: number) => CHAPTERS.filter((c) => c.field === field).map((c) => c.no);
/** レビューの問い → 章の番号 */
const chsOfQ = (q: number) => CHAPTERS.filter((c) => CH_Q[c.no]?.includes(q)).map((c) => c.no);
const nums = (a: number[]) => a.join('・') + '章';

const KNOW = ['どこが・どれだけ、きついか(応力・断面力)', 'どれだけ動くか(変位・たわみ)', '壊れるまで、どれだけ余裕があるか(耐力)'];
const MODEL: [string, string][] = [
  ['形と要素', '3・6章'],
  ['荷重', '5章'],
  ['支え・範囲', '4章'],
  ['材料', '7章'],
];
const LADDER: [string, string, string][] = [
  ['線形静的', '硬さ一定・小さな動き・ゆっくり', '2章'],
  ['+ 材料(弾塑性)', '降伏の広がりと耐力', '7章'],
  ['+ 形(大変形)', '押す力の効果・座屈', '8章'],
  ['+ 接触', '浮き上がり・滑り', '9章'],
  ['+ 時間(動的)', '揺れ・慣性力', '11章'],
];

type Info0 = { phase: number; step: number; mid: number };
const SEG0: Segment<Info0> = {
  make: (c) => new Ch00Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch00Show).info }),
  same: nearlySame,
  info0: { phase: -1, step: -1, mid: 1 },
  overlay: (at, i) => {
    if (i.phase < 0) return null;
    if (at === 0)
      return (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold text-ink">FEM で知りたいこと</p>
            <ol className="mt-0.5 space-y-0.5 text-[11.5px] leading-snug">
              {KNOW.map((k, n) => (
                <li key={n}>
                  {n + 1}. {k}
                </li>
              ))}
            </ol>
            {i.phase >= 3 && <p className="mt-0.5 text-[11px] font-bold leading-snug text-yield">数と色を出すのはソフト。判断するのは人</p>}
          </div>
        </div>
      );
    if (at === 1)
      return (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold text-ink">模型の仮定(人が決める)</p>
            <table className="mt-0.5 w-full text-[11.5px] leading-snug">
              <tbody>
                {MODEL.map(([a, b]) => (
                  <tr key={a}>
                    <td className="pr-1">{a}</td>
                    <td className="text-right text-ink-dim">{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {i.phase >= 1 && (
              <p className="mt-0.5 text-[11.5px] leading-snug">
                真ん中のたわみ: <b className="num">{i.mid.toFixed(2)}</b>(ピンを 1。計算値)
              </p>
            )}
          </div>
        </div>
      );
    if (at === 2)
      return i.phase < 2 ? null : (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold text-ink">どこまで現実を入れるか(= 解析の名前)</p>
            <table className="mt-0.5 w-full text-[11px] leading-snug">
              <tbody>
                {LADDER.map(([a, b, c]) => (
                  <tr key={a}>
                    <td className="whitespace-nowrap pr-1 font-bold">{a}</td>
                    <td className="pr-1">{b}</td>
                    <td className="whitespace-nowrap text-right text-ink-dim">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      );
    if (at === 3)
      return (
        <div className={box}>
          <div className={`${card} border-violet-300`}>
            <p className="text-[11px] font-bold text-ink">解析1本の流れ(= 6つの分野)</p>
            <ol className="mt-0.5 space-y-0.5 text-[11px] leading-snug">
              {FLOW.map((f, n) => (
                <li key={f.field} className={n === i.step ? 'rounded bg-violet-100 font-bold' : n > i.step ? 'text-ink-dim' : ''}>
                  {'①②③④⑤⑥'[n]} {f.verb}
                  <span className="text-ink-dim">({nums(chsOf(f.field))})</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      );
    return (
      <div className={box}>
        <div className={`${card} border-rose-300`}>
          <p className="text-[11px] font-bold text-ink">成果物を読む4つの問い</p>
          <ol className="mt-0.5 space-y-0.5 text-[11px] leading-snug">
            {REVIEW_Q.map((q, n) => (
              <li key={q.no} className={n === i.phase ? 'rounded bg-rose-50 font-bold' : n > i.phase ? 'text-ink-dim' : ''}>
                問{q.no} {q.short}
                <span className="text-ink-dim">({nums(chsOfQ(q.no))})</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    );
  },
};

const sideBox = 'rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug';

/** このサイトのゴール */
const Goal = (
  <div className={sideBox}>
    <p className="text-[13px] font-bold">このサイトのゴール</p>
    <p className="mt-0.5">
      解析を<b>自分で作る人</b>ではなく、<b>頼む・確かめる人</b>になること。解析の担当者が出す成果物(報告書・図・数値)を読んで、「何を確かめた解析か」「模型は実物を表しているか」「正しく解けているか」「答えを正しく使っているか」を質問し、採用するか・追加で調べてもらうかを判断できるようにします。
    </p>
    <p className="mt-1 text-ink-dim">ソフトの操作や式の細部は、担当者の仕事です。この教材は、判断に要る「仕組みと仮定と確かめ方」に絞っています。</p>
  </div>
);

/** 6つの分野と章(押すとその章へ) */
const FlowMap = (
  <div className={sideBox}>
    <p className="text-[13px] font-bold">6つの分野は、解析1本の流れの順</p>
    <ol className="mt-1 space-y-1.5">
      {FLOW.map((f, n) => (
        <li key={f.field}>
          <p className="font-bold">
            {'①②③④⑤⑥'[n]} {f.verb}
            <span className="ml-1 text-[11.5px] font-normal text-ink-dim">分野{f.field} {FIELDS[f.field - 1].name}</span>
          </p>
          <p className="text-[11.5px] text-ink-dim">{f.what}</p>
          <span className="mt-0.5 flex flex-wrap gap-1">
            {chsOf(f.field).map((no) => (
              <button key={no} onClick={() => openChapter(no)} className="inline-flex items-center gap-1 rounded-md border border-comp/50 bg-white px-1.5 py-0.5 text-[11.5px] font-bold text-comp">
                {no}章 <PrioBadge prio={CHAPTERS[no - 1].prio} />
                <span className="font-normal text-ink">{CHAPTERS[no - 1].title}</span>
              </button>
            ))}
          </span>
        </li>
      ))}
    </ol>
    <p className="mt-1.5 rounded-lg bg-gold/10 px-2 py-1 text-[12px]">実務で考え始めるのは ⑤ の「何を確かめるか(壊れ方と限界)」から。学ぶ順と、仕事で考える順は同じではありません。</p>
  </div>
);

/** 4つの問いと章、学ぶ順番 */
const Path = (
  <div className={sideBox}>
    <p className="text-[13px] font-bold">4つの問いと、答えを探す章</p>
    <ul className="mt-1 space-y-1.5">
      {REVIEW_Q.map((q) => (
        <li key={q.no}>
          <p>
            <b>問{q.no}</b> {q.q}
          </p>
          <span className="mt-0.5 flex flex-wrap gap-1">
            {chsOfQ(q.no).map((no) => (
              <button key={no} onClick={() => openChapter(no)} className="rounded-md border border-comp/50 bg-white px-1.5 py-0.5 text-[11.5px] font-bold text-comp">
                {no}章
              </button>
            ))}
          </span>
        </li>
      ))}
    </ul>
    <p className="mt-1.5 font-bold">学ぶ順番</p>
    <p className="text-[12px]">
      まず <PrioBadge prio="S" /> を含む章を順に(1〜7章・12〜15章)。次に担当に合わせて 8〜11章。最後に 16章で、架空の報告書を4つの問いで通しでレビューします。どの章も、冒頭に「流れの中の現在地」「答える問い」と、その章の知識で読む報告書の節を出しています。各章の下には 3問の確認問題(解説つき)があります。迷ったら、この 0章に戻ってください。
    </p>
    <button onClick={() => openChapter(1)} className="mt-1.5 w-full rounded-lg bg-comp px-3 py-1.5 text-[13px] font-bold text-white">
      ▶ 1章「力の流れと剛性」から始める
    </button>
    <button onClick={() => startCourse(0)} className="mt-1.5 w-full rounded-lg border-2 border-gold bg-gold/15 px-3 py-1.5 text-left text-[13px] font-bold text-ink">
      ▶ 時間がなければ: 要点コース(S の要の {COURSE_STEPS.length} 場面だけ・約 50 分)
    </button>
  </div>
);

const COND = '両端で支えた桁、真ん中に荷重。たわみと曲げは梁の式の計算値(たわみは誇張)';
const scenes: ChapterScene[] = [
  {
    text: {
      kicker: 'FEM とは',
      head: 'FEM は、構造物の「どこが・どれだけ」を計算する道具',
      body: '形を小さな要素に区切り、つなぎ目(節点)の動きを計算で求めます。そこから各所の応力とたわみが出ます。数と色を出すのはソフト、限界と比べて判断するのは人です。',
    },
    seg: 0,
    at: 0,
    cond: COND,
    side: Goal,
  },
  {
    text: {
      kicker: '模型',
      head: 'FEM の答えは、実物ではなく「模型」の答え',
      body: '形と要素・荷重・支え・材料は、どれも人が決めた仮定です。同じ桁でも、支えをピンから固定に変えるだけで、真ん中のたわみは 4 分の 1 になります。答えの確からしさは、仮定の確からしさで決まります。',
    },
    seg: 0,
    at: 1,
    cond: COND,
    side: (
      <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">
        だから成果物を読むときは、色の図より先に「どんな模型か」を確かめます。模型の作り方は 2つ目の分野「モデル構築」(3〜6章)で学びます。
      </p>
    ),
  },
  {
    text: {
      kicker: '線形と非線形',
      head: 'いちばん大事な選択は、「どこまで現実を入れるか」',
      body: '線形の模型は速く確かめやすい反面、降伏の後も「まだ持つ」と答えます。降伏・座屈・接触・揺れは、入れた模型にしか出てきません。解析の名前は、どこまで入れたかの記録です。',
    },
    seg: 0,
    at: 2,
    cond: '上の桁は線形、下の桁は弾塑性。弾塑性の線・降伏の広がり・座屈の線は模式図',
    side: (
      <div className={sideBox}>
        <p className="font-bold">解析の名前を読む</p>
        <p className="mt-0.5">
          例:「シェル要素による弾塑性大変形解析」= 要素はシェル(3章)・材料は降伏を入れる(7章)・形の変化を入れる(8章)。名前に出ないこと(初期不整・座屈の評価・荷重は静的か)は、報告書の本文で確かめます。
        </p>
        <p className="mt-1 text-ink-dim">非線形を入れるほど現実に近づきますが、仮定と確かめることも増えます。目的の壊れ方が出せる、いちばん簡単な模型を選ぶのが基本です。</p>
      </div>
    ),
  },
  {
    text: {
      kicker: '全体の地図',
      head: '解析1本は「仕組み → 模型 → 現実 → 解く → 読む → 確かめる」',
      body: '6つの分野は、この流れの順に並んでいます。1本の桁に、段階ごとにすることを重ねて見ます。どの章も、この流れのどこかの1段を詳しく見るものです。',
    },
    seg: 0,
    at: 3,
    cond: COND + '。降伏の広がりは模式図',
    side: FlowMap,
  },
  {
    text: {
      kicker: '議論に参加する',
      head: '成果物は「4つの問い」で読む',
      body: '何を確かめる解析か、模型は実物を表しているか、正しく解けているか、答えを正しく使っているか。この4つを聞ければ、担当者と同じ土俵で議論できます。この先の章は、どれもこの問いに答えるための知識です。',
    },
    seg: 0,
    at: 4,
    cond: COND,
    side: Path,
  },
];

/** 00章 FEM 解析の全体像 */
export default function Ch00({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={INTRO}
      segments={[SEG0]}
      scenes={scenes}
      hint="たわみは見やすく誇張しています(たわみと曲げは梁の式の計算値)。弾塑性・座屈の線と降伏の広がりは模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="桁: 長さ L・曲げの硬さ EI が一様な梁、真ん中に集中荷重 P。両端ピンの真ん中のたわみ PL³/48EI を 1 とした比。固定は端の回転を止めた場合で PL³/192EI(比 0.25)。途中の値は、端の回転の硬さを対数で変えて解いた値。色は曲げによる縁の応力(上の縁は圧縮、下の縁は引張。両端ピンの真ん中の縁が降伏に届く荷重を 1)。弾塑性の桁の荷重とたわみの線(降伏の後、全塑性の 1.12 倍で頭打ち)、降伏の広がり(長方形の断面の式で弾性の芯を求めた模式)、座屈の線は模式図です。"
    />
  );
}
