import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import Topic, { Label, Mark, Refs, fmt as f, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { holeRaw } from './calc-fem.ts';
import { FRAME, GOLD, Sheet, TopicShow, aim, box, cyl, type Quad } from './kit3d.ts';
import { s } from './parts.tsx';

interface V {
  e: number;
}
const V0: V = { e: 0 };
/** 板(4分の1)の縮尺: 半分の幅 1 = 2.2 */
const U = 3;
/** 引き離す量: 原点からの広がりと、見る点のまわりのすき間 */
const [WIDE, GAP] = [0.16, 0.13];
const H = holeRaw(3);
const quad = (e: number) => [0, 1, 2, 3].map((k) => H.mesh.quads[e * 4 + k]);
const cen = (e: number) => {
  const q = quad(e);
  return [q.reduce((t, v) => t + H.mesh.x[v] / 4, 0), q.reduce((t, v) => t + H.mesh.y[v] / 4, 0)];
};
/** 4つの要素が集まる点のうち、値の差がいちばん大きい所 */
const NODE = (() => {
  const at = new Map<number, number[]>();
  H.mesh.quads.forEach((v, i) => at.set(v, [...(at.get(v) ?? []), i]));
  let best = { v: 0, is: [] as number[], gap: 0 };
  for (const [v, is] of at) {
    if (is.length < 4) continue;
    const a = is.map((i) => H.raw[i]);
    const gap = Math.max(...a) - Math.min(...a);
    if (gap > best.gap) best = { v, is, gap };
  }
  return { ...best, x: H.mesh.x[best.v], y: H.mesh.y[best.v], avg: H.avg[best.v] };
})();
/** 要素 e を離す向きと量 */
const away = (e: number): [number, number] => {
  const c = cen(e);
  const [dx, dy] = [c[0] - NODE.x, c[1] - NODE.y];
  const l = Math.hypot(dx, dy) + 0.02;
  return [c[0] * WIDE + (dx / l) * GAP, c[1] * WIDE + (dy / l) * GAP];
};
/** つかむ要素: その点を角に持つ要素のうち、右上へいちばん離れるもの */
const PICK = NODE.is.map((i) => Math.floor(i / 4)).reduce((m, e) => (cen(e)[0] + cen(e)[1] > cen(m)[0] + cen(m)[1] ? e : m));

class Show extends TopicShow<V> {
  private sheet = new Sheet(H.mesh.nElems, 0.24, 0.6);
  private pull = [0, 1, 2, 3].map(() => arrow(C.back));
  private dots = NODE.is.map(() => cyl(0.05, 0.05, GOLD));
  private key = '';
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-0.55);
    this.dots.forEach((d) => (d.rotation.x = Math.PI / 2));
    this.fig(1).add(this.sheet.group, ...this.pull, ...this.dots, box(8, 0.06, 1.6, FRAME, 2.9, -0.5));
  }
  protected draw() {
    const { e } = this.v;
    const go = (k: number, v: number): [number, number] => {
      const a = away(k);
      return [(H.mesh.x[v] + a[0] * e) * U, (H.mesh.y[v] + a[1] * e) * U];
    };
    const key = e.toFixed(3);
    if (key !== this.key) {
      this.key = key;
      const b = Math.min(1, e * 3); // 離れ始めたら、要素ごとの値の色へ
      this.sheet.set(Array.from({ length: H.mesh.nElems }, (_, k): Quad => ({ p: quad(k).map((v) => go(k, v)), c: quad(k).map((v, j) => -Math.min(1, Math.max(0, H.avg[v] * (1 - b) + H.raw[k * 4 + j] * b) / 2.2)) })));
    }
    const X = (1.5 * (1 + WIDE * e) + GAP * e) * U;
    this.pull.forEach((a, i) => aim(a, [X + 0.05, (0.15 + i * 0.24) * U * (1 + WIDE * e), 0], [X + 0.8, (0.15 + i * 0.24) * U * (1 + WIDE * e), 0], 1.5));
    NODE.is.forEach((i, k) => {
      const q = Math.floor(i / 4);
      const p = go(q, NODE.v);
      this.dots[k].position.set(p[0], p[1], 0.14);
      const a = away(q);
      const c = cen(q);
      this.at(`v${k}`, (c[0] + a[0] * e) * U, (c[1] + a[1] * e) * U, 0.15);
    });
    this.at('avg', NODE.x * U, NODE.y * U, 0.15);
    this.at('hole', 0.02, 0.02, 0.1);
    const a = away(PICK);
    this.grab([NODE.x * U, NODE.y * U, 0.15], [(NODE.x + a[0]) * U, (NODE.y + a[1]) * U, 0.15], e);
    this.fit(3.0, 1.6, 3.7, 2.35, { az: -6, el: 7 });
  }
}

