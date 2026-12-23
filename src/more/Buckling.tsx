import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { go } from '../route.ts';
import { resetView } from '../three/view.ts';
import { At, Grip, HowSheet, Num, Tag, place, type How } from '../ui/fig.tsx';
import { Key, useShow } from '../ui/Story.tsx';
import { BucklingShow, VALUES0, type Values } from './BucklingShow.ts';
import { SYMS, how } from './buckling-how.ts';
import { ALPHA, ALPHA_Y, E0, E0_MAX, PREF, checkPeak, curve, designCurve, eigFem, real, stiff } from './buckling-model.ts';
import { ANSWER, QUESTION, TEXT } from './buckling-text.ts';
import { Fold, Graph, SymTex, nb, s, type GraphLine } from './parts.tsx';

const f = (x: number, d = 0) => x.toLocaleString('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d });
const RED = '#e11d48';
const COMP = '#0b6fc2';
const GOLD = '#6d28d9';
const X_MAX = 90;

export default function Buckling({ fig }: { fig: number }) {
  const [v, setV] = useState<Values>(VALUES0);
  const [fall, setFall] = useState(0);
  /** 図1: 上げたことのあるいちばん大きい荷重(線をそこまで描く)、図3: 触ったことのある曲がり */
  const [top, setTop] = useState(0);
  const [touched, setTouched] = useState(false);
  const [got, setGot] = useState(false);
  const [sheet, setSheet] = useState<How | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const report = useRef<HTMLElement>(null);
  const figRef = useRef(fig);
  figRef.current = fig;

  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const w = new BucklingShow(c);
      w.setScene(figRef.current);
      return w;
    },
    (w) => {
      place(layer.current, w);
      setFall((o) => (o === w.fall ? o : w.fall));
    },
  );
  useEffect(() => {
    resetView();
  }, []);
  useEffect(() => {
    if (show.current) {
      show.current.v = { ...VALUES0 };
      show.current.setScene(fig);
    }
    setV(VALUES0);
    setFall(0);
    setTop(0);
    setTouched(false);
    setGot(false);
    document.title = `${QUESTION} — FEMラボ くわしく`;
  }, [fig, show]);

  const set = (p: Partial<Values>) => {
    setTouched(true);
    if (show.current) Object.assign(show.current.v, p);
    setV((o) => ({ ...o, ...p }));
  };
  const done = fig === 1 ? v.P >= ALPHA * 0.995 : fig === 2 ? fall >= 1 : v.e0 >= 14;
  useEffect(() => {
    if (done) setGot(true);
  }, [done]);

  const ask = useCallback((h: How) => setSheet(h), []);
  const close = useCallback(() => setSheet(null), []);
  const t = TEXT[fig - 1];

  // ---- 図の値とグラフ
  const peak = curve(E0).peak;
  const now = fig === 2 ? real(v.P, fall * fall * (3 - 2 * fall)) : { P: v.P, bend: 0 };
  const alphaLine: GraphLine = { pts: [[0, ALPHA], [1e3, ALPHA]], color: GOLD, width: 2, dash: '7 5' };
  const alphaMark = { at: [X_MAX, ALPHA] as [number, number], dy: -31, dyLow: 5, right: true, node: <Num h={how.alpha()} ask={ask} tone="dim">まっすぐなら 2.0 倍</Num> };
  const yTicks: [number, string][] = [[0, '0'], [0.5, '0.5'], [1, '1.0'], [1.5, '1.5'], [2, '2.0']];
  const mm: [number, string][] = [[0, '0'], [20, '20'], [40, '40'], [60, '60'], [80, '80']];
  const setP = (P: number) => {
    if (fig === 1) {
      setTop((o) => Math.max(o, P));
      set({ P });
    } else if (v.broken) {
      // 折れ曲がった後は、下げると新しい柱でやり直せる
      if (P < peak * 0.6) set({ P, broken: false });
    } else set({ P: Math.min(P, peak), broken: P >= peak });
  };

  let tags: ReactNode;
  let grip: ReactNode;
  let graph: ReactNode;
  if (fig < 3) {
    grip = <Grip key={fig} show={show} vertical label="上から押す荷重" text={`${f(now.P, 2)} 倍`} t={now.P / ALPHA} hint={!touched} hintText="つかんで上げる" onStep={(d) => (v.broken ? d < 0 && set({ P: 0.5, broken: false }) : setP(Math.max(0, Math.min(ALPHA, v.P + d * 0.1))))} onMove={(x) => setP(x * ALPHA)} />;
    tags = <At id="load" dx={66} className="max-sm:hidden [@media(max-height:500px)]:hidden"><Num h={how.load(now.P)} ask={ask} tone="dim">{f(now.P * PREF)} kN</Num></At>;
  }
  if (fig === 1) {
    const k = stiff(v.P);
    const n = 40;
    const trace = Array.from({ length: n + 1 }, (_, i) => [stiff((top * i) / n) * 100, (top * i) / n] as [number, number]);
    tags = (
      <>
        {tags}
        <At id="push" dy={24}><Num h={how.push()} ask={ask} tone="comp">10 kN</Num></At>
      </>
    );
    graph = (
      <Graph
        label={`荷重と横の硬さ。いま ${f(v.P, 2)} 倍で ${f(k * 100)}%`}
        xMax={108}
        yMax={2.3}
        xTicks={[[0, '0'], [50, '50'], [100, '100%']]}
        yTicks={yTicks}
        lines={[{ pts: trace, color: COMP }]}
        dots={[{ at: [k * 100, v.P], color: GOLD }]}
        marks={got ? [{ at: [0, ALPHA], dx: 18, dy: -20, node: <Num h={how.alpha()} ask={ask} tone="yield" big>座屈の倍率 2.0</Num> }] : []}
        yTitle={<Num h={how.load(v.P)} ask={ask}>荷重 {f(v.P, 1)} 倍</Num>}
        xTitle={<Num h={how.stiff(v.P)} ask={ask} tone="comp">横の硬さ {f(k * 100)}%</Num>}
      />
    );
  } else if (fig === 2) {
    const c = curve(E0);
    const trace: [number, number][] = [...c.pts.filter(([b]) => b < now.bend), [now.bend, now.P]];
    graph = (
      <Graph
        label={`荷重と真ん中の曲がり。いま ${f(now.P, 2)} 倍で ${f(now.bend)} mm`}
        xMax={X_MAX}
        yMax={2.3}
        xTicks={mm}
        yTicks={yTicks}
        lines={[alphaLine, { pts: trace, color: COMP }]}
        dots={[{ at: [now.bend, now.P], color: GOLD }, ...(fall > 0 ? [{ at: [c.at, c.peak] as [number, number], color: RED }] : [])]}
        marks={[alphaMark, ...(fall > 0 ? [{ at: [c.at, c.peak] as [number, number], dx: 6, dy: -44, dyLow: 14, node: <Num h={how.peak(E0)} ask={ask} tone="yield" big>頂上 {f(c.peak, 1)} 倍</Num> }] : [])]}
        yTitle={<Num h={how.load(now.P)} ask={ask}>荷重 {f(now.P, 1)} 倍</Num>}
        xTitle={<Num h={how.bend(now.bend, now.P)} ask={ask} tone="comp">真ん中の曲がり {f(now.bend)} mm</Num>}
      />
    );
  } else {
    const c = curve(v.e0);
    const r = (x: number) => Math.round(x * 2) / 2;
    tags = (
      <>
        <At id="load" dx={62} className="max-sm:hidden [@media(max-height:500px)]:hidden"><Num h={how.load(c.peak)} ask={ask} tone="dim">{f(c.peak * PREF)} kN</Num></At>
        <At id="bow" dy={-42}><Num h={how.bow(v.e0)} ask={ask}>{f(v.e0, v.e0 % 1 ? 1 : 0)} mm</Num></At>
      </>
    );
    grip = <Grip key={fig} show={show} label="はじめの曲がり" text={`${v.e0} mm、頂上 ${f(c.peak, 2)} 倍`} t={v.e0 / E0_MAX} hint={!touched} hintText="つかんで曲げる" onStep={(d) => set({ e0: Math.max(0, Math.min(E0_MAX, Math.round(v.e0) + d)) })} onMove={(x) => { set({ e0: r(x * E0_MAX) }); setTop((o) => Math.max(o, r(x * E0_MAX))); }} />;
    // 触った曲がりまでの、頂上の跡。頂上は平らで横の位置が細かく揺れるので、前後 2 mm でならす
    const trail = Array.from({ length: Math.floor(top) }, (_, i) => {
      const near = [i - 1, i, i + 1, i + 2, i + 3].filter((e) => e >= 1 && e <= E0_MAX).map(curve);
      return [near.reduce((a, q) => a + q.at, 0) / near.length, near.reduce((a, q) => a + q.peak, 0) / near.length] as [number, number];
    });
    graph = (
      <Graph
        label={`はじめの曲がり ${v.e0} mm の柱の、荷重と曲がりの線。頂上 ${f(c.peak, 2)} 倍`}
        xMax={X_MAX}
        yMax={2.3}
        xTicks={mm}
        yTicks={yTicks}
        lines={[
          { pts: [[0, 0], [0, ALPHA_Y]], color: GOLD, width: 4, opacity: v.e0 ? 0.3 : 1 },
          { pts: trail, color: RED, width: 2, dash: '2 6', opacity: 0.8 },
          ...(v.e0 ? [{ pts: c.pts, color: COMP }] : []),
        ]}
        dots={[{ at: [c.at, c.peak], color: RED }]}
        marks={[{ at: [c.at, c.peak], dx: c.at === 0 ? 18 : c.at > 45 ? 12 : 8, dy: c.at === 0 ? -16 : -44, right: c.at > 45, node: <Num h={how.peak(v.e0)} ask={ask} tone="yield" big>{v.e0 ? `頂上 ${f(c.peak, 1)} 倍` : `${f(c.peak, 1)} 倍まで進む`}</Num> }]}
        yTitle={<Tag tone="ink">荷重(倍)</Tag>}
        xTitle={<Tag tone="ink">真ん中の曲がり(mm)</Tag>}
      />
    );
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <header className="topic-bar flex h-11 items-center gap-3 px-2 sm:h-12 sm:px-4">
        <button onClick={() => go('top')} className="h-10 whitespace-nowrap rounded-lg px-2 text-[14px] font-bold text-comp">◀ トップ</button>
        <p className="text-[14px] font-bold text-ink-dim">くわしく ・ 座屈</p>
      </header>

      <main className="topic">
        <div className="topic-qa px-4 lg:px-0">
          <h1 className="topic-q jp text-[19px] font-bold leading-snug sm:text-[27px]">{nb(QUESTION)}</h1>
          <p className="jp-text mt-1 text-[15px] leading-[1.6] sm:text-[18px]">{nb(ANSWER)}</p>
        </div>

        <div className="topic-tabs px-3 lg:px-0" role="tablist" aria-label="図">
          {TEXT.map((x, i) => {
            const on = fig === i + 1;
            return (
              <button key={x.tab} role="tab" aria-selected={on} onClick={() => go(`more-buckling-${i + 1}`)} className={`flex min-h-[42px] items-center gap-2 rounded-xl border px-2 text-left font-bold lg:min-h-[54px] lg:px-3 ${on ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-white text-ink'}`}>
                <span className={`num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] ${on ? 'bg-white text-comp' : 'bg-studio-700 text-ink-dim'} max-lg:hidden`}>{i + 1}</span>
                <span className="w-full text-center text-[13px] leading-tight lg:hidden">{x.tab}</span>
                <span className="hidden text-[17px] leading-snug lg:block">{x.head}</span>
              </button>
            );
          })}
        </div>

        <div className="topic-fig relative overflow-hidden border-y border-studio-600 sm:rounded-2xl sm:border">
          <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
          <div className="absolute bottom-[46px] right-1.5 top-1.5 w-[58%] rounded-xl border border-studio-600 bg-white/85 sm:right-2 sm:top-2 lg:w-[55%]">{graph}</div>
          <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg className="absolute inset-0 h-full w-full" aria-hidden>
              <line data-track stroke={GOLD} strokeOpacity={0.35} strokeWidth={5} strokeLinecap="round" style={{ visibility: 'hidden' }} />
            </svg>
            {tags}
            {grip}
          </div>
          <p className="pointer-events-none absolute bottom-1 left-1.5 max-w-[74%] rounded-md bg-white/85 px-1.5 py-0.5 text-[13px] leading-tight text-ink-dim">{t.cond}</p>
          <button onClick={resetView} className="absolute bottom-1 right-1.5 h-9 rounded-lg bg-white/80 px-2 text-[13px] font-bold text-ink-dim" title="背景をなぞると回せます。元の向きに戻す">向きを戻す</button>
        </div>
        <p ref={capRef} hidden />

        <div className="topic-text px-4 lg:px-0">
          <h2 className="topic-head jp text-[18px] font-bold leading-snug lg:hidden">{t.head}</h2>
          <p key={`${fig}-${got}`} className="topic-say telop jp-text min-h-[6.2em] text-[15.5px] leading-[1.55] sm:min-h-[4.7em] sm:text-[17px] lg:min-h-[6.6em] lg:text-[19px] lg:leading-[1.65]" aria-live="polite"><Key text={nb(got ? t.got : t.ask)} /></p>
          <button
            data-next
            data-done={got ? '1' : '0'}
            onClick={() => (fig < 3 ? go(`more-buckling-${fig + 1}`) : report.current?.scrollIntoView({ behavior: 'smooth' }))}
            className={`mt-1.5 h-12 w-full rounded-xl px-5 text-[15px] font-bold ${got ? 'bg-comp text-white' : 'border border-comp bg-white text-comp'}`}
          >
            {fig < 3 ? '次の図 ▶' : '報告書で見る所 ▼'}
          </button>
        </div>
      </main>

      <Below ask={ask} report={report} />
      {sheet && <HowSheet h={sheet} onClose={close} />}
    </div>
  );
}

