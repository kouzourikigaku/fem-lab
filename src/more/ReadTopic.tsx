import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { FACE, PLANE, face, turn } from './calc-fem.ts';
import { Body, GOLD, Path, TopicShow, aim, box, mat, type V3 } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  /** 読む面: 1 = 上の面、−1 = 下の面 */
  z: number;
  low: number;
  th: number;
}
const V0: V = { z: 1, low: 1, th: 0 };
/** 図1: 12 mm = 2.2 */
const T = 2.2;
const W = 4.2;
const SHEAR = '#0f766e';

class Show extends TopicShow<V> {
  private plate = new Body([{ x: [-W / 2, W / 2], y: [-T / 2, T / 2], z: [-1.1, 1.1], n: [24, 16, 2] }]);
  private cut = box(W + 1, 0.03, 2.8, mat(GOLD, { transparent: true, opacity: 0.4, depthWrite: false }));
  private pull = Array.from({ length: 10 }, () => arrow(C.back));
  private tile = new Body([{ x: [-1, 1], y: [-1, 1], z: [-0.14, 0.14], n: [1, 1, 1] }], { color: '#dbe4f0' });
  private back = box(5, 5, 0.1, mat('#b6c1d1'), 0, 0, -0.25);
  private rim = new Path(5, '#64748b', true);
  private nx = [arrow(COL.tens), arrow(COL.tens)];
  private ny = [arrow(COL.tens), arrow(COL.tens)];
  private sh = [0, 1, 2, 3].map(() => arrow(SHEAR));
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-3.1);
    this.fig(1).add(this.plate.group, this.cut, ...this.pull);
    this.fig(2).add(this.tile.group, this.back, this.rim.obj, ...this.nx, ...this.ny, ...this.sh);
    this.rim.set([[-1, -1, 0.16], [1, -1, 0.16], [1, 1, 0.16], [-1, 1, 0.16], [-1, -1, 0.16]]);
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      // 下へふくらむ向きに少し曲げて描く
      const R = 9;
      const at = (x: number, y: number): [number, number] => {
        const a = x / R;
        return [(R - y) * Math.sin(a), R - (R - y) * Math.cos(a) - 0.25];
      };
      this.plate.update((x, y, z) => [...at(x, y), z], (_x, y) => -face((2 * y) / T) / 175, 'once');
      this.cut.position.y = (v.z * T) / 2 - 0.1;
      this.pull.forEach((g, i) => {
        const k = i < 5 ? -1 : 1;
        const z = 1 - (i % 5) / 2;
        const q = face(z) / 150;
        const p = at((k * W) / 2, ((z * T) / 2) * 0.92);
        const o = (d: number): V3 => [p[0] + k * d, p[1] + (d * W) / 2 / R, 0];
        if (q >= 0) aim(g, o(0.05), o(0.05 + q), 1.1);
        else aim(g, o(0.05 - q), o(0.05), 1.1);
      });
      this.grab([W / 2 + 0.3, T / 2 - 0.1, 1.4], [W / 2 + 0.3, -T / 2 - 0.1, 1.4], (1 - v.z) / 2);
      this.at('v', -0.6, (v.z * T) / 2 - 0.1, 1.4);
      this.fit(0.1, 0, 3.45, 2.1, { az: -20, el: 12 });
    } else {
      const r = turn(v.th);
      const a = (v.th * Math.PI) / 180;
      const [c, q] = [Math.cos(a), Math.sin(a)];
      const rot = (x: number, y: number, z = 0.1): V3 => [x * c - y * q, x * q + y * c, z];
      this.tile.update((x, y, z) => rot(x, y, z), undefined, v.th.toFixed(2));
      const K = 1.05 / 100;
      [1, -1].forEach((k, i) => {
        aim(this.nx[i], rot(k * 1.08, 0), rot(k * (1.08 + r.x * K), 0), 1.5);
        aim(this.ny[i], rot(0, k * 1.08), rot(0, k * (1.08 + r.y * K)), 1.5);
        const s1 = (r.t * K) / 1.05;
        aim(this.sh[i], rot(k * 1.12, -k * s1, 0.2), rot(k * 1.12, k * s1, 0.2), 1.2);
        aim(this.sh[i + 2], rot(-k * s1, k * 1.12, 0.2), rot(k * s1, k * 1.12, 0.2), 1.2);
      });
      const p0: V3 = [1, 1, 0.2];
      const p1: V3 = [0, Math.SQRT2, 0.2];
      this.grab(p0, p1, v.th / 45, rot(1, 1, 0.2));
      this.at('x', ...rot(1.5 + r.x * K, 0));
      this.at('t', ...rot(1.3, -0.95, 0.2));
      this.fit(0, 0, 2.65, 2.4, { az: -8, el: 6 });
    }
  }
}

