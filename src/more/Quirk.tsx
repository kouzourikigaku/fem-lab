import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { CANT, cant, hourglass } from './calc-fem.ts';
import { FRAME, GOLD, Path, Sheet, TopicShow, aim, box, cyl, type Quad } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  n: number;
  top: number;
  a: number;
}
const V0: V = { n: 2, top: 2, a: 0 };
const NM = 10;
const L = 6; // 1,000 mm = 6
const TIP = 1.5;
/** 図2: 100 mm = 2、動き 0.05 mm → 30 mm */
const AM = 0.05;
const KA = 12;

class Show extends TopicShow<V> {
  private sheet = new Sheet(40, 0.5, 0.8);
  private exact = new Path(41, GOLD, true);
  private mo = [arrow(C.back), arrow('#c2410c')];
  private el = [new Sheet(64, 0.4, 0), new Sheet(64, 0.4, 0)];
  private rim = [new Path(5, '#22304c'), new Path(5, '#22304c')];
  private old = [new Path(5, GOLD, true), new Path(5, GOLD, true)];
  private pts = [1, 4].map((n) => Array.from({ length: n }, () => cyl(0.09, 0.06, GOLD)));
  private push = [0, 1, 2, 3].map(() => arrow(C.load));
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.9);
    this.fig(1).add(this.sheet.group, this.exact.obj, ...this.mo, box(0.5, 1.9, 1.4, FRAME, -0.26, 0));
    this.pts.flat().forEach((p) => (p.rotation.x = Math.PI / 2));
    this.fig(2).add(...this.el.map((e) => e.group), ...this.rim.map((p) => p.obj), ...this.old.map((p) => p.obj), ...this.pts.flat(), ...this.push);
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = cant(v.n).ratio;
      // どの要素も同じだけ曲がるので、節点は放物線の上に並ぶ
      const node = (i: number, y: number, k: number): [number, number] => {
        const q = i / v.n;
        const th = Math.atan((2 * k * TIP * q) / L);
        return [q * L + y * Math.sin(th), -k * TIP * q * q + y * Math.cos(th)];
      };
      const H = 0.3;
      this.sheet.set(Array.from({ length: v.n }, (_, i): Quad => ({ p: [node(i, -H, r), node(i + 1, -H, r), node(i + 1, H, r), node(i, H, r)], c: [0.55 * r, 0.55 * r, -0.55 * r, -0.55 * r] })));
      this.exact.set(Array.from({ length: 41 }, (_, i) => [(L * i) / 40, -TIP * (i / 40) ** 2, 0.28]));
      const e = node(v.n, 0, r);
      aim(this.mo[1], [e[0] + 0.12, e[1] + 0.25, 0], [e[0] + 1.0, e[1] + 0.2, 0], 1.4);
      aim(this.mo[0], [e[0] + 1.0, e[1] - 0.3, 0], [e[0] + 0.12, e[1] - 0.25, 0], 1.4);
      const p = node(1, H, r);
      this.grab([L / 2, 0.3, 0.27], [L / NM, 0.3, 0.27], (1 / 2 - 1 / v.n) / (1 / 2 - 1 / NM), [p[0], p[1], 0.27]);
      this.at('ok', L * 0.72, -TIP * 0.52, 0.28);
      this.at('tip', e[0], e[1], 0.27);
      this.fit(3.2, -0.45, 4.2, 1.4, { az: 8, el: 6 });
    } else {
      const u = (v.a / AM) * AM * KA; // 絵での動き
      const r = hourglass(v.a);
      [-2.4, 2.4].forEach((cx, e) => {
        const at = (x: number, y: number): [number, number] => [cx + x + u * x * y, y];
        const n = 8;
        const qs: Quad[] = [];
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const [x0, x1, y0, y1] = [-1 + (2 * i) / n, -1 + (2 * (i + 1)) / n, -1 + (2 * j) / n, -1 + (2 * (j + 1)) / n];
            const c = (y: number) => (e ? (-0.8 * y * v.a) / AM : 0);
            qs.push({ p: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], c: [c(y0), c(y0), c(y1), c(y1)] });
          }
        this.el[e].set(qs);
        const cs: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]];
        this.rim[e].set(cs.map(([x, y]) => [...at(x, y), 0.21]));
        this.old[e].set(cs.map(([x, y]) => [cx + x, y, 0.22]));
        const g = 1 / Math.sqrt(3);
        (e ? [[-g, -g], [g, -g], [g, g], [-g, g]] : [[0, 0]]).forEach(([x, y], k) => this.pts[e][k].position.set(...at(x, y), 0.24));
        if (e)
          [[1, 1, 1], [-1, 1, -1], [1, -1, -1], [-1, -1, 1]].forEach(([x, y, d], k) => {
            const [px, py] = at(x, y);
            const len = (0.75 * r.four) / hourglass(AM).four;
            // 押し返す力は、動いた向き(d × x)と逆。要素の外側に描く
            const [n, m] = d * x > 0 ? [x * (len + 0.06), x * 0.06] : [x * 0.06, x * (len + 0.06)];
            aim(this.push[k], [px + n, py, 0.25], [px + m, py, 0.25], 1.3);
          });
      });
      this.grab([-1.4, 1, 0.25], [-1.4 + AM * KA, 1, 0.25], v.a / AM);
      this.at('f0', -2.4, 1.35, 0.2);
      this.at('f1', 2.4, 1.35, 0.2);
      this.at('n0', -2.4, -1.3, 0.2);
      this.at('n1', 2.4, -1.3, 0.2);
      this.fit(0.1, 0, 4.75, 2.1, { az: -5, el: 6 });
    }
  }
}

