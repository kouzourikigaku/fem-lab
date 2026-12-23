import { beamShape } from '../physics/check.ts';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { HAND, WOOD, react, section, wood } from './calc-fem.ts';
import { deflOf, read } from './calc-shape.ts';
import { Body, TopicShow, aim, bend, box, hBeam, man, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  a: number;
  x: number;
  h: number;
}
const V0: V = { a: 1.2, x: 1, h: WOOD.h0 };
const L = HAND.L;
const [A0, A1] = [0.4, 5.6];
const [X0, X1] = [0.4, 5.6];
const GAP = 1.2;
const KH = 3 / 1000; // 高さは 3 倍

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(L, 0.6, 0.3, 0.05, 0.04, 72));
  private load = arrow(C.load);
  private up = [arrow(C.back), arrow(C.back)];
  private left = new Body(hBeam(1, 0.6, 0.3, 0.05, 0.04, 30));
  private right = new Body(hBeam(1, 0.6, 0.3, 0.05, 0.04, 30));
  private p2 = arrow(C.load);
  private r2 = [arrow(C.back), arrow(C.back)];
  private cut = Array.from({ length: 6 }, (_, i) => arrow(i < 4 ? COL.comp : COL.tens));
  private wood = new Body([{ x: [0, L], y: [0, 1], z: [-0.3, 0.3], n: [48, 6, 1] }], { color: '#c79a5b', rough: 0.9, lineOpacity: 0.25 });
  private ghost = new Body([{ x: [0, L], y: [0, 1], z: [-0.3, 0.3], n: [48, 1, 1] }], { opacity: 0.12, lineOpacity: 0.35, line: '#6d28d9' });
  private p3 = arrow(C.load);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.05);
    const sup = (x: number, k: 'pin' | 'roll', y = -0.32) => {
      const q = support(k, 0.5, 0.5);
      q.position.set(x, y, 0);
      return q;
    };
    this.fig(1).add(this.beam.group, this.load, ...this.up, sup(0.1, 'pin'), sup(L - 0.1, 'roll'), man(-1.2, -1.05, 0.8));
    this.fig(2).add(this.left.group, this.right.group, this.p2, ...this.r2, ...this.cut);
    this.fig(3).add(this.wood.group, this.ghost.group, this.p3, sup(0.1, 'pin', -0.4), sup(L - 0.1, 'roll', -0.4), box(L + 1, 0.06, 1.4, '#cbd5e3', L / 2, -1.02));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = react(v.a);
      const y = deflOf((q) => (q * L < v.a ? r.A * q * L : r.B * (L - q * L)));
      const w = (x: number) => (read(y, x / L) / 56.25) * 0.5;
      this.beam.update(bend(w, 0.03), (x, q) => (0.9 * ((x < v.a ? r.A * x : r.B * (L - x)) / 675) * q) / 0.3, v.a.toFixed(3));
      const y0 = 0.34 - w(v.a);
      aim(this.load, [v.a, y0 + 1.5, 0], [v.a, y0, 0], 1.8);
      const k = 1.5 / HAND.P;
      this.up.forEach((g, i) => {
        const x = i ? L + 0.45 : -0.45;
        const R = i ? r.B : r.A;
        aim(g, [x, -0.7, 0.2], [x, -0.7 + R * k, 0.2], 1.8);
      });
      this.grab([A0, 1.84, 0.1], [A1, 1.84, 0.1], (v.a - A0) / (A1 - A0), [v.a, y0 + 1.5, 0.1]);
      this.at('A', -0.45, -0.7 + r.A * k, 0.2);
      this.at('B', L + 0.45, -0.7 + r.B * k, 0.2);
      this.at('P', v.a, y0 + 0.75);
      this.at('sum', L / 2, 2.75);
      this.fit(L / 2, 0.85, 4.35, 2.15, { az: 10, el: 7 });
    } else if (fig === 2) {
      const r = section(v.x);
      const m = (x: number) => (0.9 * section(x).M) / 675;
      const g = GAP / 2;
      const key = v.x.toFixed(3);
      this.left.update((x, y, z) => [x * v.x - g, y, z], (x, y) => (m(x * v.x) * y) / 0.3, key);
      this.right.update((x, y, z) => [v.x + x * (L - v.x) + g, y, z], (x, y) => (m(v.x + x * (L - v.x)) * y) / 0.3, key);
      const pl = v.x > L / 2 ? L / 2 - g : L / 2 + g;
      aim(this.p2, [pl, 1.55, 0], [pl, 0.33, 0], 1.6);
      aim(this.r2[0], [0.1 - g, -1.05, 0], [0.1 - g, -0.32, 0], 1.6);
      aim(this.r2[1], [L - 0.1 + g, -1.05, 0], [L - 0.1 + g, -0.32, 0], 1.6);
      // 切り口の力: 上が押す・下が引く(曲げ)、縦(せん断)。左右の切り口で逆向き
      const len = 0.1 + (0.4 * r.M) / 675;
      const [xl, xr] = [v.x - g, v.x + g];
      aim(this.cut[0], [xl + len, 0.24, 0.24], [xl, 0.24, 0.24], 1.1);
      aim(this.cut[1], [xl, -0.24, 0.24], [xl + len, -0.24, 0.24], 1.1);
      aim(this.cut[2], [xr - len, 0.24, -0.24], [xr, 0.24, -0.24], 1.1);
      aim(this.cut[3], [xr, -0.24, -0.24], [xr - len, -0.24, -0.24], 1.1);
      const d = Math.sign(r.V) * 0.3;
      aim(this.cut[4], [xl + 0.1, d, 0.1], [xl + 0.1, -d, 0.1], 1.2);
      aim(this.cut[5], [xr - 0.1, -d, 0.1], [xr - 0.1, d, 0.1], 1.2);
      this.grab([X0, 0.62, 0.2], [X1, 0.62, 0.2], (v.x - X0) / (X1 - X0));
      this.at('M', v.x, -0.7, 0.2);
      this.at('P', pl, 1.55);
      this.fit(L / 2, 0.2, 4.1, 1.4, { az: 8, el: 7 });
    } else {
      const q = wood(v.h);
      const w = (x: number) => (q.defl / 1000) * 20 * beamShape('pin', Math.max(0, Math.min(1, x / L)));
      const map = bend(w, 0.03);
      const H = v.h * KH;
      const y0 = -0.4;
      this.wood.update((x, y, z) => { const p = map(x, (y - 0.5) * H, z); return [p[0], p[1] + y0 + H / 2, p[2]]; }, undefined, v.h.toFixed(1));
      this.ghost.update((x, y, z) => [x, y0 + y * WOOD.h0 * KH, z], undefined, 'g');
      const top = y0 + H - w(L / 2);
      aim(this.p3, [L / 2, top + 1.0, 0], [L / 2, top + 0.02, 0], 1.7);
      this.grab([L * 0.75, y0 + WOOD.h0 * KH, 0.33], [L * 0.75, y0 + 2 * WOOD.h0 * KH, 0.33], (v.h - WOOD.h0) / WOOD.h0, [L * 0.75, y0 + H - w(L * 0.75), 0.33]);
      this.at('P', L / 2, top + 0.7);
      this.at('d', L / 2, y0 - w(L / 2), 0.3);
      this.fit(L / 2, 0.75, 3.7, 1.85, { az: 10, el: 7 });
    }
  }
}