const TH = Array.from({ length: 46 }, (_, i) => i);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const q = face(v.z);
    const y = (v.z * FACE.t) / 2;
    const where = v.z > 0.97 ? '上の面' : v.z < -0.97 ? '下の面' : Math.abs(v.z) < 0.04 ? '真ん中の面' : `真ん中から ${f(y, 1)} mm`;
    const h = how(`${where}の応力 ${f(q)} N/mm²`, [
      ['引っ張りの分', `${FACE.mean}。厚さのどこでも同じ`],
      ['曲げの分', `${f(-FACE.bend * v.z)}。真ん中で 0、上の面で −100、下の面で +100`],
      ['合計', `${FACE.mean} ${v.z > 0 ? '−' : '+'} ${f(Math.abs(FACE.bend * v.z))} = ${f(q)} N/mm²`],
    ], '負の値は、押す向きです。');
    return {
      done: v.z <= -0.95,
      grip: { vertical: true, label: '読む面', text: `${where}、${f(q)} N/mm²`, t: (1 - v.z) / 2, hintText: '下へ動かす', onMove: (t: number) => { const z = 1 - 2 * t; set({ z, low: Math.min(v.low, z) }); } },
      tags: <Mark id="v" h={h} ask={ask} tone={q < 0 ? 'comp' : 'tens'} big>{f(q)}</Mark>,
      graph: (
        <Graph
          label={`${where}で ${f(q)} N/mm²`}
          xMin={-70}
          xMax={180}
          yMin={-7}
          yMax={7.6}
          xTicks={[[0, '0'], [60, '60'], [120, '120']]}
          yTicks={[[-6, '−6'], [0, '0'], [6, '+6']]}
          lines={[
            { pts: [[0, -6], [0, 6]], color: COL.dim, width: 1.5 },
            { pts: [[FACE.mean, -6], [FACE.mean, 6]], color: COL.gold, dash: '7 5', width: 2 },
            { pts: [[face(1), 6], [face(v.low), v.low * 6]], color: COL.tens },
          ]}
          dots={[{ at: [q, y], color: COL.gold }]}
          marks={[
            { at: [FACE.mean, -3], dy: 0, dx: -6, right: true, node: <Tag>真ん中</Tag> },
            { at: [180, 6], dy: -28, right: true, node: <Tag>上の面</Tag> },
            { at: [-70, -6], dy: 4, dx: 6, node: <Tag>下の面</Tag> },
          ]}
          yTitle={<Num h={h} ask={ask} tone={q < 0 ? 'comp' : 'tens'}>{f(q)} N/mm²</Num>}
          xTitle={<Num h={given(where, 'つかんで決めた、値を読む面。板の厚さは 12 mm')} ask={ask}>{where}</Num>}
        />
      ),
    };
  }
  const r = turn(v.th);
  const hx = how(`引っ張り ${f(r.x)} N/mm²`, [
    ['もとの値', `横 ${PLANE.sx}、縦 ${PLANE.sy}、ずらす力 ${PLANE.txy}`],
    [`${f(v.th, 1)} 度回すと`, `60 + 40 × cos ${f(2 * v.th)}° + 40 × sin ${f(2 * v.th)}° = ${f(r.x, 1)}`],
  ], '60 は横と縦の平均、前の 40 は差の半分、後の 40 はずらす力です。');
  const ht = how(`ずらす力 ${f(r.t)} N/mm²`, [[`${f(v.th, 1)} 度回すと`, `−40 × sin ${f(2 * v.th)}° + 40 × cos ${f(2 * v.th)}° = ${f(r.t, 1)}`]], '0 になる向きの引っ張りが、主応力です。');
  const seen = v.low <= -1 || v.th >= 22.4;
  return {
    done: v.th >= 22.4,
    grip: {
      label: '四角の向き',
      text: `${f(v.th, 1)} 度。引っ張り ${f(r.x)}、ずらす力 ${f(r.t)}`,
      t: v.th / 45,
      hintText: '回す',
      onMove: (t: number) => {
        const a = t * 45;
        const th = Math.abs(a - 22.5) < 1.2 ? 22.5 : a;
        set({ th, low: th >= 22.4 ? -1 : v.low });
      },
    },
    tags: (
      <>
        <Mark id="x" h={hx} ask={ask} tone="tens" big>{f(r.x)}</Mark>
        {Math.abs(r.t) > 3 ? <Label id="t" dy={24}>ずらす力</Label> : <Label id="t" tone="yield" dy={24}>ずらす力 0</Label>}
      </>
    ),
    graph: (
      <Graph
        label={`${f(v.th, 1)} 度で、引っ張り ${f(r.x)}、ずらす力 ${f(r.t)}`}
        xMax={47}
        yMin={-50}
        yMax={148}
        xTicks={[[0, '0'], [22.5, '22.5'], [45, '45 度']]}
        yTicks={[[-40, '−40'], [0, '0'], [40, '40'], [80, '80'], [120, '120']]}
        lines={[
          ...(seen ? [{ pts: [[22.5, -60], [22.5, 160]] as [number, number][], color: COL.gold, dash: '7 5', width: 2 }] : []),
          { pts: [...TH.filter((t) => t < v.th).map((t) => [t, turn(t).x] as [number, number]), [v.th, r.x]], color: COL.tens },
          { pts: [...TH.filter((t) => t < v.th).map((t) => [t, turn(t).t] as [number, number]), [v.th, r.t]], color: SHEAR },
        ]}
        dots={[{ at: [v.th, r.x], color: COL.tens }, { at: [v.th, r.t], color: SHEAR }]}
        yTitle={<Num h={hx} ask={ask} tone="tens">引っ張り {f(r.x)}</Num>}
        xTitle={<Num h={ht} ask={ask}>ずらす力 {f(r.t)}</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'read',
  make: (c) => new Show(c),
  init: V0,
  sides: ['right', 'right'],
  view,
  waysTitle: '数字の前に、4つの言葉を読む',
  outLabel: '違うと、どうなるか',
  ways: [
    { title: 'どの面か(上・真ん中・下)', out: '曲げのある板では、面が違うと、引っ張りと押す力が入れ替わる', check: 'シェルの図に「上の面・下の面」の両方があるか。どちらが上かの向きも書いてあるか' },
    { title: 'どの向きか(座標)', out: '要素ごとの座標のままだと、隣の要素と向きが違い、色が市松模様になる', check: '全体の座標か、決めた座標か。向きによらない主応力やミーゼスで、まず見たか' },
    { title: '符号と単位', out: '引っ張りが正か、押す力が正か。地盤の計算では、押す力を正とすることが多い', check: '凡例の符号の約束。N/mm² と kN/m² を取り違えていないか(1,000 倍違う)' },
  ],
  syms: syms({
    s: ['その面の応力', '真ん中の面から z の所の値'],
    N: ['引っ張る力', '幅 1 mm あたり。図では 720 N'],
    M: ['曲げ', '幅 1 mm あたり。図では 2,400 N·mm'],
    t: ['板の厚さ', '12 mm'],
    z: ['真ん中の面からの距離', '下の面で +6 mm とした'],
    m: ['主応力', 'ずらす力が 0 になる向きの引っ張り。いちばん大きい値'],
    a: ['2つの向きの平均', '60 N/mm²'],
    R: ['向きで変わる幅', '図では 56.6 N/mm²'],
    x: ['横の応力', '100 N/mm²'],
    y: ['縦の応力', '20 N/mm²'],
    q: ['ずらす力', '40 N/mm²'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>板の、ある面の応力。</p>
      {eq(String.raw`${s('s', String.raw`\sigma(z)`)}=\dfrac{${s('N', 'N')}}{${s('t', 't')}}+\dfrac{12\,${s('M', 'M')}}{${s('t', 't')}^3}\,${s('z', 'z')}`)}
      <p>主応力。どの座標で測っても、同じ値になります。</p>
      {eq(String.raw`${s('m', String.raw`\sigma_1`)}=${s('a', 'a')}+${s('R', 'R')}\qquad ${s('a', 'a')}=\dfrac{${s('x', String.raw`\sigma_x`)}+${s('y', String.raw`\sigma_y`)}}{2}\qquad ${s('R', 'R')}=\sqrt{\left(\dfrac{${s('x', String.raw`\sigma_x`)}-${s('y', String.raw`\sigma_y`)}}{2}\right)^2+${s('q', String.raw`\tau`)}^2}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図2: 22.5 度で引っ張りは {f(turn(22.5).x, 1)}。上の式の値 60 + √(40² + 40²) = {f(60 + turn(0).R, 1)} と一致します。</li>
        <li>どの向きでも、2つの向きの引っ張りの合計は 120 のままです。</li>
      </ul>
      <p className="font-bold">入れていないこと: 厚さの向きの応力、板の面の外へのせん断。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['S. P. Timoshenko, J. N. Goodier『Theory of Elasticity』', 'S. P. Timoshenko, S. Woinowsky-Krieger『Theory of Plates and Shells』第2版(1959年)']} old={[['前の形の映像(14章)', 'ch-14-2']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
