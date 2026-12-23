import { stepCorner, stepFillet } from '../physics/stepbar.ts';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { CORNER, FILLET, POWER, corner, fillet } from './calc-fem.ts';
import { Sheet, TopicShow, aim, type Quad } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  /** 細かさの段(要素 50 → 25 → 12.5 → 6.25 mm) */
  k: number;
  r: number;
}
const V0: V = { k: 0, r: 5 };
const size = (k: number) => 50 / 2 ** k;
const RM = 60;
/** 50 mm = 1。隅が原点 */
const U = 1 / 50;
/** 応力の色: 2.4 倍で赤 */
const tint = (v: number) => -Math.min(1, v / 2.4);

const memo = new Map<string, Quad[]>();
function sheet(key: string, r: { xs: number[]; cols: number[][]; ny: number; n1: number; id: (i: number, j: number) => number; s1: (k: number) => number }, box: [number, number, number, number]) {
  const out: Quad[] = [];
  for (let i = 0; i + 1 < r.xs.length; i++)
    for (let j = 0; j + 1 < r.ny; j++) {
      if (r.xs[i] >= 0 && j >= r.n1) continue;
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const p = q.map(([a, b]) => [r.xs[a], r.cols[a][b]] as [number, number]);
      const [cx, cy] = [0, 1].map((m) => p.reduce((t, x) => t + x[m] / 4, 0));
      if (cx < box[0] || cx > box[1] || cy < box[2] || cy > box[3]) continue;
      out.push({ p: p.map(([x, y]) => [x * U, (y - 100) * U]), c: q.map(([a, b]) => tint(r.s1(r.id(a, b)))) });
    }
  memo.set(key, out);
  return out;
}
const cornerSheet = (k: number) => memo.get(`c${k}`) ?? sheet(`c${k}`, stepCorner(size(k)), [-100, 50, 0, 200]);
const filletSheet = (r: number) => memo.get(`f${r}`) ?? sheet(`f${r}`, stepFillet(r, 14), [-60, 100, 40, 185]);

class Show extends TopicShow<V> {
  private a = new Sheet(1200, 0.3, 0.6);
  private b = new Sheet(1200, 0.3, 0.4);
  private pull = [0, 1].map(() => [0, 1, 2, 3].map(() => arrow(C.back)));
  private key = '';
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-3.4);
    this.fig(1).add(this.a.group, ...this.pull[0]);
    this.fig(2).add(this.b.group, ...this.pull[1]);
  }
  private arrows(g: ReturnType<typeof arrow>[], x0: number, x1: number, l: number[], r: number[]) {
    l.forEach((y, i) => aim(g[i], [x0 - 0.05, y, 0], [x0 - 0.5, y, 0], 1.2));
    r.forEach((y, i) => aim(g[l.length + i], [x1 + 0.05, y, 0], [x1 + 0.7, y, 0], 1.6));
  }
  protected draw(fig: number) {
    const v = this.v;
    const key = `${fig}-${fig === 1 ? v.k : v.r}`;
    if (key !== this.key) {
      this.key = key;
      if (fig === 1) this.a.set(cornerSheet(v.k));
      else this.b.set(filletSheet(v.r));
    }
    if (fig === 1) {
      const h = size(v.k) * U;
      this.arrows(this.pull[0], -2, 1, [-1, 1], [-1.4, -0.6]);
      this.grab([-1, -1, 0.18], [0, 0, 0.18], 1 - h, [-h, -h, 0.18]);
      this.at('c', 0, 0, 0.18);
      this.fit(-0.45, 0, 2.15, 2.15, { az: -10, el: 8 });
    } else {
      this.arrows(this.pull[1], -1.2, 2, [0.4], [-0.6]);
      this.grab([0.1, 0, 0.18], [RM * U, 0, 0.18], (v.r - 5) / (RM - 5));
      this.at('c', 0.3 * v.r * U, 0.3 * v.r * U, 0.18);
      this.fit(0.45, 0.25, 2.15, 1.9, { az: -10, el: 8 });
    }
  }
}

