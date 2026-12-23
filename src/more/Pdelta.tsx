import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { PUSH, STRIP, membrane, pushAmp } from './calc-real.ts';
import { Body, DARK, FRAME, Path, TopicShow, aim, bend, box, man } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  p: number;
  P: number;
}
const V0: V = { p: 0.02, P: 0.3 };
const H = 5;
const D0 = 0.42; // 横の力だけのときのずれ(絵)
const KW = 0.04; // 1 mm → 40 倍
const LS = 2;
/** 図2 は、長さ 2 m を 5 に描く */
const U = 2.5;
const wave = (x: number) => (1 - Math.cos((2 * Math.PI * x) / LS)) / 2;

class Show extends TopicShow<V> {
  private col = new Body([{ x: [-0.16, 0.16], y: [0, H], z: [-0.16, 0.16], n: [4, 40, 2] }]);
  private lin = new Path(41, COL.gold, true);
  private down = arrow(C.load);
  private side1 = arrow(C.back);
  private cap = box(0.7, 0.14, 0.7, DARK);
  private strip = new Body([{ x: [0, LS * U], y: [-0.035, 0.035], z: [-0.9, 0.9], n: [80, 1, 2] }]);
  private flat = new Path(81, COL.gold, true);
  private load = arrow(C.load);
  private pull = [arrow('#c2410c'), arrow('#c2410c')];
  private bar = box(0.1, 0.1, 1.8, DARK);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(0);
    this.fig(1).add(this.col.group, this.lin.obj, this.down, this.side1, this.cap, box(1.5, 0.4, 1.5, FRAME, 0, -0.1), man(-1.9, 0, 0.3));
    const e = LS * U;
    this.fig(2).add(this.strip.group, this.flat.obj, this.load, this.bar, ...this.pull, box(0.8, 2.1, 2.1, FRAME, -0.4, 0.98), box(0.8, 2.1, 2.1, FRAME, e + 0.4, 0.98));
    this.fig(2).position.y = 0;
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = pushAmp(v.p);
      const d = D0 * r.amp;
      const shape = (y: number) => 1 - Math.cos((Math.PI * y) / (2 * H));
      this.col.update(
        (x, y, z) => {
          const g = (d * Math.PI * Math.sin((Math.PI * y) / (2 * H))) / (2 * H);
          return [d * shape(y) + x, y - x * g, z];
        },
        (x, y) => (0.24 * r.base * (1 - y / H) * x) / 0.16 + 0.12 * v.p,
        v.p.toFixed(3),
      );
      this.lin.set(Array.from({ length: 41 }, (_, i) => [D0 * shape((H * i) / 40), (H * i) / 40, 0.2]));
      this.cap.position.set(d, H + 0.07, 0);
      const len = (p: number) => 0.35 + (1.9 * p) / PUSH.max;
      aim(this.down, [d, H + 0.16 + len(v.p), 0], [d, H + 0.16, 0], 1.7);
      aim(this.side1, [d - 1.15, H - 0.12, 0], [d - 0.2, H - 0.12, 0], 1.5);
      this.grab([d, H + 0.16 + len(V0.p), 0.1], [d, H + 0.16 + len(PUSH.max), 0.1], (v.p - V0.p) / (PUSH.max - V0.p));
      this.at('d', d, H - 0.7);
      this.at('m', 0.1, -0.3, 0.6);
      this.fit(0.1, 3.8, 2.2, 4.2, { az: -8, el: 6 });
    } else {
      const m = membrane(v.P);
      const y0 = 1.95;
      const w = (x: number) => m.w * KW * wave(x / U);
      const map = bend(w, 0.03);
      this.strip.update((x, y, z) => { const q = map(x, y, z); return [q[0], q[1] + y0, q[2]]; }, () => (-0.75 * m.N) / 140, v.P.toFixed(2));
      this.flat.set(Array.from({ length: 81 }, (_, i) => { const x = (LS * i) / 80; return [x * U, y0 - m.linear * KW * wave(x), 0.92]; }));
      const y = y0 - m.w * KW + 0.04;
      this.bar.position.set((LS * U) / 2, y + 0.05, 0);
      const len = (P: number) => 0.3 + (1.3 * P) / STRIP.max;
      aim(this.load, [(LS * U) / 2, y + 0.1 + len(v.P), 0], [(LS * U) / 2, y + 0.1, 0], 1.7);
      this.pull.forEach((g, i) => {
        const [x, k] = i ? [LS * U, 1] : [0, -1];
        aim(g, [x + k * 0.1, 2.3, 0], [x + k * (0.1 + (1.0 * m.N) / 140), 2.3, 0], 1.6);
      });
      this.grab([(LS * U) / 2, y0 + 0.1 + len(V0.P), 0.1], [(LS * U) / 2, y0 + 0.1 + len(STRIP.max), 0.1], (v.P - V0.P) / (STRIP.max - V0.P), [(LS * U) / 2, y + 0.1 + len(v.P), 0.1]);
      this.at('N', LS * U + 0.6, 2.3);
      this.at('w', (LS * U) / 2, y - 0.1, 0.9);
      this.at('lin', (LS * U) / 2, y0 - m.linear * KW, 0.92);
      this.fit((LS * U) / 2, 1.75, 3.7, 1.75, { az: 12, el: 9 });
    }
  }
}

