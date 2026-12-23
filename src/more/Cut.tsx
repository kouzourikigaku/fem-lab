import * as THREE from 'three';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { CUT, GROUND, MIRROR, deflOf, mirror, read, settle, strip } from './calc-shape.ts';
import { Area, Body, DARK, FRAME, Path, SOIL, TopicShow, aim, bend, box, group, hBeam, man, mat, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  L: number;
  top: number;
  a: number;
}
const V0: V = { L: 3, top: 3, a: 3 };
const LM = 20;
const X = 60; // 沈下の誇張
const soil = new THREE.Color(SOIL);
const sunk = new THREE.Color('#3b82c4');
const KM = 1.9 / 150;
const BASE = 3.3;

class Show extends TopicShow<V> {
  private ground = new Body([{ x: [0, 1], y: [-GROUND.H, 0], z: [-2, 2], n: [40, 10, 1], g: [2, 1, 0] }], { color: SOIL, rough: 0.95, lineOpacity: 0.28 });
  private house = group(box(GROUND.b, 3, 3.2, '#dbe3ee', GROUND.b / 2, 1.5, 0), box(GROUND.b, 0.3, 3.4, DARK, GROUND.b / 2, 0.02, 0), ...[0.7, 1.7].map((y) => box(1.2, 0.5, 0.02, '#7d8ea8', 1, y + 0.1, 1.61)));
  private cut = box(0.05, GROUND.H + 1.2, 4.3, mat('#7dd3fc', { transparent: true, opacity: 0.45, depthWrite: false }));
  private half = new Body(hBeam(3, 0.5, 0.28, 0.05, 0.04, 40));
  private ghost = new Body(hBeam(3, 0.5, 0.28, 0.05, 0.04, 40), { opacity: 0.35, lineOpacity: 0.2 });
  private loads = [arrow(C.load), arrow('#94a3b8')];
  private glass = box(0.04, 5.6, 1.6, mat('#c4b5fd', { transparent: true, opacity: 0.35, depthWrite: false }), 3, 1.6, 0);
  private mHalf = new Area(60, '#0b6fc2', 0.25);
  private mReal = new Path(3, '#e11d48', true);
  private zero = new Path(2, '#22304c');
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.fig(1).add(this.ground.group, this.house, this.cut, box(24, 0.6, 5, '#7f8794', 11, -GROUND.H - 0.35, 0), man(3.1, 0, 1.2));
    this.mHalf.addTo(this.fig(2));
    const a = support('pin', 0.5, 0.45);
    const b = support('roll', 0.5, 0.45);
    a.position.set(0.1, -0.26, 0);
    b.position.set(5.9, -0.26, 0);
    this.fig(2).add(this.half.group, this.ghost.group, ...this.loads, this.glass, this.mReal.obj, this.zero.obj, a, b, box(9, 0.2, 2, FRAME, 3, -0.95, 0));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = strip(v.L);
      const top = r.disp(0, GROUND.ny)[1];
      const at = (x: number, y: number) => {
        const i = Math.max(0, x * r.nx);
        const j = Math.max(0, ((y + GROUND.H) / GROUND.H) * r.ny);
        const [i0, j0] = [Math.min(r.nx - 1, Math.floor(i)), Math.min(r.ny - 1, Math.floor(j))];
        const [p, q] = [i - i0, j - j0];
        const g = (a: number, b: number, k: 0 | 1) => r.disp(a, b)[k];
        return ([0, 1] as const).map((k) => (g(i0, j0, k) * (1 - p) + g(i0 + 1, j0, k) * p) * (1 - q) + (g(i0, j0 + 1, k) * (1 - p) + g(i0 + 1, j0 + 1, k) * p) * q);
      };
      const col = new THREE.Color();
      this.ground.update(
        (x, y, z) => {
          const [ux, uy] = at(x, y);
          return [x * v.L + ux * X, y + uy * X, z];
        },
        (x, y) => col.copy(soil).lerp(sunk, Math.min(1, Math.max(0, at(x, y)[1] / top)) * 0.75),
        String(v.L),
      );
      this.house.position.y = top * X;
      this.cut.position.set(v.L + 0.05, -GROUND.H / 2, 0);
      this.grab([CUT.min, -4, 2.1], [LM, -4, 2.1], (v.L - CUT.min) / (LM - CUT.min));
      this.at('s', 1, 3.1 + top * X, 1.6);
      this.at('H', 0, -GROUND.H / 2, 2);
      this.fit(10, -3.4, 11.4, 7.9, { az: 12, el: 10 });
    } else {
      const m = mirror(v.a);
      const L = MIRROR.L;
      const shape = deflOf((x) => m.half(x * L));
      const w = (x: number) => (read(shape, x / L) / 12.5) * 0.7;
      const map = bend(w, 0.02);
      const paint = (x: number, y: number) => (0.8 * (m.half(x) / 150) * y) / 0.25;
      this.half.update(map, paint, v.a.toFixed(3));
      this.ghost.update((x, y, z) => map(x + 3, y, z), (x, y) => paint(x + 3, y), v.a.toFixed(3));
      const y0 = 0.3 - w(v.a);
      aim(this.loads[0], [v.a, y0 + 1.4, 0], [v.a, y0, 0], 1.5);
      aim(this.loads[1], [L - v.a, y0 + 1.4, 0], [L - v.a, y0, 0], 1.5);
      this.zero.set([[0, BASE, 0], [L, BASE, 0]]);
      this.mHalf.set((q) => ({ x: q * L, y0: BASE, y: BASE + m.half(q * L) * KM }));
      this.mReal.set([[0, BASE, 0.02], [v.a, BASE + m.maxReal * KM, 0.02], [L, BASE, 0.02]]);
      this.grab([3, y0 + 1.4, 0.1], [0.9, y0 + 1.4, 0.1], (3 - v.a) / 2.1);
      this.at('real', v.a, BASE + m.maxReal * KM);
      this.at('half', Math.max(v.a, 3), BASE + m.maxHalf * KM * 0.5);
      this.at('mir', 4.6, 1.75);
      this.at('cut', 3, -0.75, 0.5);
      this.fit(3, 2.1, 3.7, 3.4, { az: 10, el: 7 });
    }
  }
}

