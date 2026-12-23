import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { SQUEEZE, WALL, squeeze, wall2D, wallEdge, wallRatio } from './calc-shape.ts';
import { Body, CONC, DARK, FRAME, GOLD, Path, TopicShow, aim, box, man, mat, type V3 } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  b: number;
  free: number;
}
const V0: V = { b: 1, free: 0 };
const B_MAX = 20;
const X = 400; // 動きの誇張
const LONG = 26;
const phi = (y: number) => (3 * WALL.H * y * y - y ** 3) / (2 * WALL.H ** 3);

class Show extends TopicShow<V> {
  private wall = new Body([{ x: [-LONG / 2, LONG / 2], y: [0, WALL.H], z: [-WALL.t / 2, WALL.t / 2], n: [78, 10, 2] }], { color: CONC });
  private flat = new Path(2, GOLD, true);
  private arrows = Array.from({ length: 21 }, () => arrow(C.load));
  private bar = box(1, 0.16, 0.16, C.load);
  private block = new Body([{ x: [-1, 1], y: [0, 2], z: [-1, 1], n: [14, 14, 14], g: [0, 0, 0] }], { color: '#93a3ba' });
  private plate = box(2.7, 2.5, 0.12, mat('#7dd3fc', { transparent: true, opacity: 0.4, depthWrite: false }));
  private hold = [0, 1, 2, 3].map(() => arrow(C.back));
  private press = arrow(C.load);
  private cap = box(2.2, 0.22, 2.2, DARK);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-0.02);
    this.fig(1).add(this.wall.group, this.flat.obj, this.bar, ...this.arrows, box(LONG + 1, 0.5, 3, CONC, 0, -0.26, 0), man(-9, 0, 4));
    this.fig(2).add(this.block.group, this.plate, this.cap, this.press, ...this.hold, box(3, 2.8, 0.3, FRAME, 0, 1.2, -1.17), box(3, 0.2, 3, DARK, 0, -0.1, 0));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const zs = Array.from({ length: 79 }, (_, i) => -LONG / 2 + (LONG * i) / 78);
      const key = v.b.toFixed(2);
      const w2 = wall2D();
      if (this.key !== key) {
        this.key = key;
        this.edge = wallEdge(v.b, zs);
      }
      const at = (x: number) => this.edge[Math.round(((x + LONG / 2) / LONG) * 78)];
      this.wall.update(
        (x, y, z) => [x, y, z + at(x) * X * phi(y)],
        (x, y, z) => (Math.abs(z) < 0.1 ? 0 : Math.sign(z)) * 0.85 * (at(x) / w2) * (1 - y / WALL.H),
        key,
      );
      const H = WALL.H;
      this.flat.set([[-LONG / 2, H + 0.05, w2 * X], [LONG / 2, H + 0.05, w2 * X]]);
      const push = (x: number) => at(x) * X - WALL.t / 2;
      this.arrows.forEach((a, i) => {
        const x = -v.b / 2 + (v.b * i) / 20;
        const on = v.b > 6 || i % 5 === 0 || (v.b > 3 && i % 2 === 0);
        if (on) aim(a, [x, H - 0.1, push(x) - 1.7], [x, H - 0.1, push(x) - 0.05], 1.3);
        else a.visible = false;
      });
      this.bar.scale.x = v.b;
      this.bar.position.set(0, H - 0.1, push(0) - 1.75);
      const e: V3 = [v.b / 2, H + 0.1, push(v.b / 2) - 1.75];
      this.grab([0.5, H + 0.1, e[2]], [B_MAX / 2, H + 0.1, e[2]], (v.b - 1) / (B_MAX - 1), e);
      this.at('mid', 0, H, at(0) * X + 0.3);
      this.at('two', -LONG / 2 + 2, H, w2 * X);
      this.fit(0, 2.6, this.narrow ? 11.5 : 13, 4.2, { az: 14, el: 24, cz: 0.5 });
    } else {
      const q = squeeze(v.free);
      const out = 0.95 * v.free;
      this.block.update((x, y, z) => [x * (1 + 0.1), y * (1 - 0.2 * q.ratio), z + (out * (z + 1)) / 2], (_x, _y, z) => (z > -2 ? 0.55 : 0), v.free.toFixed(3));
      const top = 2 * (1 - 0.2 * q.ratio);
      this.cap.position.set(0, top + 0.11, out / 2);
      aim(this.press, [0, top + 1.3, out / 2], [0, top + 0.24, out / 2], 1.8);
      const zp = 1.07 + out;
      this.plate.position.set(0, 1.15, zp);
      this.hold.forEach((a, i) => aim(a, [i % 2 ? 0.55 : -0.55, i > 1 ? 1.3 : 0.55, zp + 0.06 + (1.15 * q.sz) / 30], [i % 2 ? 0.55 : -0.55, i > 1 ? 1.3 : 0.55, zp + 0.06], 1.3));
      this.grab([1.35, 1.9, 1.07], [1.35, 1.9, 2.02], v.free);
      this.at('sz', 0, 0.5, zp + 0.2 + (1.1 * q.sz) / 30);
      this.at('s', 0, top + 1.3, out / 2);
      this.fit(0.1, 1.45, 2.1, 2.2, { az: -48, el: 14, cz: 0.4 });
    }
  }
  private key = '';
  private edge: number[] = [];
}