const AMP = Array.from({ length: 36 }, (_, i) => [i / 50, pushAmp(i / 50).amp] as [number, number]);
const MEM = Array.from({ length: 51 }, (_, i) => [membrane(i / 10).w, i / 10] as [number, number]);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = pushAmp(v.p);
    const ha = how(`ずれは ${f(r.amp, 2)} 倍`, [
      ['押す力がないとき', 'ずれ 1。横の力だけで決まる'],
      ['押す力があると', `ずれた分だけ押す力が曲げを増やし、またずれる。これを、つり合うまで足し合わせた値が ${f(r.amp, 2)} 倍`],
    ], 'おおよそ 1 ÷ (1 − 押す力 ÷ 座屈の荷重) で見積もれます。');
    const hm = how(`根元の曲げは ${f(r.base, 2)} 倍`, [['増える分', '押す力 × 上のずれ が、根元の曲げに加わる']]);
    return {
      done: v.p >= 0.5,
      grip: { vertical: true, label: '押す荷重', text: `座屈の荷重の ${f(v.p * 100)}%。ずれは ${f(r.amp, 2)} 倍`, t: (v.p - V0.p) / (PUSH.max - V0.p), hintText: '上へ増やす', onMove: (t: number) => set({ p: V0.p + t * (PUSH.max - V0.p) }) },
      tags: (
        <>
          <Mark id="d" h={ha} ask={ask} tone="comp" dx={42}>{f(r.amp, 1)} 倍</Mark>
          <Mark id="m" h={hm} ask={ask} tone="tens" dy={16} dx={6}>曲げ {f(r.base, 1)} 倍</Mark>
        </>
      ),
      graph: (
        <Graph
          label={`座屈の荷重の ${f(v.p * 100)}% で、ずれは ${f(r.amp, 2)} 倍`}
          xMax={0.75}
          yMax={3.7}
          xTicks={[[0, '0'], [0.25, '25'], [0.5, '50%']]}
          yTicks={[[0, '0'], [1, '1'], [2, '2'], [3, '3 倍']]}
          lines={[{ pts: [[0, 1], [1, 1]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...AMP.filter(([x]) => x < v.p), [v.p, r.amp]], color: COL.comp }]}
          dots={[{ at: [v.p, r.amp], color: COL.gold }]}
          marks={[{ at: [0.75, 1], dy: 6, right: true, node: <Tag>もとの形で計算</Tag> }]}
          yTitle={<Num h={ha} ask={ask} tone="comp">ずれ {f(r.amp, 2)} 倍</Num>}
          xTitle={<Num h={given(`押す力 ${f(v.p * 100)}%`, 'つかんで決めた荷重を、この柱の座屈の荷重で割った割合')} ask={ask}>座屈の荷重の {f(v.p * 100)}%</Num>}
        />
      ),
    };
  }
  const m = membrane(v.P);
  const hw = how(`たわみ ${f(m.w, 1)} mm`, [
    ['曲げで受ける分', `${f(m.bendPart, 1)} kN。たわみに比例する`],
    ['引っ張りで受ける分', `${f(m.pullPart, 1)} kN。たわみの3乗で増える`],
    ['合計', `${f(m.bendPart, 1)} + ${f(m.pullPart, 1)} = ${f(v.P, 1)} kN になるたわみが ${f(m.w, 1)} mm`],
  ]);
  const hn = how(`板を引く力 ${f(m.N)} kN`, [['伸び', `たわむと、板は曲がった線の分だけ伸びる。両端が止まっているので、引っ張られる`], ['計算', `伸びの割合 × 硬さ × 断面積 = ${f(m.N)} kN`]], '両端の支えは、この力で内側へ引かれます。');
  const hl = how(`曲げだけの計算 ${f(m.linear, 1)} mm`, [['比例のまま', `引っ張りを入れないと、${f(v.P, 1)} kN を曲げだけで受ける(点線)`]]);
  return {
    done: v.P >= 4.85,
    grip: { vertical: true, label: '荷重', text: `${f(v.P, 1)} kN、たわみ ${f(m.w, 1)} mm`, t: (v.P - V0.P) / (STRIP.max - V0.P), hintText: '上へ増やす', onMove: (t: number) => set({ P: V0.P + t * (STRIP.max - V0.P) }) },
    tags: (
      <>
        <Mark id="N" h={hn} ask={ask} tone="tens" dy={-26} dx={-6}>{f(m.N)} kN</Mark>
        {m.linear > 9 && <Label id="lin" dy={14}>曲げだけの計算</Label>}
      </>
    ),
    graph: (
      <Graph
        label={`${f(v.P, 1)} kN で、たわみ ${f(m.w, 1)} mm`}
        xMax={30}
        yMax={5.6}
        xTicks={[[0, '0'], [10, '10'], [20, '20'], [28, '28 mm']]}
        yTicks={[[0, '0'], [2, '2'], [4, '4 kN']]}
        lines={[{ pts: [[0, 0], [membrane(5).linear, 5]], color: COL.dim, dash: '3 5', width: 2 }, { pts: [...MEM.filter(([, P]) => P < v.P), [m.w, v.P]], color: COL.comp }]}
        dots={[{ at: [m.linear, v.P], color: COL.dim, r: 5 }, { at: [m.w, v.P], color: COL.gold }]}
        yTitle={<Num h={hw} ask={ask} tone="comp">たわみ {f(m.w, 1)} mm</Num>}
        xTitle={<Num h={hl} ask={ask} tone="dim">曲げだけ {f(m.linear, 1)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'pdelta',
  make: (c) => new Show(c),
  init: V0,
  sides: ['right', 'top'],
  view,
  waysTitle: '「幾何学的非線形」とあれば、変形した形で解いている',
  outLabel: '起きること',
  ways: [
    { title: '押される細長い物', out: 'ずれと曲げが、もとの形の計算より大きくなる', check: '押す力が、座屈の荷重の何割か。1 割を超えるなら、増える分を入れたか' },
    { title: '引っ張られる物', out: 'たわむほど硬くなり、力の多くを引っ張りで受ける', check: '両端が本当に止まっているか。引く力を、支えの側でも確かめたか' },
    { title: '入れていないとき', out: 'もとの形のままで、力をつり合わせている', check: '変形が、部材の寸法に比べて十分に小さいか。図の誇張の倍率も見る' },
  ],
  syms: syms({
    pi: ['円周率', '約 3.14。4乗で約 97.4'],
    d: ['ずれ', '押す力があるときの、上の横のずれ'],
    d0: ['もとのずれ', '横の力だけのときのずれ'],
    P: ['押す力', '上からの荷重'],
    Pc: ['座屈の荷重', '横の硬さが 0 になる荷重'],
    F: ['荷重', '板の真ん中の荷重'],
    w: ['たわみ', '板の真ん中の下がり'],
    E: ['硬さ(ヤング率)', '205,000 N/mm²'],
    I: ['曲がりにくさ', '幅 × 厚さ³ ÷ 12'],
    A: ['断面積', '幅 × 厚さ'],
    L: ['長さ', '2 m'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>押す力で増えるずれの、おおよその式。</p>
      {eq(String.raw`${s('d', String.raw`\delta`)}\approx\dfrac{${s('d0', String.raw`\delta_0`)}}{1-${s('P', 'P')}/${s('Pc', 'P_{cr}')}}`)}
      <p>両端を止めた板。前が曲げ、後ろが引っ張りの受け持ちです。</p>
      {eq(String.raw`${s('F', 'P')}=\dfrac{${s('pi', String.raw`\pi`)}^4${s('E', 'E')}${s('I', 'I')}}{2\,${s('L', 'L')}^3}\,${s('w', 'w')}+\dfrac{${s('pi', String.raw`\pi`)}^4${s('E', 'E')}${s('A', 'A')}}{8\,${s('L', 'L')}^3}\,${s('w', 'w')}^3`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 厳密な式で計算しました。座屈の荷重の 10% では {f(pushAmp(0.1).amp, 2)} 倍、50% では {f(pushAmp(0.5).amp, 2)} 倍。上の簡単な式(1.11、2.00)と、ほぼ同じです。</li>
        <li>図2: たわみの形を1つの波に決めた近似です。曲げだけのときは、両端固定の梁の答え(荷重 × 長さ³ ÷ 192 ÷ 硬さ)より {f((1 - membrane(1).linear / ((1e3 * 8e9) / (192 * 205000 * 144000))) * 100, 1)}% 小さく出ます。</li>
      </ul>
      <p className="font-bold">入れていないこと: 降伏、支えの動き、はじめからある曲がり。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['日本建築学会『鋼構造座屈設計指針』', 'S. P. Timoshenko, J. M. Gere『Theory of Elastic Stability』第2版(1961年)']} old={[['前の形の映像(8章)', 'ch-8-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