const pt = (n: number): [number, number] => [CANT.L / n, cant(n).ratio * 100];
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = cant(v.n);
    const step = (n: number) => { const k = Math.max(2, Math.min(NM, n)); set({ n: k, top: Math.max(v.top, k) }); };
    const h = how(`正しいたわみの ${f(r.ratio * 100)}%`, [
      ['正しい値', '先端の曲げ × 長さ² ÷ (2 × 硬さ × 曲がりにくさ)'],
      ['この要素', `辺がまっすぐのままなので、曲がる代わりに、ないはずの「ずれ」が出て力を使う`],
      ['いま', `${v.n} 個に切って解くと、正しい値の ${f(r.ratio * 100)}%`],
    ]);
    return {
      done: v.n >= NM,
      grip: { label: '要素の長さ', text: `${f(CANT.L / v.n)} mm(${v.n} 個)。たわみは正しい値の ${f(r.ratio * 100)}%`, t: (1 / 2 - 1 / v.n) / (1 / 2 - 1 / NM), hintText: '短くする', onStep: (d: number) => step(v.n + d), onMove: (t: number) => step(Math.round(1 / (1 / 2 - t * (1 / 2 - 1 / NM)))) },
      tags: (
        <>
          <Label id="ok" dy={30} dx={-20}>正しい形</Label>
          <Mark id="tip" h={h} ask={ask} tone="comp" big dx={10} dy={-46}>{f(r.ratio * 100)}%</Mark>
        </>
      ),
      graph: (
        <Graph
          label={`要素の長さ ${f(CANT.L / v.n)} mm で、たわみは ${f(r.ratio * 100)}%`}
          xMax={530}
          yMax={118}
          xTicks={[[100, '100'], [300, '300'], [500, '500 mm']]}
          yTicks={[[0, '0'], [50, '50'], [100, '100%']]}
          lines={[{ pts: [[0, 100], [600, 100]], color: COL.gold, dash: '7 5', width: 2 }, { pts: Array.from({ length: v.top - 1 }, (_, i) => pt(i + 2)), color: COL.comp }]}
          dots={[...Array.from({ length: v.top - 1 }, (_, i) => ({ at: pt(i + 2), color: COL.comp, r: 4 })), { at: pt(v.n), color: COL.gold }]}
          marks={[{ at: [530, 100], dy: 5, right: true, node: <Tag>正しい値</Tag> }]}
          yTitle={<Num h={h} ask={ask} tone="comp">たわみ {f(r.ratio * 100)}%</Num>}
          xTitle={<Num h={given(`要素の長さ ${f(CANT.L / v.n)} mm`, `長さ 1,000 mm を ${v.n} 個に切った`)} ask={ask}>要素 {f(CANT.L / v.n)} mm</Num>}
        />
      ),
    };
  }
  const r = hourglass(v.a);
  return {
    done: v.a >= AM * 0.95,
    grip: { label: '角の動き', text: `${f(v.a, 3)} mm。1点で測る力 0、4点で測る力 ${f(r.four, 1)} kN`, t: v.a / AM, hintText: '右へ動かす', onMove: (t: number) => set({ a: t * AM }) },
    tags: (
      <>
        <Mark id="f0" h={how('押し返す力 0 kN', [['測る点', '要素の真ん中の1点だけで、伸びを測る'], ['そこでは', '上の伸びと下の縮みが打ち消し合って、伸びは 0。だから力も 0']], '計算は速いので、よく使われます。ふつうは、この動きを止める小さな硬さを足してあります。')} ask={ask} tone="yield" big dy={-14}>力 0 kN</Mark>
        <Mark id="f1" h={how(`押し返す力 ${f(r.four, 1)} kN`, [['測る点', '4つの点で伸びを測る'], ['角 1 つの力', `上は伸び、下は縮み。動き ${f(v.a, 3)} mm に比例して ${f(r.four, 1)} kN`]])} ask={ask} tone="comp" big dy={-14}>力 {f(r.four, 1)} kN</Mark>
        <Label id="n0" dy={10}>1点で測る</Label>
        <Label id="n1" dy={10}>4点で測る</Label>
      </>
    ),
  };
}