const WAYS: [string, string, string][] = [
  ['座屈は、設計の式で別に確かめた', '応力だけ。FEM の中では、座屈は起きない', 'どこの、どの応力を、どの許容値と比べたか'],
  ['固有値座屈解析をした', '倍率(図1)。まっすぐで降伏しない構造の値', 'どの荷重の何倍か。自重のように増えない荷重まで、何倍にもしていないか'],
  ['弾塑性・大変形で、初期不整も入れた(GMNIA)', '頂上 = 耐力(図2・3)', '曲がりの形と大きさを、どう決めたか。溶接で残る応力を入れたか。頂上を越えた所まで追えたか'],
];

/** 図の下: 報告書で見る所 → 式 → 補足 → 計算の確かめ → 文献 */
function Below({ ask, report }: { ask: (h: How) => void; report: React.RefObject<HTMLElement | null> }) {
  const c = checkPeak();
  const p = curve(E0).peak / ALPHA_Y;
  const pct = (x: number, d = 0) => `+${f((x - 1) * 100, d)}%`;
  const eq = (tex: string) => <SymTex tex={tex} syms={SYMS} ask={ask} />;
  return (
    <div className="space-y-3 px-3 pb-10 pt-4 sm:px-4">
      <section ref={report} className="scroll-mt-3">
        <h2 className="text-[20px] font-bold sm:text-[22px]">報告書では、座屈の見方は3通り</h2>
        <div className="mt-2 grid gap-3 lg:grid-cols-3">
          {WAYS.map(([a, b, d]) => (
            <article key={a} className="rounded-2xl border border-studio-600 bg-white p-4">
              <h3 className="jp text-[17px] font-bold leading-snug">「{a}」</h3>
              <dl className="mt-2 text-[15.5px] leading-relaxed">
                <dt className="text-[13px] font-bold text-ink-dim">出てくるもの</dt>
                <dd>{b}</dd>
                <dt className="mt-2 text-[13px] font-bold text-gold">確かめること</dt>
                <dd className="font-bold">{d}</dd>
              </dl>
            </article>
          ))}
        </div>
      </section>

      <Fold title="式で見る">
        <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
        <p>上から押すほど、横の硬さは減ります。減り方は、ほぼ直線です。</p>
        {eq(String.raw`${s('k', 'k')}=${s('k0', 'k_0')}\left(1-\dfrac{${s('P', 'P')}}{${s('Pe', 'P_e')}}\right)`)}
        <p>横の硬さが 0 になるのが、座屈の荷重です。両端が自由に回る柱なら、オイラーの式で出ます。</p>
        {eq(String.raw`${s('Pe', 'P_e')}=\dfrac{${s('pi', String.raw`\pi`)}^2\,${s('E', 'E')}\,${s('I', 'I')}}{${s('L', 'L')}^2}\qquad ${s('alpha', String.raw`\alpha`)}=\dfrac{${s('Pe', 'P_e')}}{${s('Pref', String.raw`P_{\mathrm{ref}}`)}}`)}
        <p>FEM の固有値座屈解析は、同じことを全部の節点で行います。硬さの表が 0 になる倍率と、そのときの形を探します。</p>
        {eq(String.raw`\left(${s('K', 'K')}+${s('alpha', String.raw`\alpha`)}\,${s('KG', 'K_G')}\right)${s('phi', String.raw`\phi`)}=0`)}
        <p>はじめから曲がっている柱は、荷重をかけた時から曲がりが増えていきます。降伏しなければ、次の式になります。</p>
        {eq(String.raw`${s('delta', String.raw`\delta`)}=\dfrac{${s('e0', 'e_0')}}{1-${s('P', 'P')}/${s('Pe', 'P_e')}}`)}
        <p>降伏すると、断面が出せる曲げに限りがあります。「押す力 × 曲がり」とつり合う荷重を、曲がりを増やしながら求めると、頂上が出ます。</p>
        {eq(String.raw`${s('P', 'P')}\,${s('delta', String.raw`\delta`)}=${s('M', 'M')}\left(${s('P', 'P')},\,${s('kappa', String.raw`\kappa`)}\right)`)}
      </Fold>

      <Fold title="頂上の先は、荷重ではなく曲がりで刻む">
        <p>荷重を少しずつ増やす計算は、頂上で止まります。それより大きい荷重では、つり合う答えがないからです。</p>
        <p>止まっただけでは、本当の頂上なのか、計算がうまくいかなかっただけなのかが分かりません。曲がりのほうを少しずつ増やせば、下り坂まで追えます(変位制御。弧長法も同じ目的)。</p>
        <p className="font-bold">報告書では、荷重と曲がりの線に、下り坂があるかを見ます。</p>
      </Fold>

      <Fold title="薄い板や筒では、話が変わる">
        <p>四辺を支えた薄い板は、座屈して波打っても、支えの近くが力を受け持ちます。倍率より大きい荷重まで耐えることがあります。</p>
        <p>反対に、押される薄い筒は、わずかなゆがみで倍率を大きく下回ります。</p>
        <p className="font-bold">固有値座屈の倍率は、耐力の上限でも下限でもありません。</p>
      </Fold>

      <Fold title="計算の確かめと、入れていないこと">
        <ul className="list-disc space-y-2 pl-5">
          <li>座屈の荷重: はり要素で固有値を解くと、オイラーの式との差は、1個で {pct(eigFem(1))}、2個で {pct(eigFem(2), 1)}、4個で {pct(eigFem(4), 2)}。</li>
          <li>頂上(溶接で残る応力なし): 縁が初めて降伏する荷重の式(ペリーの式)より {pct(c.peak / c.hand, 1)}。頂上は縁の降伏より少し後に来るので、少し大きくなります。</li>
          <li>頂上(溶接で残る応力あり): 設計の式と比べると、道路橋示方書(平成24年版)より {pct(p / designCurve.jp)}、Eurocode 3 の曲線 c より {pct(p / designCurve.ec)}。設計の式は、実験のばらつきを見て低めに決めてあります。</li>
        </ul>
        <p>柱は溶接の H-300×300×10×15、長さ 7 m、降伏 235 N/mm²。曲がりはサインの形のまま増えるとし、真ん中の断面を細い帯に分けて解きました。溶接で残る応力は、降伏の 30% の直線の分布です。</p>
        <p className="font-bold">入れていないこと: 板だけの座屈、ねじれを伴う座屈、支えの摩擦、降伏の後で強くなる分。</p>
      </Fold>

      <Fold title="参考文献と、もっと見る">
        <ul className="list-disc space-y-1.5 pl-5">
          <li>日本道路協会『道路橋示方書・同解説 II 鋼橋編』(平成24年)</li>
          <li>土木学会『座屈設計ガイドライン 改訂第2版』(鋼構造シリーズ12、2005年)</li>
          <li>EN 1993-1-1:2005(柱の座屈曲線)、EN 1993-1-5:2006 附属書 C(FEM を使う設計)</li>
        </ul>
        <div className="flex flex-wrap gap-2 pt-1">
          <a href="https://kouzourikigaku.github.io/buckling-lab/" target="_blank" rel="noreferrer" className="flex min-h-[48px] items-center rounded-xl border border-comp px-4 text-[15px] font-bold text-comp">座屈ラボ(座屈の理論)</a>
          <button onClick={() => go('ch-8-7')} className="min-h-[48px] rounded-xl border border-studio-600 px-4 text-[15px] font-bold text-ink-dim">前の形の映像(8章)</button>
        </div>
      </Fold>
    </div>
  );
}