const vals = NODE.is.map((i) => H.raw[i]);
function view({ v, set, ask }: ViewArgs<V>) {
  const open = v.e > 0.3;
  const havg = how(`図の色になる値 ${f(NODE.avg, 2)}`, [
    ['4つの要素の値', `${vals.map((x) => f(x, 2)).join('、')}(引く応力を 1 とした)`],
    ['平均', `(${vals.map((x) => f(x, 2)).join(' + ')}) ÷ 4 = ${f(NODE.avg, 2)}`],
  ]);
  return {
    done: v.e >= 0.9,
    grip: { label: '要素の間', text: `${f(v.e * 100)}% 離した。値は ${f(Math.min(...vals), 2)}〜${f(Math.max(...vals), 2)}`, t: v.e, hintText: '引き離す', onMove: (t: number) => set({ e: t }) },
    tags: (
      <>
        {!open && <Label id="hole" dx={20} dy={-14}>穴</Label>}
        {open ? (
          NODE.is.map((i, k) => {
            const c = cen(Math.floor(i / 4));
            const [dx, dy] = [c[0] - NODE.x, c[1] - NODE.y];
            const l = Math.hypot(dx, dy);
            return (
              <Mark key={i} id={`v${k}`} h={how(`この要素の値 ${f(vals[k], 2)}`, [['計算した所', '要素の中の4つの点(積分点)で、伸びから応力を出す'], ['角へ延ばす', `4つの点を通る面を、角まで延ばすと ${f(vals[k], 2)}`]], '隣の要素は別に延ばすので、同じ点でも値が合いません。')} ask={ask} tone="tens" dx={(30 * dx) / l} dy={(-24 * dy) / l}>{f(vals[k], 2)}</Mark>
            );
          })
        ) : (
          <Mark id="avg" h={havg} ask={ask} tone="ink" big dy={-42}>平均 {f(NODE.avg, 2)}</Mark>
        )}
      </>
    ),
  };
}

const FINE = holeRaw(8);
const def: Def<V> = {
  id: 'avg',
  make: (c) => new Show(c),
  init: V0,
  sides: ['none'],
  view,
  waysTitle: 'コンター図を見たら、3つを確かめる',
  outLabel: '起きること',
  ways: [
    { title: '平均の前か、後か', out: '平均すると、色がなめらかになり、いちばん大きい値が下がることがある', check: '「平均する前」の図も見たか。隣どうしの差が、最大の値の 1〜2 割より小さいか' },
    { title: 'どの応力か', out: 'ミーゼス・主応力・ある向きの応力で、色が変わる', check: '凡例の名前と単位。引っ張りと押す力の区別が要るなら、ミーゼスでは分からない' },
    { title: '色の範囲', out: '最大が隅の1点にあると、ほかが全部同じ色になる', check: '色の上限を決め直して見たか。違う図を比べるとき、色の範囲をそろえたか' },
  ],
  syms: syms({
    s: ['図の色になる値', '節点の、平均した応力'],
    n: ['集まる要素の数', 'この点では 4'],
    e: ['要素ごとの値', '積分点の値を、角へ延ばしたもの'],
    D: ['材料の硬さ', '伸びを応力に変える表'],
    B: ['動きから伸びを出す表', '要素の形で決まる'],
    u: ['節点の動き', '計算で最初に求まるもの'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>最初に求まるのは節点の動きで、応力は、要素の中の点で後から出します。</p>
      {eq(String.raw`${s('e', String.raw`\sigma_e`)}=${s('D', 'D')}\,${s('B', 'B')}\,${s('u', 'u')}`)}
      <p>節点の値は、集まる要素の値の平均です。</p>
      {eq(String.raw`${s('s', String.raw`\bar\sigma`)}=\dfrac{1}{${s('n', 'n')}}\sum ${s('e', String.raw`\sigma_e`)}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>穴の縁のいちばん大きい応力は、この粗さ({H.mesh.nElems} 個)で {f(H.peak, 2)}、{FINE.mesh.nElems} 個で {f(FINE.peak, 2)}。もっと細かい計算の答え(約 3.2)へ近づきます。</li>
        <li>穴の直径は、板の幅の 5 分の 1。左の端と下の端は、対称の線です。4節点の要素、4つの積分点。</li>
      </ul>
      <p className="font-bold">厚さや材料が変わる境目では、応力は本当に食い違います。そこをまたいで平均した図は、読めません。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['O. C. Zienkiewicz, J. Z. Zhu(1987年)Int. J. Numer. Methods Eng. 24(応力の平均と誤差)', 'R. D. Cook ほか『Concepts and Applications of Finite Element Analysis』第4版(2001年)']} old={[['前の形の映像(2章)', 'ch-2-9']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
