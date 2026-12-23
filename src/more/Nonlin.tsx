import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { ARC, ARC_JUMP, ARC_LINE, ARC_TOP, arc, iterate } from './calc-fem.ts';
import { PU, beamLine, beamShape, beamStress } from './calc-real.ts';
import { read } from './calc-shape.ts';
import { Body, FRAME, Path, TopicShow, aim, bend, box, cyl, hBeam, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  P: number;
  u: number;
  top: number;
}
const V0: V = { P: 450, u: 0, top: 0 };
const PM = 760;
const L = 6;
const D = 0.55 / 16;
/** 図2: 横は 1 m = 0.7、高さは 3 倍 */
const KX = 0.7;
const KY = 0.7 * 3;
const UM = 1.09;

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(L, 0.6, 0.3, 0.035, 0.03, 90));
  private load = arrow(C.load);
  private bars = [0, 1].map(() => new Body([{ x: [0, 1], y: [-0.07, 0.07], z: [-0.25, 0.25], n: [20, 1, 1] }]));
  private old = new Path(3, COL.gold, true);
  private push = arrow(C.load);
  private hub = cyl(0.13, 0.7, FRAME);
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.15);
    const [a, b] = [support('pin', 0.5, 0.6), support('roll', 0.5, 0.6)];
    a.position.set(0.1, -0.32, 0);
    b.position.set(L - 0.1, -0.32, 0);
    this.fig(1).add(this.beam.group, this.load, a, b);
    this.hub.rotation.x = Math.PI / 2;
    const x = ARC.a * KX;
    this.fig(2).add(...this.bars.map((q) => q.group), this.old.obj, this.push, this.hub, box(0.6, 1.6, 1, FRAME, -x - 0.3, -0.35), box(0.6, 1.6, 1, FRAME, x + 0.3, -0.35));
    this.old.set([[-x, 0, 0.3], [0, ARC.h * KY, 0.3], [x, 0, 0.3]]);
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const over = Math.max(0, v.P - PU) / (PM - PU);
      const P = Math.min(v.P, PU * 0.999);
      const y = beamShape(P);
      // 耐力を超えたら、真ん中で折れ続ける形(つり合う形はない)
      const w = (x: number) => read(y, x / L) * D + (over > 0 ? 0.5 * (1 - Math.abs((2 * x) / L - 1)) : 0);
      const memo = new Map<number, (q: number) => number>();
      this.beam.update(
        bend(w, 0.03),
        (x, q) => {
          let g = memo.get(x);
          if (!g) memo.set(x, (g = beamStress(P, x / L)));
          return g(q * 1000);
        },
        `${v.P.toFixed(1)}`,
      );
      const y0 = 0.34 - w(L / 2);
      const len = (p: number) => 0.3 + (1.5 * p) / PM;
      aim(this.load, [L / 2, y0 + len(v.P), 0], [L / 2, y0, 0], 1.7);
      this.grab([L / 2, 0.3 + len(V0.P), 0.1], [L / 2, 0.3 + len(PM), 0.1], (v.P - V0.P) / (PM - V0.P), [L / 2, y0 + len(v.P), 0.1]);
      this.at('P', L / 2, y0 + len(v.P) * 0.45);
      this.at('ng', L / 2, -0.5 - w(L / 2));
      this.fit(L / 2, 0.45, 3.6, 1.75, { az: 12, el: 8 });
    } else {
      const X = ARC.a * KX;
      const y = (ARC.h - v.u) * KY;
      const len = Math.hypot(ARC.a, ARC.h - v.u);
      const strain = 1 - len / Math.hypot(ARC.a, ARC.h);
      this.bars.forEach((b, i) => {
        const k = i ? -1 : 1;
        const t = Math.atan2(y, X);
        const l = Math.hypot(X, y);
        b.update((x, q, z) => [k * (-X + x * l * Math.cos(t) - q * Math.sin(t)), x * l * Math.sin(t) + q * Math.cos(t), z], () => (0.8 * strain) / 0.005, v.u.toFixed(4));
      });
      this.hub.position.set(0, y, 0);
      const P = arc(v.u);
      const k = 1.3 / ARC_TOP[1];
      if (P >= 0) aim(this.push, [0, y + 0.2 + P * k, 0], [0, y + 0.2, 0], 1.7);
      else aim(this.push, [0, y - 0.2 + P * k, 0], [0, y - 0.2, 0], 1.7);
      this.grab([0, ARC.h * KY, 0.4], [0, (ARC.h - UM) * KY, 0.4], v.u / UM);
      this.at('P', 0, P >= 0 ? y + 0.2 + P * k * 0.6 : y - 0.3 + P * k * 0.6);
      this.fit(0, 0.35, 4.4, 2.0, { az: 8, el: 7 });
    }
  }
}

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = iterate(v.P);
    const h = how(r.ok ? `${r.n} 回直して、つり合った` : '12 回直しても、つり合わない', [
      ['考え方', 'いまの点の傾きで目標の荷重まで進み、実際の線まで戻る。これを繰り返す'],
      ['つり合いのずれ', `${r.left.slice(0, 7).map((x) => f(Math.max(0, x))).join(' → ')}${r.left.length > 7 ? ' → …' : ''} kN`],
      ['結果', r.ok ? `ずれが 1 kN より小さくなったので、収束` : `梁が受けられるのは ${f(PU)} kN まで。残りの ${f(v.P - PU)} kN は、どこまで曲がっても減らない`],
    ]);
    return {
      done: v.P > PU + 5,
      grip: { vertical: true, label: '荷重', text: `${f(v.P)} kN。${r.ok ? `${r.n} 回で収束` : 'つり合わない'}`, t: (v.P - V0.P) / (PM - V0.P), hintText: '上へ増やす', onMove: (t: number) => set({ P: V0.P + t * (PM - V0.P) }) },
      tags: (
        <>
          <Mark id="P" h={given(`荷重 ${f(v.P)} kN`, 'つかんで決めた、目標の荷重')} ask={ask} dx={56}>{f(v.P)} kN</Mark>
          {!r.ok && <Label id="ng" tone="yield" dy={18}>つり合わない</Label>}
        </>
      ),
      graph: (
        <Graph
          label={`${f(v.P)} kN で、${r.ok ? `${r.n} 回で収束` : 'つり合わない'}`}
          xMax={26}
          yMax={860}
          xTicks={[[0, '0'], [10, '10'], [20, '20 mm']]}
          yTicks={[[0, '0'], [200, '200'], [400, '400'], [600, '600']]}
          lines={[
            { pts: [...beamLine, [80, PU]], color: COL.dim, width: 2.5 },
            { pts: [[0, v.P], [30, v.P]], color: COL.gold, dash: '7 5', width: 2 },
            { pts: r.path.slice(0, 9), color: r.ok ? COL.comp : COL.red, width: 2 },
          ]}
          dots={r.ok ? [{ at: [r.d, v.P], color: COL.gold }] : []}
          marks={[{ at: [26, PU], dy: 5, right: true, node: <Num h={how(`耐力 ${f(PU)} kN`, [['意味', '断面の全部が降伏する荷重。灰色の線は、ここより上へ行かない']])} ask={ask} tone="yield">耐力 {f(PU)}</Num> }]}
          yTitle={<Num h={h} ask={ask} tone={r.ok ? 'comp' : 'yield'}>{r.ok ? `直した回数 ${r.n}` : '収束せず'}</Num>}
          xTitle={<Tag>たわみ</Tag>}
        />
      ),
    };
  }
  const P = arc(v.u);
  const h = how(`要る力 ${f(P)} kN`, [
    ['棒の縮み', `頂上を ${f(v.u * 1000)} mm 押すと、2本の棒が縮んで押し返す`],
    ['縦の分け前', '棒が寝てくると、押し返す力の縦の分が減る。水平になると 0'],
    ['いま', P >= 0 ? `${f(P)} kN で押す` : `${f(-P)} kN で引き止める(棒は、自分で下へ行こうとする)`],
  ]);
  const past = v.top > 0.3;
  return {
    done: v.u >= 0.5,
    grip: { vertical: true, label: '頂上の位置', text: `${f(v.u * 1000)} mm 下げて、要る力 ${f(P)} kN`, t: v.u / UM, hintText: '下へ押す', onMove: (t: number) => set({ u: t * UM, top: Math.max(v.top, t * UM) }) },
    tags: <Mark id="P" h={h} ask={ask} tone={P < 0 ? 'tens' : 'comp'} dx={56}>{f(P)} kN</Mark>,
    graph: (
      <Graph
        label={`${f(v.u * 1000)} mm 下げて、要る力 ${f(P)} kN`}
        xMax={1150}
        yMin={-190}
        yMax={250}
        xTicks={[[0, '0'], [500, '500'], [1000, '1,000 mm']]}
        yTicks={[[-150, '−150'], [0, '0'], [150, '150']]}
        lines={[
          ...(past ? [{ pts: [ARC_TOP, [ARC_JUMP, ARC_TOP[1]]] as [number, number][], color: COL.red, dash: '7 5', width: 2 }] : []),
          { pts: [...ARC_LINE.filter(([x]) => x < v.top * 1000), ...(v.u >= v.top ? [[v.u * 1000, P] as [number, number]] : [])], color: COL.comp },
        ]}
        dots={[...(past ? [{ at: ARC_TOP, color: COL.red, r: 5 }] : []), { at: [v.u * 1000, P], color: COL.gold }]}
        marks={past ? [{ at: [ARC_TOP[0] + 60, ARC_TOP[1]], dy: -30, right: false, node: <Num h={how(`頂上 ${f(ARC_TOP[1])} kN`, [['荷重で刻むと', `${f(ARC_TOP[1])} kN を少しでも超えると、近くにつり合う形がない`], ['飛ぶ先', `反対側へ反った形(${f(ARC_JUMP)} mm)まで、一気に移る`]], '下り坂も追うには、動きで刻むか、弧長法を使います。')} ask={ask} tone="yield">荷重で刻むと、ここで飛ぶ</Num> }] : []}
        yTitle={<Num h={h} ask={ask} tone="comp">要る力 {f(P)} kN</Num>}
        xTitle={<Num h={given(`下げた量 ${f(v.u * 1000)} mm`, 'つかんで決めた、頂上の動き')} ask={ask}>下げた {f(v.u * 1000)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'nonlin',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'top'],
  view,
  waysTitle: '「収束した」「止まった」の、どちらも理由を見る',
  outLabel: '意味',
  ways: [
    { title: '収束した', out: '選んだ形の近くで、力がつり合った。正しいかどうかは別', check: 'ずれの許す大きさ(ふつう 0.5% ほど)。刻みを半分にしても、答えが同じか' },
    { title: '途中で止まった', out: '耐力に届いたか、計算が苦手な所で止まったか', check: '最後の形を見る。降伏や座屈が広がっているか。1つの要素だけが、つぶれていないか' },
    { title: 'その先まで進んだ', out: '頂上を越えた後。動きで刻むか、弧長法が要る', check: '頂上の荷重を読んだか。最後の荷重を、耐力と読み違えていないか' },
  ],
  syms: syms({
    K: ['いまの点の傾き', '少し動かすのに要る力(接線の硬さ)'],
    d: ['次に動かす量', '1回の直しで進む、たわみ'],
    P: ['目標の荷重', 'つかんで決めた荷重'],
    F: ['受け止めている力', 'いまの形で、梁が出している力'],
    Q: ['頂上を押す力', '2本の棒とつり合う力'],
    E: ['棒の硬さ × 断面積', `${f(ARC.EA)} kN`],
    l: ['棒の、はじめの長さ', '約 5.02 m'],
    m: ['棒の、いまの長さ', '頂上が下がると変わる'],
    y: ['頂上の、いまの高さ', '水平の線からの高さ。下へ越えると負'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>1回の直し(ニュートン・ラフソン法)。右辺が、つり合いのずれです。</p>
      {eq(String.raw`${s('K', 'K_t')}\,${s('d', String.raw`\Delta u`)}=${s('P', 'P')}-${s('F', 'F(u)')}`)}
      <p>浅いアーチで、頂上を押す力。</p>
      {eq(String.raw`${s('Q', 'P')}=2\,${s('E', 'EA')}\,\dfrac{${s('l', 'L_0')}-${s('m', 'L')}}{${s('l', 'L_0')}}\cdot\dfrac{${s('y', 'y')}}{${s('m', 'L')}}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 灰色の線は「鋼の降伏と耐力」の梁と同じ計算です。耐力の手前では {iterate(690).n} 回、500 kN では {iterate(500).n} 回で収束します。</li>
        <li>図2: 頂上は {f(ARC_TOP[0])} mm で {f(ARC_TOP[1])} kN。棒が水平になる 500 mm で、要る力は 0 になります。</li>
      </ul>
      <p className="font-bold">入れていないこと: 図2 の棒の座屈と降伏、支えの動き、揺れの影響。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['M. A. Crisfield『Non-linear Finite Element Analysis of Solids and Structures』第1巻(1991年)', 'K. J. Bathe『Finite Element Procedures』']} old={[['前の形の映像(11章)', 'ch-11-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