const LAST = settle(CUT.max);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const d = settle(v.L);
    const h = how(`沈下 ${f(d, 1)} mm`, [
      ['解いた範囲', `真ん中から右へ ${v.L} m、深さ ${GROUND.H} m を ${v.L * 2} × ${GROUND.ny} 個の要素に切る`],
      ['結果', `建物の真ん中の下がり ${f(d, 1)} mm。40 m まで広げた値 ${f(LAST, 1)} mm との差 ${f((d / LAST - 1) * 100)}%`],
    ], '本物の有限要素の計算を、切り口を動かすたびに解いています。');
    const pts = Array.from({ length: v.top - CUT.min + 1 }, (_, i) => [CUT.min + i, settle(CUT.min + i)] as [number, number]);
    return {
      done: v.L >= 12,
      grip: { label: '切り口までの距離', text: `${v.L} m、沈下 ${f(d, 1)} mm`, t: (v.L - CUT.min) / (LM - CUT.min), hintText: '遠くへ動かす', onStep: (k: number) => { const L = Math.max(CUT.min, Math.min(LM, v.L + k)); set({ L, top: Math.max(v.top, L) }); }, onMove: (t: number) => { const L = Math.round(CUT.min + t * (LM - CUT.min)); set({ L, top: Math.max(v.top, L) }); } },
      tags: (
        <>
          <Mark id="s" h={h} ask={ask} tone="comp" big dy={-10}>{f(d, 1)} mm</Mark>
          <Mark id="H" h={given(`地盤の厚さ ${GROUND.H} m`, '底は硬い層で、動かない')} ask={ask} tone="dim" dx={40}>{GROUND.H} m</Mark>
        </>
      ),
      graph: (
        <Graph
          label={`切り口まで ${v.L} m で、沈下 ${f(d, 1)} mm`}
          xMax={21}
          yMin={12}
          yMax={20}
          xTicks={[[5, '5'], [10, '10'], [15, '15'], [20, '20 m']]}
          yTicks={[[12, '12'], [14, '14'], [16, '16'], [18, '18']]}
          lines={[{ pts: [[0, LAST], [30, LAST]], color: COL.gold, dash: '7 5', width: 2 }, { pts, color: COL.comp }]}
          dots={[{ at: [v.L, d], color: COL.gold }]}
          marks={[{ at: [21, LAST], dy: 5, right: true, node: <Tag>十分に広いとき</Tag> }]}
          yTitle={<Num h={h} ask={ask} tone="comp">沈下 {f(d, 1)} mm</Num>}
          xTitle={<Num h={given(`切り口まで ${v.L} m`, 'つかんで決めた、模型の広さ')} ask={ask}>切り口 {v.L} m</Num>}
        />
      ),
    };
  }
  const m = mirror(v.a);
  const hr = how(`実物の曲げ ${f(m.maxReal)} kN·m`, [['荷重は1つ', `${MIRROR.P} kN が、左から ${f(v.a, 1)} m`], ['計算', `${MIRROR.P} × ${f(v.a, 1)} × ${f(6 - v.a, 1)} ÷ 6 = ${f(m.maxReal)} kN·m`]]);
  const hh = how(`半分の模型の曲げ ${f(m.maxHalf)} kN·m`, [['鏡に映した荷重', `50 kN が2つ。左から ${f(v.a, 1)} m と ${f(6 - v.a, 1)} m`], ['計算', `50 × ${f(v.a, 1)} = ${f(m.maxHalf)} kN·m`]]);
  const off = v.a < 2.95;
  return {
    done: v.a <= 1.25,
    grip: { label: '荷重の位置', text: `左から ${f(v.a, 1)} m。実物 ${f(m.maxReal)}、半分の模型 ${f(m.maxHalf)}`, t: (3 - v.a) / 2.1, hintText: '左へ動かす', onMove: (t: number) => set({ a: 3 - 2.1 * t }) },
    tags: (
      <>
        <Mark id="real" h={hr} ask={ask} tone="yield" big dy={-26} dx={off ? -10 : -70}>実物 {f(m.maxReal)}</Mark>
        <Mark id="half" h={hh} ask={ask} tone="comp" big dy={off ? 0 : -8} dx={off ? 44 : 40}>半分の模型 {f(m.maxHalf)}</Mark>
        {off && <Label id="mir" dx={20}>鏡に映った荷重</Label>}
        <Label id="cut" dy={8}>切った面(対称とした)</Label>
      </>
    ),
  };
}

