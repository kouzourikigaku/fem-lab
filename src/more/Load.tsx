import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { PK, SPAN, TWO, deflOf, read, spread, twoSpan } from './calc-shape.ts';
import { Body, DARK, TopicShow, aim, bend, box, group, hBeam, man, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  b: number;
  a: number;
  top: number;
}
const V0: V = { b: 0.2, a: 0, top: 0 };
const L = SPAN;
/** 真ん中の幅 b に広げた荷重の、位置 x の曲げ */
const mSpread = (x: number, b: number) => {
  const y = Math.min(x, L - x);
  const on = Math.max(0, y - (L - b) / 2);
  return (PK / 2) * y - ((PK / b) * on * on) / 2;
};

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(L, 0.6, 0.3, 0.05, 0.04, 72));
  private pile = box(1, 1, 0.5, '#4b8d99');
  private arrows = Array.from({ length: 13 }, () => arrow(C.load));
  private long = new Body(hBeam(2 * TWO.L, 0.6, 0.34, 0.06, 0.05, 96));
  private goods = new Body([{ x: [0, 1], y: [0, 0.62], z: [-0.24, 0.24], n: [48, 1, 1], g: [4, 0, 0] }], { color: '#c79a5b', rough: 0.9 });
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1);
    const sup = (x: number, k: 'pin' | 'roll') => {
      const q = support(k, 0.5, 0.5);
      q.position.set(x, -0.32, 0);
      return q;
    };
    this.fig(1).add(this.beam.group, this.pile, ...this.arrows, sup(0.1, 'pin'), sup(L - 0.1, 'roll'), man(-0.9, -1, 1));
    this.fig(2).add(this.long.group, this.goods.group, sup(0.1, 'roll'), sup(6, 'pin'), sup(11.9, 'roll'), group(box(13, 0.1, 1.4, DARK, 6, -0.97, 0)));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const y = deflOf((x) => mSpread(x * L, v.b));
      const w = (x: number) => (read(y, x / L) / 56.25) * 0.55;
      this.beam.update(bend(w, 0.02), (x, q) => (0.9 * (mSpread(x, v.b) / 675) * q) / 0.3, v.b.toFixed(3));
      const y0 = 0.33 - w(L / 2);
      const h = Math.min(1.5, 0.24 + 0.5 / v.b);
      this.pile.scale.set(v.b, h, 1);
      this.pile.position.set(L / 2, y0 + 0.42 + h / 2, 0);
      const n = v.b < 0.6 ? 1 : 13;
      this.arrows.forEach((a, i) => {
        const x = n === 1 ? L / 2 : L / 2 - v.b / 2 + (v.b * i) / 12;
        if (i < n && (v.b > 3 || i % 2 === 0)) aim(a, [x, y0 + 0.5, 0.3], [x, 0.33 - w(x), 0.3], 1.1);
        else a.visible = false;
      });
      this.grab([L / 2 + 0.1, y0 + 0.42 + h / 2, 0.3], [L, y0 + 0.42 + h / 2, 0.3], (v.b - 0.2) / (L - 0.2));
      this.at('P', L / 2, y0 + 0.42 + h, 0.3);
      this.fit(L / 2, 0.45, 3.9, 1.75, { az: 12, el: 9 });
    } else {
      const t = twoSpan(v.a);
      const y = [deflOf((x) => t.m(x * 6)), deflOf((x) => t.m(6 + x * 6))];
      const w = (x: number) => (read(y[x < 6 ? 0 : 1], x < 6 ? x / 6 : (x - 6) / 6) / 16) * 0.42;
      const map = bend(w, 0.03);
      this.long.update(map, (x, q) => (0.85 * (t.m(x) / 225) * q) / 0.3, v.a.toFixed(2));
      this.goods.group.visible = v.a > 0.05;
      this.goods.update((x, q, z) => { const p = map(x * v.a, 0.33 + q, z); return p; }, undefined, v.a.toFixed(2));
      this.grab([0, 0.7, 0.3], [12, 0.7, 0.3], v.a / 12, [v.a, 0.66, 0.3]);
      this.at('m1', 3, -0.35 - w(3), 0.2);
      this.at('mb', 6, -1, 0.7);
      this.fit(6, 0.1, 6.7, 1.5, { az: 10, el: 10 });
    }
  }
}

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const m = spread(v.b);
    const h = how(`真ん中の曲げ ${f(m)} kN·m`, [
      ['1点に集めると', `${PK} × ${L} ÷ 4 = 675 kN·m`],
      ['広げると', `広げた分だけ、支えに近い荷重が増える。675 × (1 − 幅 ${f(v.b, 1)} ÷ ${2 * L}) = ${f(m)} kN·m`],
    ]);
    return {
      done: v.b >= 5.8,
      grip: { label: '荷重の幅', text: `${f(v.b, 1)} m、曲げ ${f(m)} kN·m`, t: (v.b - 0.2) / (L - 0.2), hintText: 'つかんで広げる', onMove: (t: number) => set({ b: 0.2 + t * (L - 0.2) }) },
      tags: <Mark id="P" h={given(`合計 ${PK} kN`, '広げても、合計は変えていない')} ask={ask} tone="dim" dy={-18}>合計 {PK} kN</Mark>,
      graph: (
        <Graph
          label={`幅 ${f(v.b, 1)} m で、真ん中の曲げ ${f(m)}`}
          xMax={6.3}
          yMax={740}
          xTicks={[[0, '0'], [2, '2'], [4, '4'], [6, '6 m']]}
          yTicks={[[0, '0'], [200, '200'], [400, '400'], [600, '600']]}
          lines={[{ pts: [[0, 675], [v.b, m]], color: COL.comp }]}
          dots={[{ at: [v.b, m], color: COL.gold }]}
          yTitle={<Num h={h} ask={ask} tone="comp">曲げ {f(m)} kN·m</Num>}
          xTitle={<Num h={given(`幅 ${f(v.b, 1)} m`, 'つかんで決めた、荷重の幅')} ask={ask}>幅 {f(v.b, 1)} m</Num>}
        />
      ),
    };
  }
  const t = twoSpan(v.a);
  const pts = Array.from({ length: 49 }, (_, i) => i / 4).filter((a) => a <= v.top);
  const hm = how(`左の真ん中の曲げ ${f(t.mid)} kN·m`, [
    ['左だけに載せたとき', '3 ÷ 32 × 50 × 6² = 169 kN·m(いちばん大きい)'],
    ['右にも載せると', '右の荷重が梁を中の支えで回し、左の真ん中を持ち上げる'],
    ['いま', `荷物の先頭 ${f(v.a, 1)} m で ${f(t.mid)} kN·m`],
  ]);
  const hb = how(`中の支えの上の曲げ ${f(-t.MB)} kN·m`, [['全部に載せたとき', '50 × 6² ÷ 8 = 225 kN·m(いちばん大きい)'], ['いま', `荷物の先頭 ${f(v.a, 1)} m で ${f(-t.MB)} kN·m。上の面が引っ張られる`]]);
  return {
    done: v.a >= 11.7,
    grip: { label: '荷物の先頭', text: `${f(v.a, 1)} m。左の真ん中 ${f(t.mid)}、中の支え ${f(-t.MB)}`, t: v.a / 12, hintText: '右へ載せる', onMove: (q: number) => set({ a: q * 12, top: Math.max(v.top, q * 12) }) },
    tags: (
      <>
        <Mark id="m1" h={hm} ask={ask} tone="comp" dy={14}>{f(t.mid)}</Mark>
        <Mark id="mb" h={hb} ask={ask} tone="tens" dy={14}>{f(-t.MB)}</Mark>
      </>
    ),
    graph: (
      <Graph
        label={`荷物の先頭 ${f(v.a, 1)} m で、左の真ん中 ${f(t.mid)}、中の支え ${f(-t.MB)}`}
        xMax={12.4}
        yMax={250}
        xTicks={[[0, '0'], [6, '中の支え'], [12, '12 m']]}
        yTicks={[[0, '0'], [100, '100'], [200, '200']]}
        lines={[
          { pts: pts.map((a) => [a, -twoSpan(a).MB] as [number, number]), color: COL.tens },
          { pts: pts.map((a) => [a, twoSpan(a).mid] as [number, number]), color: COL.comp },
        ]}
        dots={[{ at: [v.a, -t.MB], color: COL.tens }, { at: [v.a, t.mid], color: COL.comp }]}
        marks={v.top > 11.5 ? [{ at: [6.4, 168.8], dx: 0, dy: -30, right: false, node: <Num h={hm} ask={ask} tone="comp">最大 169</Num> }] : []}
        yTitle={<Num h={hm} ask={ask} tone="comp">左の真ん中 {f(t.mid)}</Num>}
        xTitle={<Num h={hb} ask={ask} tone="tens">中の支え {f(-t.MB)}</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'load',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'top'],
  view,
  waysTitle: '荷重は、合計・位置・組み合わせの順に見る',
  outLabel: '起きやすいこと',
  ways: [
    { title: '合計', out: '単位の間違いや、重さの二重の入れ忘れ・数え忘れ', check: '入れた荷重の一覧と、反力の合計が合うか' },
    { title: '位置と広がり', out: '1点に集めて、そこだけ応力が大きく出る', check: '実物の幅で置いたか。1点に置いたなら、そのまわりの応力を読んでいないか' },
    { title: '組み合わせ', out: '全部を載せた1通りだけで済ませる', check: '片側だけ・一部だけの載せ方も解いたか。見る所ごとに、いちばん不利な組が違う' },
  ],
  syms: syms({
    dx: ['細い幅', '荷重を細かく区切って、足し合わせるときの1区切り'],
    M: ['真ん中の曲げ', '荷重の下で、梁を曲げる力'],
    P: ['荷重の合計', '450 kN'],
    L: ['長さ', '6 m'],
    b: ['荷重の幅', '図でつかんだ、広がりの長さ'],
    B: ['中の支えの上の曲げ', '上の面が引っ張られる向き(負の値)'],
    q: ['荷物の重さ', '長さ 1 m あたりの重さ'],
    x: ['位置', '外側の支えから、荷重までの距離'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>図1。広げるほど、かっこの中が小さくなります。</p>
      {eq(String.raw`${s('M', 'M')}=\dfrac{${s('P', 'P')}\,${s('L', 'L')}}{4}\left(1-\dfrac{${s('b', 'b')}}{2\,${s('L', 'L')}}\right)`)}
      <p>図2。中の支えの上の曲げは、どちらの間に載せても同じ向きに増えます。だから、全部載せたときが最大です。</p>
      {eq(String.raw`${s('B', 'M_B')}=-\int\dfrac{${s('q', 'w')}\,${s('x', 'x')}\,(${s('L', 'L')}^2-${s('x', 'x')}^2)}{4\,${s('L', 'L')}^2}\,${s('dx', 'dx')}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図2: 全部載せたときは、公式の値(支えの上 50 × 6² ÷ 8 = 225、真ん中 50 × 6² ÷ 16 = 112.5)と一致します。</li>
        <li>左だけに載せたときの真ん中は {f(twoSpan(6).mid, 1)} kN·m。全部載せたときの {f(twoSpan(6).mid / twoSpan(12).mid, 1)} 倍です。</li>
      </ul>
      <p className="font-bold">入れていないこと: 動く荷重の衝撃、梁の重さ、支えの沈下。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['日本道路協会『道路橋示方書・同解説 I 共通編』(荷重の載せ方)', 'S. P. Timoshenko, D. H. Young『Theory of Structures』']} old={[['前の形の映像(5章)', 'ch-5-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
