import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { FY, JACK, PROP, RUST, prop, rust, share } from './calc-real.ts';
import { Body, DARK, FRAME, Path, STEEL, TopicShow, aim, bend, box, cyl, group, hBeam, man, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  j: number;
  d: number;
  c: number;
}
const V0: V = { j: 0, d: 0, c: 0 };
const X = 12;
/** 図3: 100 mm = 1、板の厚さだけ 5 倍 */
const KT = 0.05;

class Show extends TopicShow<V> {
  private old = new Body([{ x: [-0.25, 0.25], y: [0, 1], z: [-0.25, 0.25], n: [1, 8, 1] }]);
  private add = [-1, 1].map((k) => new Body([{ x: [k * 0.5 - 0.12, k * 0.5 + 0.12], y: [0, 1], z: [-0.25, 0.25], n: [1, 8, 1] }], { color: '#9db8b0' }));
  private up = group(box(4.6, 0.35, 1.6, FRAME, 0, 0.18), box(2.3, 1.1, 1.3, DARK, -0.55, 0.9), box(1.2, 0.8, 1.3, '#4b8d99', 1.25, 0.75));
  private jack = group(cyl(0.24, 1.7, '#475569', 0, 0.85), cyl(0.15, 1, '#dbe3ee', 0, 2.0));
  private lift = arrow(C.back);
  private beam = new Body(hBeam(X, 0.6, 0.34, 0.06, 0.05, 96));
  private post = group(box(0.4, 0.12, 0.7, DARK, 0, -0.06), cyl(0.12, 1.6, FRAME, 0, -0.9));
  private react = arrow(C.back);
  private flange = new Body([{ x: [-1.5, 1.5], y: [0, 1], z: [-1.6, 1.6], n: [8, 1, 8] }], { rough: 0.8 });
  private ghost = new Path(5, COL.gold, true);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-0.12);
    this.fig(1).add(this.old.group, this.up, this.jack, this.lift, ...this.add.map((b) => b.group), box(5.4, 0.12, 2.4, '#b8c2d0', 0, -0.06));
    this.jack.position.set(1.65, 0, 0);
    const [a, b] = [support('pin', 0.5, 0.5), support('roll', 0.5, 0.5)];
    a.position.set(0.1, -0.32, 0);
    b.position.set(X - 0.1, -0.32, 0);
    const legs = [0.1, X - 0.1].map((x) => box(0.5, 1.6, 0.8, FRAME, x, -1.7));
    this.fig(2).add(this.beam.group, this.post, this.react, a, b, ...legs, man(1.6, -2.5, 1.2), box(X + 2, 0.1, 3, '#cbd5e3', X / 2, -2.55));
    this.fig(2).position.y = 2.45;
    this.fig(3).add(this.flange.group, this.ghost.obj, box(0.6, 1.9, 3.2, STEEL, 0, 1.95));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = share(1 - v.j);
      const K = 0.35 / 1000;
      const y = 3 - r.F1 * K;
      const key = v.j.toFixed(3);
      this.old.update((x, q, z) => [x, q * y, z], () => (0.75 * r.F1) / 800, key);
      this.add.forEach((b) => b.update((x, q, z) => [x, q * y, z], () => (0.75 * r.F2) / 800, key));
      this.up.position.y = y;
      this.jack.scale.y = y / 2.5;
      const len = (j: number) => 0.25 + 1.5 * j;
      aim(this.lift, [2.15, y - 2.5, 0.5], [2.15, y - 2.5 + len(v.j), 0.5], 1.6);
      this.grab([2.15, 0.7, 0.55], [2.15, 2.2, 0.55], v.j, [2.15, y - 2.5 + len(v.j), 0.55]);
      this.at('W', -0.55, y + 0.95, 0.7);
      this.at('P', 1.25, y + 0.85, 0.7);
      this.at('old', 0, 0.6, 0.3);
      this.at('new', -0.62, 1.9, 0.3);
      this.fit(0.05, 2.1, 2.75, 2.5, { az: -10, el: 6 });
    } else if (fig === 2) {
      const t = Math.min(1, v.d);
      const p = prop(t);
      const k = 0.025;
      const w = (x: number) => p.shape(Math.max(0, Math.min(1, x / X))) * k;
      this.beam.update(bend(w, 0.04), (x, y) => (0.9 * (p.m(x) / 720) * y) / 0.3, t.toFixed(3));
      const yp = -0.32 - v.d * p.full * k;
      this.post.position.set(X / 2, yp, 0);
      aim(this.react, [X / 2 - 0.7, yp - 0.25 - (1.2 * p.R) / 300, 0.3], [X / 2 - 0.7, yp - 0.25, 0.3], 1.8);
      this.grab([X / 2, 2.45 - 1.1, 0.3], [X / 2, 2.45 - 1.1 - 1.08 * p.full * k, 0.3], v.d / 1.08);
      this.at('R', X / 2 - 0.7, 2.45 + yp - 0.9, 0.3);
      this.at('mid', X / 2, 2.45 + 0.4 - w(X / 2));
      this.fit(X / 2, 1.5, 6.6, 1.9, { az: 10, el: 8 });
    } else {
      const c = v.c * KT;
      const r = rust(v.c);
      const top = 1; // 板の上の面(ウェブとの境)
      this.flange.update((x, y, z) => [x, y ? top : c, z], () => (-0.95 * r.stress) / FY, v.c.toFixed(2));
      this.ghost.set([[-1.5, top, 1.62], [-1.5, 0, 1.62], [1.5, 0, 1.62], [1.5, top, 1.62], [-1.5, top, 1.62]]);
      this.grab([0.75, 0, 1.65], [0.75, RUST.max * KT, 1.65], v.c / RUST.max);
      this.at('s', -0.75, 0, 1.65);
      this.fit(0, 1.35, 2.2, 1.9, { az: -14, el: 10, cz: 0.6 });
    }
  }
}

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = share(1 - v.j);
    const J = JACK.W * v.j;
    const h1 = how(`既設の柱 ${f(r.F1)} kN`, [
      ['付ける前に残っていた力', `${JACK.W} − ジャッキ ${f(J)} = ${f(JACK.W - J)} kN`],
      ['付けた後の力の半分', `(ジャッキを抜く ${f(J)} + 増える ${JACK.P}) ÷ 2 = ${f((J + JACK.P) / 2)} kN`],
      ['合計', `${f(JACK.W - J)} + ${f((J + JACK.P) / 2)} = ${f(r.F1)} kN`],
    ]);
    const h2 = how(`補強 ${f(r.F2)} kN`, [['付けた後の力の半分だけ', `(ジャッキを抜く ${f(J)} + 増える ${JACK.P}) ÷ 2 = ${f(r.F2)} kN`]], '既設と補強の硬さを同じとしたので、半分ずつです。');
    const hj = given(`ジャッキ ${f(J)} kN`, `つかんで決めた、付ける前に持ち上げる力。重さ ${JACK.W} kN の ${f(v.j * 100)}%`);
    return {
      done: v.j >= 0.96,
      grip: { vertical: true, label: 'ジャッキの力', text: `${f(J)} kN。既設 ${f(r.F1)}、補強 ${f(r.F2)}`, t: v.j, hintText: '持ち上げる', onMove: (t: number) => set({ j: t }) },
      tags: (
        <>
          <Mark id="W" h={given(`重さ ${JACK.W} kN`, 'はじめから柱に載っている重さ')} ask={ask} tone="dim" dy={-22} dx={-12}>重さ {JACK.W}</Mark>
          <Mark id="P" h={given(`後から ${JACK.P} kN`, '補強を付けた後に増える荷重')} ask={ask} tone="dim" dy={6} dx={8}>+{JACK.P}</Mark>
          <Label id="old" tone="comp" dy={8}>既設</Label>
          <Label id="new" tone="tens" dx={-26}>補強</Label>
        </>
      ),
      graph: (
        <Graph
          label={`ジャッキ ${f(J)} kN で、既設 ${f(r.F1)}、補強 ${f(r.F2)}`}
          xMax={640}
          yMax={900}
          xTicks={[[0, '0'], [300, '300'], [600, '600']]}
          yTicks={[[0, '0'], [200, '200'], [400, '400'], [600, '600'], [800, '800']]}
          lines={[{ pts: [[0, share(1).F1], [J, r.F1]], color: COL.comp }, { pts: [[0, share(1).F2], [J, r.F2]], color: COL.tens }]}
          dots={[{ at: [J, r.F1], color: COL.comp }, { at: [J, r.F2], color: COL.tens }]}
          marks={[
            { at: [0, share(1).F1], dx: 10, dy: -30, dyLow: -20, node: <Num h={h1} ask={ask} tone="comp">既設 {f(r.F1)} kN</Num> },
            { at: [0, share(1).F2], dx: 10, dy: 8, node: <Num h={h2} ask={ask} tone="tens">補強 {f(r.F2)} kN</Num> },
          ]}
          yTitle={<Tag>受け持つ力</Tag>}
          xTitle={<Num h={hj} ask={ask}>ジャッキ {f(J)} kN</Num>}
        />
      ),
    };
  }
  if (fig === 2) {
    const t = Math.min(1, v.d);
    const p = prop(t);
    const hm = how(`真ん中の曲げ ${f(p.M)} kN·m`, [
      ['支えがあるとき', `−${PROP.w} × 6² ÷ 8 = −180 kN·m(上の面が引っ張られる)`],
      ['支えがなくなると', `${PROP.w} × 12² ÷ 8 = 720 kN·m(下の面が引っ張られる)`],
      ['いま', `支えの力 ${f(p.R)} kN。その間の ${f(p.M)} kN·m`],
    ]);
    const hR = how(`支えの力 ${f(p.R)} kN`, [['はじめ', `1.25 × ${PROP.w} × 6 = 300 kN`], ['いま', `${f(v.d * p.full, 1)} mm 下げて、${f(p.R)} kN`]]);
    return {
      done: v.d >= 1,
      grip: { vertical: true, label: '支えの下がり', text: `${f(v.d * p.full, 1)} mm、真ん中の曲げ ${f(p.M)}`, t: v.d / 1.08, hintText: '下げる', onMove: (q: number) => set({ d: q * 1.08 }) },
      tags: (
        <>
          <Mark id="R" h={hR} ask={ask} tone="comp" dx={-44}>{f(p.R)} kN</Mark>
          <Mark id="mid" h={hm} ask={ask} tone={p.M < 0 ? 'tens' : 'comp'} big dy={-20}>{f(p.M)} kN·m</Mark>
        </>
      ),
      graph: (
        <Graph
          label={`${f(v.d * p.full)} mm 下げて、真ん中の曲げ ${f(p.M)}`}
          xMax={50}
          yMin={-300}
          yMax={850}
          xTicks={[[0, '0'], [20, '20'], [40, '40 mm']]}
          yTicks={[[-200, '−200'], [0, '0'], [400, '400'], [800, '800']]}
          lines={[{ pts: [[0, -180], [t * p.full, p.M], [v.d * p.full, p.M]], color: COL.comp }]}
          dots={[{ at: [v.d * p.full, p.M], color: COL.gold }]}
          yTitle={<Num h={hm} ask={ask} tone="comp">曲げ {f(p.M)} kN·m</Num>}
          xTitle={<Num h={given(`下げた量 ${f(v.d * p.full, 1)} mm`, `支えが離れるのは ${f(p.full, 1)} mm`)} ask={ask}>下げた {f(v.d * p.full)} mm</Num>}
        />
      ),
    };
  }
  const r = rust(v.c);
  const h = how(`応力 ${f(r.stress)} N/mm²`, [
    ['もとの断面', `断面係数 ${f(r.Z0 / 1e6, 2)} × 10⁶ mm³ で、応力 ${RUST.s0} N/mm²`],
    ['減った断面', `断面係数は ${f(r.Z / 1e6, 2)} × 10⁶ mm³(${f((r.Z / r.Z0) * 100)}%)`],
    ['応力', `${RUST.s0} ÷ ${f(r.Z / r.Z0, 2)} = ${f(r.stress)} N/mm²`],
  ], '曲げの大きさは同じ。上下の板が、曲げのほとんどを受け持っています。');
  return {
    done: v.c >= 10,
    grip: { vertical: true, label: '減った厚さ', text: `${f(v.c, 1)} mm 減って、応力 ${f(r.stress)}`, t: v.c / RUST.max, hintText: '上へ薄くする', onMove: (t: number) => set({ c: t * RUST.max }) },
    tags: <Mark id="s" h={how(`残りの厚さ ${f(r.tf, 1)} mm`, [['計算', `もとの 20 − 減った ${f(v.c, 1)} = ${f(r.tf, 1)} mm`]])} ask={ask} tone="ink" dy={22}>厚さ {f(r.tf, 1)} mm</Mark>,
    graph: (
      <Graph
        label={`${f(v.c, 1)} mm 減って、応力 ${f(r.stress)}`}
        xMax={15}
        yMax={235}
        xTicks={[[0, '0'], [5, '5'], [10, '10'], [14, '14 mm']]}
        yTicks={[[0, '0'], [100, '100'], [200, '200']]}
        lines={[{ pts: [[0, RUST.s0], [20, RUST.s0]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...Array.from({ length: 57 }, (_, i) => [i / 4, rust(i / 4).stress] as [number, number]).filter(([c]) => c < v.c), [v.c, r.stress]], color: COL.tens }]}
        dots={[{ at: [v.c, r.stress], color: COL.gold }]}
        marks={[{ at: [15, RUST.s0], dy: 6, right: true, node: <Tag>図面の厚さ</Tag> }]}
        yTitle={<Num h={h} ask={ask} tone="tens">応力 {f(r.stress)} N/mm²</Num>}
        xTitle={<Num h={given(`減った厚さ ${f(v.c, 1)} mm`, 'つかんで決めた、外の面からの減り')} ask={ask}>減り {f(v.c, 1)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'stage',
  make: (c) => new Show(c),
  init: V0,
  sides: ['right', 'top', 'right'],
  view,
  waysTitle: '建っている物の解析で、先に見る3つ',
  outLabel: '起きやすいこと',
  ways: [
    { title: 'はじめの状態', out: 'いまの重さで出ている力や変形を、0 として始めてしまう', check: '重さが掛かった状態から始めたか。建てたときの順番や、支えの沈みを入れたか' },
    { title: '工事の順番', out: '補強や新しい部材が、はじめから効いていたことになる', check: '付ける・外す段階ごとに解いたか。途中の段階が、いちばん不利になっていないか' },
    { title: 'いまの寸法と材料', out: '図面どおりの厚さと強さで解いてしまう', check: '測った厚さか。材料の強さは試験の値か。薄くなった板の座屈も見たか' },
  ],
  syms: syms({
    N: ['補強が受け持つ力', '補強を付けた後の変化だけ'],
    k1: ['既設の硬さ', '図では補強と同じ'],
    k2: ['補強の硬さ', '図では既設と同じ'],
    J: ['ジャッキの力', '付ける前に持ち上げた分'],
    P: ['後から増える荷重', '図では 400 kN'],
    a: ['支えがあるときの曲げ', '上の面が引っ張られる向き'],
    b: ['支えを外した後の曲げ', '下の面が引っ張られる向き'],
    w: ['重さ', '40 kN/m'],
    L: ['1つの間の長さ', '6 m'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>補強が受け持つのは、付けた後に変わった力だけです。</p>
      {eq(String.raw`${s('N', 'N_2')}=\dfrac{${s('k2', 'k_2')}}{${s('k1', 'k_1')}+${s('k2', 'k_2')}}\,(${s('J', 'J')}+${s('P', 'P')})`)}
      <p>支えを外す前と後の、真ん中の曲げ。</p>
      {eq(String.raw`${s('a', 'M_1')}=-\dfrac{${s('w', 'w')}\,${s('L', 'L')}^2}{8}\qquad ${s('b', 'M_2')}=+\dfrac{${s('w', 'w')}\,(2${s('L', 'L')})^2}{8}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: どの位置でも、既設と補強の合計は 1,000 kN(600 + 400)です。</li>
        <li>図2: 支えの力が 0 になる下げ量 {f(prop(1).full, 1)} mm は、支えのない 12 m の梁のたわみと一致します。</li>
        <li>図3: 板が 10 mm になると、張り出しの幅は厚さの {f(rust(10).slender, 1)} 倍。押される側では、降伏より先に板が座屈する心配が出ます。</li>
      </ul>
      <p className="font-bold">入れていないこと: 時間とともに進む縮み、補強のつなぎ目のずれ、まだらな減り方。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['土木学会『鋼・合成構造標準示方書』(維持管理編)', '日本道路協会『鋼道路橋施工便覧』']} old={[['前の形の映像(10章)', 'ch-10-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