const XS = Array.from({ length: 61 }, (_, i) => i / 10);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = react(v.a);
    const hr = (k: 'A' | 'B') => how(`${k === 'A' ? '左' : '右'}の反力 ${f(r[k])} kN`, [['回る力のつり合い', `反対の支えのまわりで考える。${HAND.P} × ${f(k === 'A' ? L - v.a : v.a, 1)} ÷ ${L} = ${f(r[k])} kN`]]);
    return {
      done: v.a >= 4.8,
      grip: { label: '荷重の位置', text: `左から ${f(v.a, 1)} m。反力 ${f(r.A)} と ${f(r.B)}`, t: (v.a - A0) / (A1 - A0), hintText: '右へ動かす', onMove: (t: number) => set({ a: A0 + t * (A1 - A0) }) },
      tags: (
        <>
          <Mark id="A" h={hr('A')} ask={ask} tone="comp" big dy={-20}>{f(r.A)}</Mark>
          <Mark id="B" h={hr('B')} ask={ask} tone="comp" big dy={-20}>{f(r.B)}</Mark>
          <Mark id="P" h={given(`荷重 ${HAND.P} kN`, '大きさは変えず、位置だけを動かす')} ask={ask} tone="dim" dx={v.a > 3 ? -54 : 54}>{HAND.P} kN</Mark>
          <Mark id="sum" h={how('反力の合計 450 kN', [['上下のつり合い', `${f(r.A)} + ${f(r.B)} = ${HAND.P} kN。荷重と同じ`]])} ask={ask} tone="ink" big>{f(r.A)} + {f(r.B)} = {HAND.P} kN</Mark>
        </>
      ),
    };
  }
  if (fig === 2) {
    const r = section(v.x);
    const hm = how(`曲げ ${f(r.M)} kN·m`, [
      ['左の側だけで考える', v.x < 3 ? `反力 225 が、切り口から ${f(v.x, 1)} m 離れている` : `反力 225 × ${f(v.x, 1)} から、荷重 450 × ${f(v.x - 3, 1)} を引く`],
      ['計算', v.x < 3 ? `225 × ${f(v.x, 1)} = ${f(r.M)} kN·m` : `${f(225 * v.x)} − ${f(450 * (v.x - 3))} = ${f(r.M)} kN·m`],
    ]);
    const hv = how(`せん断 ${f(r.V)} kN`, [['左の側だけで考える', v.x < 3 ? '反力 225 とつり合う力 225 kN' : '反力 225 − 荷重 450 = −225 kN。向きが逆になる']]);
    return {
      done: v.x >= 4.6,
      grip: { label: '切る位置', text: `左から ${f(v.x, 1)} m。曲げ ${f(r.M)}、せん断 ${f(r.V)}`, t: (v.x - X0) / (X1 - X0), hintText: '切り口を動かす', onMove: (t: number) => set({ x: X0 + t * (X1 - X0) }) },
      tags: <Mark id="P" h={given('荷重 450 kN', '真ん中の荷重')} ask={ask} tone="dim" dx={52} dy={14}>450 kN</Mark>,
      graph: (
        <Graph
          label={`左から ${f(v.x, 1)} m で、曲げ ${f(r.M)}、せん断 ${f(r.V)}`}
          xMax={6.2}
          yMin={-330}
          yMax={760}
          xTicks={[[0, '0'], [3, '3'], [6, '6 m']]}
          yTicks={[[-300, '−300'], [0, '0'], [300, '300'], [600, '600']]}
          lines={[
            { pts: [...XS.filter((x) => x < v.x).map((x) => [x, section(x).M] as [number, number]), [v.x, r.M]], color: COL.comp },
            { pts: [[0, 225], [Math.min(3, v.x), 225], ...(v.x > 3 ? [[3, -225], [v.x, -225]] as [number, number][] : [])], color: COL.tens },
          ]}
          dots={[{ at: [v.x, r.M], color: COL.comp }, { at: [v.x, r.V], color: COL.tens }]}
          yTitle={<Num h={hm} ask={ask} tone="comp">曲げ {f(r.M)} kN·m</Num>}
          xTitle={<Num h={hv} ask={ask} tone="tens">せん断 {f(r.V)} kN</Num>}
        />
      ),
    };
  }
  const q = wood(v.h);
  const q0 = wood(WOOD.h0);
  const hs = how(`応力 ${f(q.stress, 1)} N/mm²`, [['曲げ', '20 × 6 ÷ 4 = 30 kN·m'], ['応力', `6 × 曲げ ÷ (幅 200 × 高さ ${f(v.h)}²) = ${f(q.stress, 1)} N/mm²。高さの2乗に反比例`]]);
  const hd = how(`たわみ ${f(q.defl, 1)} mm`, [['曲がりにくさ', `幅 200 × 高さ ${f(v.h)}³ ÷ 12`], ['たわみ', `荷重 × 長さ³ ÷ (48 × 硬さ × 曲がりにくさ) = ${f(q.defl, 1)} mm。高さの3乗に反比例`]]);
  const hs2 = XS.map((x) => 300 + x * 50).filter((h) => h < v.h);
  return {
    done: v.h >= 588,
    grip: { vertical: true, label: '梁の高さ', text: `${f(v.h)} mm。応力 ${f(q.stress, 1)}、たわみ ${f(q.defl, 1)} mm`, t: (v.h - WOOD.h0) / WOOD.h0, hintText: '高くする', onMove: (t: number) => set({ h: WOOD.h0 * (1 + t) }) },
    tags: (
      <>
        <Mark id="P" h={given('荷重 20 kN', '真ん中に載せた荷重')} ask={ask} tone="dim" dx={48}>20 kN</Mark>
        <Mark id="d" h={hd} ask={ask} tone="comp" big dy={-16}>{f(q.defl, 1)} mm</Mark>
      </>
    ),
    graph: (
      <Graph
        label={`高さ ${f(v.h)} mm で、応力 ${f((q.stress / q0.stress) * 100)}%、たわみ ${f((q.defl / q0.defl) * 100)}%`}
        xMin={290}
        xMax={615}
        yMax={118}
        xTicks={[[300, '300'], [400, '400'], [500, '500'], [600, '600 mm']]}
        yTicks={[[0, '0'], [50, '50'], [100, '100%']]}
        lines={[
          { pts: [...hs2.map((h) => [h, (wood(h).stress / q0.stress) * 100] as [number, number]), [v.h, (q.stress / q0.stress) * 100]], color: COL.tens },
          { pts: [...hs2.map((h) => [h, (wood(h).defl / q0.defl) * 100] as [number, number]), [v.h, (q.defl / q0.defl) * 100]], color: COL.comp },
        ]}
        dots={[{ at: [v.h, (q.stress / q0.stress) * 100], color: COL.tens }, { at: [v.h, (q.defl / q0.defl) * 100], color: COL.comp }]}
        marks={[{ at: [615, 100], dy: -8, right: true, node: <Tag>はじめとの比</Tag> }]}
        yTitle={<Num h={hs} ask={ask} tone="tens">応力 {f(q.stress, 1)} N/mm²</Num>}
        xTitle={<Num h={hd} ask={ask} tone="comp">たわみ {f(q.defl, 1)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'base',
  make: (c) => new Show(c),
  init: V0,
  sides: ['none', 'top', 'top'],
  view,
  waysTitle: '手計算と比べる順番',
  outLabel: '分かること',
  ways: [
    { title: '1. 反力の合計', out: '荷重の入れ忘れ、単位の間違い、支えの付け忘れ', check: '上下・左右・前後の3つの向きで、荷重の合計と合うか。差は 1% より十分に小さいはず' },
    { title: '2. 切った面の力', out: '力の流れ、支えの種類、荷重の位置の間違い', check: '梁に見立てた手計算の曲げと、だいたい合うか。1〜2割ずれたら、理由を言えるか' },
    { title: '3. 応力とたわみ', out: '断面の寸法、材料の硬さ、要素の癖', check: '応力は合うのに、たわみだけが違わないか。違えば、硬さか支えを疑う' },
  ],
  syms: syms({
    A: ['左の反力', '左の支えが押し上げる力'],
    B: ['右の反力', '右の支えが押し上げる力'],
    P: ['荷重', '梁に載せた力'],
    a: ['荷重の位置', '左の支えからの距離'],
    L: ['長さ', '6 m'],
    s: ['いちばん外の応力', '上と下の面の応力'],
    M: ['曲げ', '切った面の、回す力'],
    b: ['幅', '200 mm'],
    h: ['高さ', '図でつかんだ寸法'],
    d: ['たわみ', '真ん中の下がり'],
    E: ['硬さ(ヤング率)', '木は約 10,000 N/mm²'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>反力。足すと、いつも荷重に戻ります。</p>
      {eq(String.raw`${s('A', 'R_A')}=${s('P', 'P')}\,\dfrac{${s('L', 'L')}-${s('a', 'a')}}{${s('L', 'L')}}\qquad ${s('B', 'R_B')}=${s('P', 'P')}\,\dfrac{${s('a', 'a')}}{${s('L', 'L')}}`)}
      <p>長方形の断面の、応力とたわみ。</p>
      {eq(String.raw`${s('s', String.raw`\sigma`)}=\dfrac{6\,${s('M', 'M')}}{${s('b', 'b')}\,${s('h', 'h')}^2}\qquad ${s('d', String.raw`\delta`)}=\dfrac{${s('P', 'P')}\,${s('L', 'L')}^3}{4\,${s('E', 'E')}\,${s('b', 'b')}\,${s('h', 'h')}^3}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1・図2 は、つり合いだけで決まります。材料や断面を変えても、同じ値です。</li>
        <li>図3: 高さ 300 mm で応力 {f(q00.stress)} N/mm²、たわみ {f(q00.defl)} mm。600 mm で {f(wood(600).stress, 1)} N/mm² と {f(wood(600).defl, 1)} mm。</li>
      </ul>
      <p className="font-bold">入れていないこと: 梁の重さ、せん断の変形、時間とともに増えるたわみ。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['S. P. Timoshenko『Strength of Materials』', '日本機械学会『機械工学便覧 材料力学』']} old={[['前の形の映像(1章)', 'ch-1-2']]} />],
  ],
};
const q00 = wood(WOOD.h0);
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
