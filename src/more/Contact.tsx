import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { BASE, PLY, footing, ply } from './calc-real.ts';
import { Area, Body, CONC, DARK, Path, SOIL, TopicShow, aim, bend, box, cyl, group, mat, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  e: number;
  c: number;
}
const V0: V = { e: 0, c: PLY.max };
const U = 2; // 図1: 1 m = 2
const KP = 0.0065; // 圧力の図
const Y0 = -0.62;
const ZF = 1.46; // 地面を切った面
const DOWN = -2.36; // 図2 を床に置く
const LP = PLY.L / 1000;

class Show extends TopicShow<V> {
  private block = group(box(BASE.B * U, 0.5, 2.2, CONC, 0, 0.25), box(0.7, 0.9, 0.7, '#aeb8c6', 0, 0.95), box(BASE.B * U, 0.22, 1.2, '#aeb8c6', 0, 1.5));
  private weight = group(box(1.0, 0.8, 1, DARK, 0, 0.4), cyl(0.09, 0.3, '#cbd5e3', 0, 0.9));
  private press = new Area(BASE.n - 1, COL.comp, 0.35);
  private bonded = new Path(BASE.n, COL.red, true);
  private pull = new Area(BASE.n - 1, COL.red, 0.3);
  private zero = new Path(2, '#22304c');
  private top = new Body([{ x: [0, LP], y: [0, 0.15], z: [-0.14, 0.14], n: [60, 4, 2] }]);
  private low = new Body([{ x: [0, LP], y: [-0.15, 0], z: [-0.14, 0.14], n: [60, 4, 2] }], { color: '#a8b3c4' });
  private load = arrow(C.load);
  private clamps = Array.from({ length: 8 }, () => [arrow(C.back), arrow(C.back)]);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-3);
    const g = this.fig(1);
    this.press.addTo(g);
    this.pull.addTo(g);
    g.add(this.block, this.bonded.obj, this.zero.obj, box(7.4, 3, 2.9, mat(SOIL, { roughness: 1, metalness: 0 }), 0, -1.5));
    this.block.add(this.weight);
    const [a, b] = [support('pin', 0.4, 0.32), support('roll', 0.4, 0.32)];
    a.position.set(0.08, -0.16, 0);
    b.position.set(LP - 0.08, -0.16, 0);
    this.fig(2).add(this.top.group, this.low.group, this.load, a, b, ...this.clamps.flat(), box(LP + 1, 0.08, 1.2, '#cbd5e3', LP / 2, -0.58));
    this.fig(2).position.y = DOWN;
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = footing(v.e);
      // 沈みは 8 倍に描く(m → 絵)
      const K = 8;
      this.block.rotation.z = -Math.atan(r.theta * K);
      this.block.position.set(0, -r.w * K * U, 0.1);
      this.weight.position.set(v.e * U, 1.61, 0);
      const n = BASE.n;
      const at = (q: number) => Math.round(q * (n - 1));
      const per = n / BASE.B;
      this.zero.set([[-BASE.B, Y0, ZF], [BASE.B, Y0, ZF]]);
      this.press.set((q) => ({ x: r.x[at(q)] * U, y0: Y0, y: Y0 - r.R[at(q)] * per * KP, z: ZF }));
      this.pull.set((q) => ({ x: r.x[at(q)] * U, y0: Y0, y: Y0 - Math.min(0, r.bonded[at(q)]) * per * KP, z: ZF }));
      this.bonded.set(r.x.map((x, i) => [x * U, Y0 - r.bonded[i] * per * KP, ZF + 0.01]));
      {
        const [q, c] = [this.block.rotation.z, this.block.position.y];
        const top = (x: number): [number, number, number] => [x * Math.cos(q) - 2.2 * Math.sin(q), c + x * Math.sin(q) + 2.2 * Math.cos(q), 0.62];
        this.grab([0, 2.2, 0.62], [BASE.max * U, 2.2, 0.62], v.e / BASE.max, top(v.e * U));
        const n0 = top(v.e * U);
        this.at('N', n0[0], n0[1] + 0.75, 0.1);
      }
      this.at('max', 1.9, Y0 - r.max * KP, ZF);
      this.at('pull', -1.7, Y0 - 0.1, ZF);
      this.at('off', -BASE.B, 0.35, 1.2);
      this.fit(0, 0.2, 3.5, 3.25, { az: -8, el: 7, cz: 0.5 });
    } else {
      const r = ply(v.c);
      const k = r.q / r.need;
      const w = (x: number) => { const q = Math.min(x, LP - x) / LP; return (r.defl / 5.78) * 0.42 * (3 * q - 4 * q ** 3); };
      const map = bend(w, 0.02);
      const sl = (r.slip / 0.65) * 0.11;
      const paint = (mid: number) => (x: number, y: number) => {
        const t = 1 - Math.abs((2 * x) / LP - 1);
        return t * ((0.45 * k * y) / 0.15 + (0.9 * (1 - k) * (y - mid)) / 0.075);
      };
      const key = v.c.toFixed(1);
      const move = (d: number) => (x: number, y: number, z: number) => { const p = map(x, y, z); return [p[0] + (d * sl * (x - LP / 2)) / LP, p[1], p[2]] as [number, number, number]; };
      this.top.update(move(1), paint(0.075), key);
      this.low.update(move(-1), paint(-0.075), key);
      aim(this.load, [LP / 2, 1.1 - w(LP / 2), 0], [LP / 2, 0.17 - w(LP / 2), 0], 1.4);
      const len = (c: number) => (0.75 * c) / PLY.max;
      this.clamps.forEach(([a, b], i) => {
        const x = 0.42 + (i * (LP - 0.84)) / 7;
        aim(a, [x, 0.17 - w(x) + len(v.c), 0.1], [x, 0.17 - w(x), 0.1], 0.9);
        aim(b, [x, -0.17 - w(x) - len(v.c), 0.1], [x, -0.17 - w(x), 0.1], 0.9);
      });
      const gx = 0.42 + (6 * (LP - 0.84)) / 7;
      this.grab([gx, DOWN + 0.17 + len(PLY.max), 0.12], [gx, DOWN + 0.17, 0.12], 1 - v.c / PLY.max, [gx, DOWN + 0.17 - w(gx) + len(v.c), 0.12]);
      this.at('P', LP / 2, DOWN + 1.1 - w(LP / 2));
      this.at('slip', LP + 0.12, DOWN + 0.25);
      this.fit(LP / 2, DOWN + 0.2, 2.5, 1.05, { az: 12, el: 8 });
    }
  }
}