const LG = (h: number) => Math.log2(50 / h);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const h = size(v.k);
    const c = CORNER[v.k][1];
    const hc = how(`隅の応力は、平均の ${f(c, 2)} 倍`, [
      ['1', '細い方の、力 ÷ 面積 を 1 とする'],
      ['いま', `${f(h, 2)} mm の要素で解くと ${f(c, 2)} 倍`],
      ['半分にすると', `細かくするほど、毎回およそ ${f(2 ** POWER, 2)} 倍に近い割合で増え続ける`],
    ], '直角の隅の応力は、理論では限りなく大きい。計算の値は、要素の大きさが決めています。');
    return {
      done: v.k >= 3,
      grip: {
        label: '要素の大きさ',
        text: `${f(h, 2)} mm、隅は ${f(c, 2)} 倍`,
        t: 1 - h / 50,
        hintText: '小さくする',
        onMove: (t: number) => set({ k: Math.max(0, Math.min(3, Math.round(Math.log2(1 / Math.max(0.05, 1 - t))))) }),
        onStep: (d: number) => set({ k: Math.max(0, Math.min(3, v.k + d)) }),
      },
      tags: <Mark id="c" h={hc} ask={ask} tone="yield" big dx={52} dy={-26}>{f(c, 2)} 倍</Mark>,
      graph: (
        <Graph
          label={`要素 ${f(h, 2)} mm で、隅の応力は ${f(c, 2)} 倍`}
          xMax={5.3}
          xMin={-0.3}
          yMax={5.4}
          xTicks={[[0, '50'], [1, '25'], [2, '12.5'], [3, '6'], [4, '3'], [5, '1.5']]}
          yTicks={[[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]}
          lines={[
            ...(v.k >= 3 ? [{ pts: Array.from({ length: 21 }, (_, i) => [3 + i / 8, corner(50 / 2 ** (3 + i / 8))] as [number, number]), color: COL.dim, dash: '3 5', width: 2 }] : []),
            { pts: CORNER.slice(0, v.k + 1).map(([a, y]) => [LG(a), y] as [number, number]), color: COL.tens },
          ]}
          dots={CORNER.slice(0, v.k + 1).map(([a, y], i) => ({ at: [LG(a), y] as [number, number], color: i === v.k ? COL.gold : COL.tens, r: i === v.k ? 6 : 4 }))}
          marks={v.k >= 3 ? [{ at: [4.6, corner(50 / 2 ** 4.6)], dx: 8, dy: -26, right: true, node: <Tag>まだ増える</Tag> }] : []}
          yTitle={<Num h={hc} ask={ask} tone="tens">隅の応力 {f(c, 2)} 倍</Num>}
          xTitle={<Num h={given(`要素の大きさ ${f(h, 2)} mm`, 'つかんで決めた、正方形の要素の一辺')} ask={ask}>要素 {f(h, h < 20 ? 1 : 0)} mm</Num>}
        />
      ),
    };
  }
  const k = fillet(v.r);
  const hk = how(`隅の応力は、平均の ${f(k, 2)} 倍`, [
    ['1', '細い方の、力 ÷ 面積 を 1 とする'],
    ['いま', `半径 ${f(v.r)} mm の丸みに沿って、細かく切って解くと ${f(k, 2)} 倍`],
  ], '丸みを 20 に分けた計算です。14 に分けても、差は 1% ほど。この先は細かくしても動きません。');
  const pts = FILLET.filter(([r]) => r <= v.r);
  return {
    done: v.r >= 40,
    grip: {
      label: '丸みの半径',
      text: `${f(v.r)} mm、隅は ${f(k, 2)} 倍`,
      t: (v.r - 5) / (RM - 5),
      hintText: '丸みを大きく',
      onMove: (t: number) => set({ r: 5 * Math.round((5 + t * (RM - 5)) / 5) }),
      onStep: (d: number) => set({ r: Math.max(5, Math.min(RM, v.r + 5 * d)) }),
    },
    tags: <Mark id="c" h={hk} ask={ask} tone="yield" big dx={46} dy={-30}>{f(k, 2)} 倍</Mark>,
    graph: (
      <Graph
        label={`半径 ${f(v.r)} mm で、隅の応力は ${f(k, 2)} 倍`}
        xMax={64}
        yMax={5.4}
        xTicks={[[0, '0'], [20, '20'], [40, '40'], [60, '60 mm']]}
        yTicks={[[0, '0'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5']]}
        lines={[{ pts, color: COL.tens }]}
        dots={[{ at: [v.r, k], color: COL.gold }]}
        marks={v.r >= 20 ? [{ at: [2, 4.9], dx: 0, node: <Tag tone="yield">丸みなし: 値が決まらない</Tag> }] : []}
        yTitle={<Num h={hk} ask={ask} tone="tens">隅の応力 {f(k, 2)} 倍</Num>}
        xTitle={<Num h={given(`半径 ${f(v.r)} mm`, 'つかんで決めた、丸みの半径')} ask={ask}>半径 {f(v.r)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'mesh',
  make: (c) => new Show(c),
  init: V0,
  sides: ['right', 'right'],
  view,
  waysTitle: '値が止まる所か、止まらない所かを分ける',
  outLabel: '細かくすると',
  ways: [
    { title: '止まる所', out: '丸い穴の縁、丸みのある隅、広い板の真ん中', check: '要素を半分にした計算と比べて、差が数 % に収まっているか' },
    { title: '止まらない所', out: '直角の隅、1点で支えた所、1点に載せた荷重、割れ目の先', check: 'そこの値を読んでいないか。少し離れた所の値か、手計算の平均の応力で判定したか' },
    { title: 'わざと粗くした所', out: '全体の力の流れや、変形だけを見る模型', check: '応力の集まる所は、別の詳しい模型か、応力の集中の係数で見たか' },
  ],
  syms: syms({
    s: ['隅の応力', '隅の節点の、いちばん大きい引っ張りの応力'],
    h: ['要素の大きさ', '正方形の一辺'],
    l: ['増え方の指数', '直角のくぼみでは 0.455。角が開くほど小さくなり、平らなら 0'],
    e: ['誤差', '正しい値との差'],
    p: ['次数', '1次の要素の応力では 1〜2'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>直角の隅。要素を小さくすると、隅の値は限りなく増えます。</p>
      {eq(String.raw`${s('s', String.raw`\sigma`)}\propto ${s('h', 'h')}^{-${s('l', '0.455')}}`)}
      <p>値が決まる所。要素を小さくすると、正しい値との差が 0 に近づきます。</p>
      {eq(String.raw`${s('e', 'e')}\propto ${s('h', 'h')}^{${s('p', 'p')}}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 要素を半分にするたびの増え方は {CORNER.slice(1).map(([, y], i) => f(y / CORNER[i][1], 2)).join('、')} 倍。理論の {f(2 ** POWER, 2)} 倍に近づいています。6 mm より先の点線は、理論の傾きで延ばした線です。</li>
        <li>板の形: 広い方の幅 400 mm、細い方の幅 200 mm。長さは、それぞれ 200 mm。</li>
      </ul>
      <p className="font-bold">入れていないこと: 降伏、溶接の形、厚さの向きの応力。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['M. L. Williams(1952年)J. Applied Mechanics 19(隅の応力の理論)', 'W. D. Pilkey, D. F. Pilkey『Peterson’s Stress Concentration Factors』第3版(2008年)']} old={[['前の形の映像(6章)', 'ch-6-2']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