const def: Def<V> = {
  id: 'cut',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'none'],
  view,
  waysTitle: '切った面には、必ず約束がある',
  outLabel: '約束していること',
  ways: [
    { title: '地盤を途中で切った', out: '切った面は、横へ動かない(または、まったく動かない)', check: '範囲を広げた計算と比べて、答えが変わらないことを示しているか。地震では、波がはね返る' },
    { title: '左右の半分だけを解いた', out: '形も支えも荷重も、左右で同じ', check: '片側だけの荷重・風・地震を、半分の模型で解いていないか' },
    { title: '一部分だけを詳しく解いた', out: '切った面の動きや力は、全体の計算から受け取る', check: '受け取った面が、見たい所から離れているか。全体の計算と、力の合計が合うか' },
  ],
  syms: syms({
    r: ['実物の曲げ', '荷重 1 つを、左から a に載せたときの最大の曲げ'],
    h: ['半分の模型の曲げ', '半分の荷重が、左右に 1 つずつ載ったときの最大の曲げ'],
    P: ['荷重', '図では 100 kN'],
    a: ['荷重の位置', '左の支えからの距離'],
    L: ['長さ', '6 m'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>図2 の曲げの最大。荷重が真ん中(a = L/2)のときだけ、同じになります。</p>
      {eq(String.raw`${s('r', String.raw`M_{1}`)}=\dfrac{${s('P', 'P')}\,${s('a', 'a')}\,(${s('L', 'L')}-${s('a', 'a')})}{${s('L', 'L')}}\qquad ${s('h', String.raw`M_{2}`)}=\dfrac{${s('P', 'P')}}{2}\,${s('a', 'a')}`)}
    </>],
    ['揺れや座屈は、半分にしにくい', <>
      <p>形と荷重が左右同じでも、揺れ方や座屈の形は、左右で逆向きになることがあります。</p>
      <p className="font-bold">半分の模型では、左右で逆向きの形が出てきません。固有値を求めるときは、全体で解くか、切った面の約束を変えてもう一度解きます。</p>
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 切り口 3 m では {f((settle(3) / LAST - 1) * 100)}% 大きく、10 m で {f(Math.abs(settle(10) / LAST - 1) * 100, 1)}% の差、20 m で {f(Math.abs(settle(20) / LAST - 1) * 100, 1)}% の差。</li>
        <li>4つの積分点の四角い要素(0.5 m × 1 m)、奥行きに伸びない断面として解きました。硬さ 30 N/mm²、ポアソン比 0.3、建物の重さ 100 kN/m²、幅 4 m。</li>
      </ul>
      <p className="font-bold">入れていないこと: 土の降伏、地下水、建物の硬さ。必要な広さは、地盤の厚さや荷重の幅で変わります。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['D. M. Potts, L. Zdravković『Finite Element Analysis in Geotechnical Engineering: Application』(2001年)', '地盤工学会『地盤技術者のための FEM シリーズ』']} old={[['前の形の映像(4章)', 'ch-4-5']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