const def: Def<V> = {
  id: 'quirk',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'none'],
  view,
  waysTitle: '要素の名前から、癖を読む',
  outLabel: '癖',
  ways: [
    { title: '1次の要素(角だけに節点)', out: '曲げに硬い。三角形・四面体の1次は、とくに硬く出る', check: '曲げを受ける所に使っていないか。使うなら、改良した要素(非適合・B-bar など)か' },
    { title: '2次の要素(辺の中にも節点)', out: '曲がった形になれる。応力の変わり方も表せる', check: '厚さの向きに1〜2層で足りる。角の応力が、隣と大きくずれていないか' },
    { title: '低減積分(測る点を減らす)', out: '硬すぎるのは直るが、手応えのない動きが残ることがある', check: 'アワーグラスのエネルギーが、全体の 5〜10% より小さいか。変形の図が波打っていないか' },
  ],
  syms: syms({
    d: ['先端のたわみ', '正しい値'],
    M: ['先端の曲げ', '一定の大きさの曲げ'],
    L: ['長さ', '1,000 mm'],
    E: ['硬さ(ヤング率)', '205,000 N/mm²'],
    I: ['曲がりにくさ', '厚さ × 高さ³ ÷ 12'],
    u: ['横の動き', '要素の中の、場所ごとの動き'],
    a: ['角の動き', '図でつかんだ量'],
    x: ['横の位置', '要素の左の端で −1、真ん中で 0、右の端で 1'],
    y: ['縦の位置', '要素の下の端で −1、真ん中で 0、上の端で 1'],
    e: ['横の伸び', '真ん中(縦の位置 0)では 0 になる'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>図1 の、正しいたわみ。</p>
      {eq(String.raw`${s('d', String.raw`\delta`)}=\dfrac{${s('M', 'M')}\,${s('L', 'L')}^2}{2\,${s('E', 'E')}${s('I', 'I')}}`)}
      <p>図2 の動き。伸びは縦の位置に比例するので、真ん中では 0 です。</p>
      {eq(String.raw`${s('u', 'u')}=${s('a', 'a')}\,${s('x', String.raw`\xi`)}\,${s('y', String.raw`\eta`)}\qquad ${s('e', String.raw`\varepsilon_x`)}\propto ${s('y', String.raw`\eta`)}`)}
    </>],
    ['層を増やせば直るのか', <>
      <p>高さの向きに 4 層に分けても、長さの向きが 10 個のままなら {f(cant(10, 4).ratio * 100)}%。1 層の {f(cant(10).ratio * 100)}% から、あまり変わりません。</p>
      <p>長さの向きも 40 個にして、真四角に近づけると {f(cant(40, 4).ratio * 100)}%。1次の要素で合わせるには、この細かさが要ります。</p>
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 先端に一定の曲げをかけた、4節点・4つの積分点の平面応力の要素。せん断は 0 のはずの問題です。</li>
        <li>図2: 4点で測るときの力は、要素の硬さの式を厳密に積分した値と一致します。</li>
      </ul>
      <p className="font-bold">入れていないこと: 材料が縮まないときの硬さ(ゴムや、降伏した後の鋼)。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['T. J. R. Hughes『The Finite Element Method: Linear Static and Dynamic Finite Element Analysis』', 'T. Belytschko ほか『Nonlinear Finite Elements for Continua and Structures』第2版(2014年)']} old={[['前の形の映像(6章)', 'ch-6-4']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