const LINE = Array.from({ length: 39 }, (_, i) => [1 + i / 2, wallRatio(1 + i / 2) * 100] as [number, number]);
const mm2 = wall2D() * 1000;

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = wallRatio(v.b);
    const h2 = how(`2D の答え ${f(mm2, 1)} mm`, [
      ['考え方', '奥行き 1 m の片持ちの梁。となりも同じように押されている、とみなす'],
      ['計算', `荷重 ${WALL.p} kN/m × 高さ 5³ ÷ (3 × 曲がりにくさ) = ${f(mm2, 1)} mm`],
    ]);
    const h3 = how(`真ん中の動き ${f(r * mm2, 1)} mm`, [
      ['考え方', '押されていない所も、板のつながりで一緒に支える'],
      ['計算', `板の釣り合いを解くと、2D の ${f(r * 100)}%。${f(mm2, 1)} × ${f(r, 2)} = ${f(r * mm2, 1)} mm`],
    ], '縦の形を片持ちの梁の形に決めて、奥行きの形を解いた近似です。');
    return {
      done: v.b >= 19,
      grip: { label: '押す範囲の幅', text: `${f(v.b, 1)} m、2D の ${f(r * 100)}%`, t: (v.b - 1) / (B_MAX - 1), hintText: 'つかんで広げる', onMove: (t: number) => set({ b: 1 + t * (B_MAX - 1) }) },
      tags: <Mark id="mid" h={h3} ask={ask} tone="comp" dy={26}>{f(r * mm2, 1)} mm</Mark>,
      graph: (
        <Graph
          label={`押す幅 ${f(v.b, 1)} m で、動きは 2D の ${f(r * 100)}%`}
          xMax={20.5}
          yMax={115}
          xTicks={[[0, '0'], [5, '5'], [10, '10'], [15, '15'], [20, '20 m']]}
          yTicks={[[0, '0'], [50, '50'], [100, '100%']]}
          lines={[{ pts: [[0, 100], [30, 100]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...LINE.filter(([x]) => x < v.b), [v.b, r * 100]], color: COL.comp }]}
          dots={[{ at: [v.b, r * 100], color: COL.gold }]}
          marks={[{ at: [0, 100], dx: 8, dy: 5, node: <Num h={h2} ask={ask}>2D の答え {f(mm2, 1)} mm</Num> }]}
          yTitle={<Num h={h3} ask={ask} tone="comp">2D の {f(r * 100)}%</Num>}
          xTitle={<Num h={given(`押す幅 ${f(v.b, 1)} m`, 'つかんで決めた、荷重の幅')} ask={ask}>幅 {f(v.b, 1)} m</Num>}
        />
      ),
    };
  }
  const q = squeeze(v.free);
  const hz = how(`奥行きの応力 ${f(q.sz)} N/mm²`, [
    ['自由なら', `上から ${SQUEEZE.s} で押すと、奥行きに ${SQUEEZE.nu} × ${SQUEEZE.s} ÷ 硬さ だけふくらむ`],
    ['止めると', `ふくらみの ${f((1 - v.free) * 100)}% を押し戻す応力: ${SQUEEZE.nu} × ${SQUEEZE.s} × ${f(1 - v.free, 2)} = ${f(q.sz)} N/mm²`],
  ]);
  const hy = how(`縮みは、自由なときの ${f(q.ratio * 100)}%`, [['計算', `1 − ${SQUEEZE.nu}² × 止めている割合 ${f(1 - v.free, 2)} = ${f(q.ratio, 2)}`]], '奥行きを止めると、上下にも硬くなります。鋼で約 1 割、土ではもっと大きな差になります。');
  return {
    done: v.free >= 0.99,
    grip: { label: '押さえの板の位置', text: `ふくらみの ${f(v.free * 100)}% を許す。奥行きの応力 ${f(q.sz)}`, t: v.free, hintText: '手前へ離す', onMove: (t: number) => set({ free: t > 0.92 ? 1 : t }) },
    tags: (
      <>
        <Mark id="s" h={given(`上から ${SQUEEZE.s} N/mm²`, '塊を押す応力')} ask={ask} tone="dim" dy={-18}>{SQUEEZE.s} N/mm²</Mark>
        {q.sz > 1 && <Label id="sz" dy={34}>押さえる力</Label>}
      </>
    ),
    graph: (
      <Graph
        label={`奥行きの応力 ${f(q.sz)}`}
        xMax={105}
        yMax={36}
        xTicks={[[0, '0'], [50, '50'], [100, '100%']]}
        yTicks={[[0, '0'], [10, '10'], [20, '20'], [30, '30']]}
        lines={[{ pts: [[0, 30], [v.free * 100, q.sz]], color: COL.comp }]}
        dots={[{ at: [v.free * 100, q.sz], color: COL.gold }]}
        marks={[
          { at: [0, 30], dx: 12, dy: -30, node: <Tag>平面ひずみ(止める)</Tag> },
          ...(v.free > 0.97 ? [{ at: [100, 0] as [number, number], dx: 4, dy: -100, node: <Tag>平面応力(自由)</Tag> }] : []),
        ]}
        yTitle={<Num h={hz} ask={ask} tone="comp">奥行きの応力 {f(q.sz)}</Num>}
        xTitle={<Num h={hy} ask={ask}>縮み {f(q.ratio * 100)}%</Num>}
      />
    ),
  };
}

