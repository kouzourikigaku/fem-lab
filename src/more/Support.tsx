import { beamShape } from '../physics/check.ts';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { ES, HEAT, HEAT_FREE, PK, SPAN, endHold, heatStress } from './calc-shape.ts';
import { Area, Body, DARK, FRAME, Path, TopicShow, aim, bend, box, cyl, group, hBeam, man, mat } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  t: number;
  u: number;
}
const V0: V = { t: 0, u: 0 };
const L = SPAN;
/** 図の倍率: 曲げ 675 kN·m = 2.7、伸び 1 mm = 0.3 */
const KM = 2.7 / 675;
const KU = 0.3;
const BASE = 3.6;

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(L, 0.6, 0.3, 0.05, 0.04, 72));
  private load = arrow(C.load);
  private area = new Area(60, '#0b6fc2', 0.28);
  private zero = new Path(2, '#22304c');
  private posts = [0, 1].map((i) => box(0.45, 3, 0.7, FRAME, i ? L + 0.24 : -0.24, -0.35, 0));
  private bar = new Body(hBeam(1, 0.6, 0.3, 0.05, 0.04, 30));
  private wall = group(box(0.4, 2.4, 1.2, FRAME, 0.2, 0, 0), box(0.12, 2.0, 1.0, DARK, -0.04, 0, 0));
  private push = [arrow(C.back), arrow(C.back)];
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.85);
    this.area.addTo(this.fig(1));
    this.fig(1).add(this.beam.group, this.load, this.zero.obj, ...this.posts, man(-1.3, -1.85, 1.1));
    const left = this.wall.clone();
    left.scale.x = -1;
    const lamp = group(cyl(0.12, 1.7, mat('#e2e8f0'), 3, 1.75, -0.6), cyl(0.07, 1.1, mat('#e11d48', { emissive: '#e11d48', emissiveIntensity: 0.3 }), 3, 1.5, -0.5));
    this.fig(2).add(this.bar.group, this.wall, left, ...this.push, lamp);
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = endHold(v.t);
      const d = 0.09; // 8.3 mm → 0.75
      const w = (x: number) => d * 8.334 * ((1 - v.t) * beamShape('pin', Math.max(0, Math.min(1, x / L))) + v.t * beamShape('fix', Math.max(0, Math.min(1, x / L))));
      const m = (x: number) => (r.mid + r.end) * (1 - Math.abs((2 * x) / L - 1)) - r.end;
      this.beam.update(bend(w, 0.02), (x, y) => (0.9 * (m(x) / 675) * y) / 0.3, v.t.toFixed(3));
      aim(this.load, [L / 2, 1.75 - w(L / 2), 0], [L / 2, 0.36 - w(L / 2), 0], 1.5);
      this.zero.set([[-0.1, BASE, 0], [L + 0.1, BASE, 0]]);
      this.area.set((q) => ({ x: q * L, y0: BASE, y: BASE - m(q * L) * KM }));
      this.at('mid', L / 2, BASE - r.mid * KM);
      this.at('sum', L / 2, BASE + 1.0);
      this.at('end', 0, BASE + r.end * KM);
      this.at('P', L / 2, 0.75);
      this.grab([L, BASE, 0.05], [L, BASE + 337.5 * KM, 0.05], v.t);
      this.fit(L / 2, 1.75, 4.1, 3.75, { az: 10, el: 6 });
    } else {
      const X = L + v.u * KU;
      const st = heatStress(v.u);
      this.bar.update((x, y, z) => [x * X, y, z], () => (0.8 * st) / 73.8, v.u.toFixed(3));
      this.wall.position.x = X + 0.1;
      this.push.forEach((a, i) => {
        const len = (1.4 * st) / 73.8;
        if (i) aim(a, [X + 0.65 + len, 0, 0.3], [X + 0.6, 0, 0.3], 1.8);
        else aim(a, [-0.65 - len, 0, 0.3], [-0.6, 0, 0.3], 1.8);
      });
      this.grab([L + 0.1, 0.9, 0.62], [L + 0.1 + HEAT_FREE * KU, 0.9, 0.62], v.u / HEAT_FREE);
      this.at('heat', 3, 2.75, -0.5);
      this.at('st', 3, -0.55, 0.3);
      this.fit(L / 2 + 0.2, 0.55, 4.7, 2.2, { az: 14, el: 10 });
    }
  }
}

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = endHold(v.t);
    const he = how(`端の曲げ ${f(r.end)} kN·m`, [
      ['回らない(固定)とき', `${PK} × ${L} ÷ 8 = 338 kN·m`],
      ['いま', `固定の ${f(v.t * 100)}% を支えている = ${f(r.end)} kN·m`],
    ], '端をどれだけ止められるかは、接合の形と、相手の柱や基礎の硬さで決まります。');
    const hm = how(`真ん中の曲げ ${f(r.mid)} kN·m`, [['合計', `${PK} × ${L} ÷ 4 = 675 kN·m(端と真ん中の合計は、つり合いで決まる)`], ['残り', `675 − 端 ${f(r.end)} = ${f(r.mid)} kN·m`]]);
    return {
      done: v.t >= 0.97,
      grip: { vertical: true, label: '端の曲げ', text: `端 ${f(r.end)}、真ん中 ${f(r.mid)} kN·m`, t: v.t, hintText: 'つかんで上げる', onMove: (t: number) => set({ t }) },
      tags: (
        <>
          <Mark id="mid" h={hm} ask={ask} tone="comp" big dy={24}>真ん中 {f(r.mid)}</Mark>
          <Mark id="end" h={he} ask={ask} tone="tens" big dy={-24} dx={20}>端 {f(r.end)}</Mark>
          <Mark id="sum" h={how('合計 675 kN·m', [['つり合い', `荷重 ${PK} × 長さ ${L} ÷ 4 = 675。端をどう止めても変わらない`]])} ask={ask} tone="ink">合計 675 kN·m</Mark>
          <Mark id="P" h={given('荷重 450 kN', '真ん中に載せた荷重')} ask={ask} tone="dim" dx={52}>450 kN</Mark>
        </>
      ),
    };
  }
  const st = heatStress(v.u);
  const h = how(`押す応力 ${f(st)} N/mm²`, [
    ['伸びたい量', `${f(HEAT.a * 1e6)} × 10⁻⁶ × ${HEAT.dT}℃ × ${f(HEAT.L)} mm = ${f(HEAT_FREE, 2)} mm`],
    ['止められた量', `${f(HEAT_FREE, 2)} − 動けた ${f(v.u, 2)} = ${f(HEAT_FREE - v.u, 2)} mm`],
    ['応力', `硬さ ${f(ES)} × ${f(HEAT_FREE - v.u, 2)} ÷ ${f(HEAT.L)} = ${f(st)} N/mm²`],
  ]);
  return {
    done: v.u >= HEAT_FREE * 0.98,
    grip: { label: '右の端の動き', text: `${f(v.u, 1)} mm 動けて、応力 ${f(st)}`, t: v.u / HEAT_FREE, hintText: '右へ動かす', onMove: (t: number) => set({ u: (t > 0.95 ? 1 : t) * HEAT_FREE }) },
    tags: (
      <>
        <Mark id="heat" h={given('+30℃', '取り付けたときからの、温度の上がり')} ask={ask} tone="tens">+30℃</Mark>
        <Mark id="st" h={h} ask={ask} tone="comp" big>{f(st)} N/mm²</Mark>
      </>
    ),
    graph: (
      <Graph
        label={`${f(v.u, 1)} mm 動けて、応力 ${f(st)}`}
        xMax={2.3}
        yMax={82}
        xTicks={[[0, '0'], [0.5, '0.5'], [1, '1.0'], [2, '2.0 mm']]}
        yTicks={[[0, '0'], [25, '25'], [50, '50'], [75, '75']]}
        lines={[{ pts: [[0, 73.8], [v.u, st]], color: COL.comp }]}
        dots={[{ at: [v.u, st], color: COL.gold }]}
        yTitle={<Num h={h} ask={ask} tone="comp">押す応力 {f(st)}</Num>}
        xTitle={<Num h={given(`動けた量 ${f(v.u, 2)} mm`, 'つかんで動かした、右の端の動き')} ask={ask}>動き {f(v.u, 1)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'support',
  make: (c) => new Show(c),
  init: V0,
  sides: ['none', 'top'],
  view,
  waysTitle: '支えと接合は、図面と模型を並べて見る',
  outLabel: '模型での意味',
  ways: [
    { title: '「ピン」(回れる)', out: '端の曲げは 0。真ん中の曲げとたわみが大きく出る', check: '実物が回れなければ、端に出る曲げを見落とす。端の溶接やボルトを、別に確かめたか' },
    { title: '「固定」(回れない)', out: '端の曲げが大きく、真ん中とたわみは小さく出る', check: '相手の柱や基礎も回らないか。上下のフランジまで、つながっているか' },
    { title: '「ばね」(少し回る)', out: '硬さで決まる、ピンと固定の間', check: 'ばねの硬さの根拠。半分・2倍にしても、結論が変わらないか' },
  ],
  syms: syms({
    Me: ['端の曲げ', '支えの所で、梁を回すまいとする力'],
    Mm: ['真ん中の曲げ', '荷重の下の曲げ'],
    P: ['荷重', '真ん中の 450 kN'],
    L: ['長さ', '6 m'],
    s: ['押す応力', '伸びを止められて出る応力'],
    E: ['硬さ(ヤング率)', `鋼は ${f(ES)} N/mm²`],
    a: ['伸びやすさ(線膨張係数)', '1℃ で伸びる割合。鋼は 12 × 10⁻⁶'],
    T: ['温度の変化', '図では 30℃'],
    u: ['動けた量', '図でつかんだ、右の端の動き'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>端と真ん中の曲げの合計は、つり合いだけで決まります。支えの硬さは、分け方だけを変えます。</p>
      {eq(String.raw`${s('Me', 'M_e')}+${s('Mm', 'M_m')}=\dfrac{${s('P', 'P')}\,${s('L', 'L')}}{4}`)}
      <p>伸びを止めたときの応力。長さが打ち消し合うので、全部止めれば、短い梁でも同じ大きさです。</p>
      {eq(String.raw`${s('s', String.raw`\sigma`)}=${s('E', 'E')}\left(${s('a', String.raw`\alpha`)}\,${s('T', String.raw`\Delta T`)}-\dfrac{${s('u', 'u')}}{${s('L', 'L')}}\right)`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 端に回転のばねを付けた梁を解いた値と、同じになります(ばねの硬さ 0 でピン、無限大で固定)。</li>
        <li>図2: 押す力は {f((st0() * 18720) / 1000)} kN にもなります(断面積 18,720 mm²)。</li>
      </ul>
      <p className="font-bold">入れていないこと: 左右で違う支え、支えの沈下、押されて座屈すること。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['日本道路協会『道路橋示方書・同解説 I 共通編』(温度の影響)', 'S. P. Timoshenko『Strength of Materials』']} old={[['前の形の映像(4章)', 'ch-4-1']]} />],
  ],
};
function st0() {
  return heatStress(0);
}
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