const SL = Array.from({ length: 81 }, (_, i) => [800 - i * 10, ply(800 - i * 10).defl] as [number, number]);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = footing(v.e);
    const hm = how(`いちばん大きい地面の力 ${f(r.max)} kN/m`, [
      ['押せる所だけで受ける', `浮いていない幅は ${f((1 - r.off) * BASE.B, 2)} m。重さ ${BASE.N} kN を、ここだけで受ける`],
      ['計算', `端のばねの力を、幅 1 m あたりに直して ${f(r.max)} kN/m`],
    ], `つないだままの計算では ${f(r.maxBonded)} kN/m です。`);
    const hp = how(`引っ張る力 ${f(r.pull)} kN/m`, [['つないだままの計算', `浮くはずの端を、地面が ${f(r.pull)} kN/m で引っ張っている`], ['実物', '置いただけの基礎は、引っ張れない。この力は出ない']]);
    return {
      done: v.e >= 0.7,
      grip: { label: '重りの位置', text: `真ん中から ${f(v.e, 2)} m。浮いた幅 ${f(r.off * 100)}%`, t: v.e / BASE.max, hintText: '端へ寄せる', onMove: (t: number) => set({ e: t * BASE.max }) },
      tags: (
        <>
          <Mark id="N" h={given(`重さ ${BASE.N} kN`, '基礎も含めた重さ。位置だけを動かす')} ask={ask} tone="dim" dy={-8}>{BASE.N} kN</Mark>
          <Mark id="max" h={hm} ask={ask} tone="comp" big dy={18} dx={-14}>{f(r.max)}</Mark>
          {r.off > 0.12 && <Label id="off" dx={-6} dy={-22}>浮いた</Label>}
          {r.pull > 12 && <Mark id="pull" h={hp} ask={ask} tone="yield" dy={16} dx={16}>つないだ計算: 引く {f(r.pull)}</Mark>}
        </>
      ),
    };
  }
  const r = ply(v.c);
  const hd = how(`たわみ ${f(r.defl, 1)} mm`, [
    ['滑らないとき', `高さ 300 mm の1本と同じ。${f(r.one, 1)} mm`],
    ['いま', `摩擦で伝えられるずれの力は、要る力の ${f((r.q / r.need) * 100)}%。たわみは ${f(r.ratio, 1)} 倍`],
  ]);
  const hc = how(`滑らないために要る締める力 ${f(r.clampNeed)} kN/m`, [
    ['要る、ずれの力', `3 × 荷重 100 ÷ (8 × 高さ 0.15) = ${f(r.need)} kN/m`],
    ['摩擦で割る', `${f(r.need)} ÷ ${PLY.mu} = ${f(r.clampNeed)} kN/m`],
  ]);
  return {
    done: v.c <= 40,
    grip: { vertical: true, label: '締める力', text: `${f(v.c)} kN/m、たわみ ${f(r.defl, 1)} mm`, t: 1 - v.c / PLY.max, hintText: '下へゆるめる', onMove: (t: number) => set({ c: t > 0.96 ? 0 : (1 - t) * PLY.max }) },
    tags: (
      <>
        <Mark id="P" h={given('荷重 100 kN', '真ん中に載せた荷重')} ask={ask} tone="dim" dy={-16}>100 kN</Mark>
        {r.slip > 0.05 && <Label id="slip" dy={-24} dx={-10}>滑った</Label>}
      </>
    ),
    graph: (
      <Graph
        label={`締める力 ${f(v.c)} で、たわみ ${f(r.defl, 1)} mm`}
        xMax={840}
        yMax={7}
        xTicks={[[0, '0'], [200, '200'], [400, '400'], [600, '600'], [800, '800']]}
        yTicks={[[0, '0'], [2, '2'], [4, '4'], [6, '6 mm']]}
        lines={[{ pts: [[0, r.one], [900, r.one]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...SL.filter(([c]) => c > v.c), [v.c, r.defl]], color: COL.comp }]}
        dots={[...(v.c < r.clampNeed ? [{ at: [r.clampNeed, r.one] as [number, number], color: COL.red, r: 5 }] : []), { at: [v.c, r.defl], color: COL.gold }]}
        marks={v.c < r.clampNeed ? [{ at: [r.clampNeed, r.one], dy: -34, dx: -40, right: true, node: <Num h={hc} ask={ask} tone="yield">滑り始め {f(r.clampNeed)}</Num> }] : []}
        yTitle={<Num h={hd} ask={ask} tone="comp">たわみ {f(r.defl, 1)} mm</Num>}
        xTitle={<Num h={given(`締める力 ${f(v.c)} kN/m`, 'つかんで決めた、梁の長さ 1 m あたりの締める力')} ask={ask}>締める力 {f(v.c)}</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'contact',
  make: (c) => new Show(c),
  init: V0,
  sides: ['none', 'top'],
  view,
  waysTitle: '触れている面は、扱いが3通りある',
  outLabel: '計算でしていること',
  ways: [
    { title: 'つないだまま(固着)', out: '離れも滑りもしない。いちばん硬く、計算は1回で済む', check: 'その面に、引っ張りの力が出ていないか。ずれの力が、摩擦で足りる大きさか' },
    { title: '離れるが、滑らない', out: '引っ張りになった所が離れる。何度か解き直して決まる', check: '離れた範囲の図があるか。残った所に集まった力を見たか' },
    { title: '離れて、滑る(摩擦)', out: '摩擦を超えると滑る。載せる順番でも答えが変わる', check: '摩擦の大きさの根拠。小さい値と大きい値の両方で解いたか。計算が収束しているか' },
  ],
  syms: syms({
    p: ['いちばん大きい地面の力', '幅 1 m あたり'],
    N: ['重さ', '100 kN'],
    B: ['基礎の幅', '2 m'],
    e: ['重さの位置', '真ん中からの距離'],
    q: ['要る、ずれの力', '重ねた面で、長さ 1 m あたりに伝える力'],
    P: ['荷重', '100 kN'],
    h: ['1枚の高さ', '150 mm'],
    m: ['摩擦の大きさ', '図では 0.4'],
    c: ['締める力', '長さ 1 m あたり'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>図1。重さの位置が幅の 6 分の 1 を超えると、反対の端が浮き始めます。浮いた後の、端の力です。</p>
      {eq(String.raw`${s('p', String.raw`p_{\max}`)}=\dfrac{2\,${s('N', 'N')}}{3\left(${s('B', 'B')}/2-${s('e', 'e')}\right)}\qquad\left(${s('e', 'e')}>\dfrac{${s('B', 'B')}}{6}\right)`)}
      <p>図2。1本の梁として働くために要るずれの力と、滑らない条件。</p>
      {eq(String.raw`${s('q', 'q')}=\dfrac{3\,${s('P', 'P')}}{8\,${s('h', 'h')}}\le ${s('m', String.raw`\mu`)}\,${s('c', 'c')}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 位置 0.6 m のとき、{BASE.n} 本のばねの計算は {f(footing(0.6).max)}、上の式は {f((2 * 100) / (3 * 0.4))} kN/m(差は、ばねを飛び飛びに置いた分)。</li>
        <li>図2: 締める力が 0 なら、2枚が別々に曲がり、たわみはちょうど 4 倍。滑らなければ、高さ 300 mm の1本の式と一致します。</li>
      </ul>
      <p className="font-bold">入れていないこと: 地面の強さ(押しつぶれ)、締めるボルトのまわりの力、滑った後の戻り。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['P. Wriggers『Computational Contact Mechanics』第2版(2006年)', '日本道路協会『道路橋示方書・同解説 IV 下部構造編』(基礎の浮き上がり)']} old={[['前の形の映像(9章)', 'ch-9-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