const check = (wallEdge(1e-3, [0], { H: 1, t: 0.01, E: (12 * 0.91) / 1e-6, nu: 0.3, p: 1 })[0] / 1e-3 / 0.168 - 1) * 100;
const def: Def<V> = {
  id: 'dim',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'right'],
  view,
  waysTitle: '報告書で「2D」とあったら、ここを見る',
  outLabel: '向いている物',
  ways: [
    { title: '平面ひずみ', out: '長く続く壁・トンネル・盛土。奥行きには伸びない', check: '荷重も奥行きに続いているか。端や角、荷重が一部だけの所を 2D で見ていないか' },
    { title: '平面応力', out: '薄い板を、面の向きに引いたり押したりする物', check: '板の面の外へ曲がらないか。厚さの向きに力がかかっていないか' },
    { title: '軸対称', out: '丸いタンクや管。1つの断面をぐるりと回した形', check: '荷重も、ぐるりと同じか。片側だけの風や地震には、そのままでは使えない' },
  ],
  syms: syms({
    s: ['奥行きの応力', '止めたことで出る、奥行きの向きの応力'],
    n: ['ポアソン比', '押した向きに縮むとき、直角の向きにどれだけふくらむか。鋼は 0.3、コンクリートは約 0.2'],
    p: ['押す応力', '上から押す応力。図では 100 N/mm²'],
    e: ['押した向きの縮み', '長さに対する縮みの割合'],
    E: ['硬さ(ヤング率)', '同じ応力で、どれだけ縮みにくいか'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>奥行きを止める(平面ひずみ)と、ふくらむ分を押し戻す応力が出て、押した向きの縮みも減ります。</p>
      {eq(String.raw`${s('s', String.raw`\sigma_z`)}=${s('n', String.raw`\nu`)}\,${s('p', String.raw`\sigma_y`)}\qquad ${s('e', String.raw`\varepsilon_y`)}=\dfrac{(1-${s('n', String.raw`\nu`)}^2)\,${s('p', String.raw`\sigma_y`)}}{${s('E', 'E')}}`)}
      <p>自由にふくらめる(平面応力)なら、奥行きの応力は 0 で、縮みは次のとおりです。</p>
      {eq(String.raw`${s('s', String.raw`\sigma_z`)}=0\qquad ${s('e', String.raw`\varepsilon_y`)}=\dfrac{${s('p', String.raw`\sigma_y`)}}{${s('E', 'E')}}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>荷重の幅を長くすると、2D の答え(片持ちの梁)に一致します。幅 {f(B_MAX)} m で {f(wallRatio(20) * 100)}%。</li>
        <li>1点で押したときの動きは、無限に長い片持ちの板の答え(ティモシェンコの表の 0.168)より {f(Math.abs(check))}% 小さく出ます。縦の形を1つに決めた近似の差です。</li>
      </ul>
      <p className="font-bold">入れていないこと: 壁の端、ひび割れ、根元の地盤の動き、せん断の変形。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['S. P. Timoshenko, S. Woinowsky-Krieger『Theory of Plates and Shells』第2版(1959年)', 'O. C. Zienkiewicz ほか『The Finite Element Method: Its Basis and Fundamentals』']} old={[['前の形の映像(3章)', 'ch-3-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
