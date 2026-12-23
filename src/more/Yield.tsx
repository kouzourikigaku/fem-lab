import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { FIX, FY, PU, PY, SHAPE, W1, W2, beamD, beamLine, beamLinear, beamShape, beamStress, fixed } from './calc-real.ts';
import { Z6, read } from './calc-shape.ts';
import { Body, FRAME, TopicShow, aim, bend, box, cyl, hBeam, man, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  P: number;
  w: number;
}
const V0: V = { P: 300, w: 120 };
const [P0, WMIN] = [V0.P, 60];
const L = 6;
const D = 0.55 / 16;

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(L, 0.6, 0.3, 0.035, 0.03, 90));
  private load = arrow(C.load);
  private fix = new Body(hBeam(L, 0.6, 0.3, 0.035, 0.03, 90));
  private sand = new Body([{ x: [0, L], y: [0, 1], z: [-0.24, 0.24], n: [48, 1, 1] }], { color: '#c79a5b', rough: 0.95 });
  private hinges = [0.03, L / 2, L - 0.03].map((x) => {
    const c = cyl(0.13, 0.42, '#e11d48', x);
    c.rotation.x = Math.PI / 2;
    return c;
  });
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.15);
    const [a, b] = [support('pin', 0.5, 0.6), support('roll', 0.5, 0.6)];
    a.position.set(0.1, -0.32, 0);
    b.position.set(L - 0.1, -0.32, 0);
    this.fig(1).add(this.beam.group, this.load, a, b, man(-1, -1.15, 1.1));
    this.fig(2).add(this.fix.group, this.sand.group, ...this.hinges, box(0.5, 2.4, 1, FRAME, -0.26, 0.05), box(0.5, 2.4, 1, FRAME, L + 0.26, 0.05));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const y = beamShape(v.P);
      const w = (x: number) => read(y, x / L) * D;
      const memo = new Map<number, (q: number) => number>();
      this.beam.update(
        bend(w, 0.03),
        (x, q) => {
          let g = memo.get(x);
          if (!g) memo.set(x, (g = beamStress(v.P, x / L)));
          return g(q * 1000);
        },
        v.P.toFixed(1),
      );
      const y0 = 0.34 - w(L / 2);
      const len = (P: number) => 0.3 + (1.5 * P) / PU;
      aim(this.load, [L / 2, y0 + len(v.P), 0], [L / 2, y0, 0], 1.7);
      this.grab([L / 2, 0.3 + len(P0), 0.1], [L / 2, 0.3 + len(PU), 0.1], (v.P - P0) / (PU - P0), [L / 2, y0 + len(v.P), 0.1]);
      this.at('P', L / 2, y0 + len(v.P) * 0.45);
      this.fit(L / 2, 0.55, 3.8, 1.75, { az: 12, el: 8 });
    } else {
      const r = fixed(v.w);
      const k = 0.5 / 12.8;
      const w = (x: number) => r.shape(Math.max(0, Math.min(1, x / L))) * k;
      const map = bend(w, 0.03);
      const memo = new Map<number, number>();
      this.fix.update(
        map,
        (x, q) => {
          let m = memo.get(x);
          if (m === undefined) memo.set(x, (m = r.m(x / L) / FIX.Mp));
          return Math.sign(m) * beamStress(PU * Math.abs(m), 0.5)(q * 1000);
        },
        v.w.toFixed(1),
      );
      const h = v.w * 0.0019;
      this.sand.update((x, y, z) => { const p = map(x, 0.31, 0); return [p[0], p[1] + y * h, z]; }, undefined, v.w.toFixed(1));
      this.hinges.forEach((g, i) => {
        g.visible = r.stage >= (i === 1 ? 2 : 1);
        if (i === 1) g.position.y = -w(L / 2);
      });
      this.grab([L * 0.72, 0.3 + WMIN * 0.0019, 0.2], [L * 0.72, 0.3 + W2 * 0.0019, 0.2], (v.w - WMIN) / (W2 - WMIN));
      this.at('end', 0.1, -0.35, 0.2);
      this.at('mid', L / 2, -0.35 - w(L / 2), 0.2);
      this.fit(L / 2, 0.35, 3.7, 1.55, { az: 12, el: 8 });
    }
  }
}

const WL: [number, number][] = [[0, 0], [fixed(W1).defl, W1], [fixed(W2).defl, W2]];
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const d = beamD(v.P);
    const dl = beamLinear(v.P);
    const hy = how(`降伏が始まる荷重 ${f(PY)} kN`, [
      ['断面のいちばん外が 235 になる曲げ', `${FY} × 断面係数 ${f(Z6 / 1e6, 2)} × 10⁶ mm³ = ${f((PY * L) / 4)} kN·m`],
      ['荷重にすると', `4 × ${f((PY * L) / 4)} ÷ ${L} = ${f(PY)} kN`],
    ]);
    const hu = how(`耐力 ${f(PU)} kN`, [
      ['断面の全部が降伏した曲げ', `降伏が始まる曲げの ${f(SHAPE, 2)} 倍(この H形の断面の形で決まる)`],
      ['荷重にすると', `${f(PY)} × ${f(SHAPE, 2)} = ${f(PU)} kN。これより上では、つり合う形がない`],
    ]);
    const hd = how(`たわみ ${f(d, 1)} mm`, [
      ['線形の計算', `荷重 × 長さ³ ÷ (48 × 硬さ × 曲がりにくさ) = ${f(dl, 1)} mm`],
      ['降伏を入れると', `降伏した所は力が増えない。その分、曲がりが増えて ${f(d, 1)} mm`],
    ]);
    return {
      done: v.P >= PU * 0.997,
      grip: { vertical: true, label: '荷重', text: `${f(v.P)} kN、たわみ ${f(d, 1)} mm`, t: (v.P - P0) / (PU - P0), hintText: '上へ増やす', onMove: (t: number) => set({ P: P0 + t * (PU - P0) }) },
      tags: <Mark id="P" h={given(`荷重 ${f(v.P)} kN`, 'つかんで決めた、真ん中の荷重')} ask={ask} dx={56}>{f(v.P)} kN</Mark>,
      graph: (
        <Graph
          label={`荷重 ${f(v.P)} kN で、たわみ ${f(d, 1)} mm`}
          xMax={18}
          yMax={820}
          xTicks={[[0, '0'], [5, '5'], [10, '10'], [15, '15 mm']]}
          yTicks={[[0, '0'], [200, '200'], [400, '400'], [600, '600']]}
          lines={[
            { pts: [[0, PU], [30, PU]], color: COL.red, dash: '7 5', width: 2 },
            { pts: [[0, 0], [beamLinear(900), 900]], color: COL.dim, dash: '3 5', width: 2 },
            { pts: [...beamLine.filter(([, P]) => P < v.P), [d, v.P]], color: COL.comp },
          ]}
          dots={[...(v.P > PY ? [{ at: [beamD(PY), PY] as [number, number], color: COL.red, r: 5 }] : []), { at: [d, v.P], color: COL.gold }]}
          marks={[
            { at: [0, PU], dx: 8, dy: -31, node: <Num h={hu} ask={ask} tone="yield">耐力 {f(PU)}</Num> },
            ...(v.P > PY ? [{ at: [beamD(PY), PY] as [number, number], dx: 12, dy: 4, right: false, node: <Num h={hy} ask={ask} tone="dim">降伏の始まり {f(PY)}</Num> }] : []),
          ]}
          yTitle={<Num h={hd} ask={ask} tone="comp">たわみ {f(d, 1)} mm</Num>}
          xTitle={<Num h={how(`線形の計算なら ${f(dl, 1)} mm`, [['比例のまま', `${f(v.P)} kN まで、降伏しないとして延ばした値(点線)`]])} ask={ask} tone="dim">線形 {f(dl, 1)} mm</Num>}
        />
      ),
    };
  }
  const r = fixed(v.w);
  const pct = (m: number) => f((m / FIX.Mp) * 100);
  const he = how(`端の曲げ ${f(r.end)} kN·m`, [
    ['降伏するまで', `重さ × 長さ² ÷ 12 = ${f(v.w)} × 36 ÷ 12 = ${f((v.w * 36) / 12)} kN·m`],
    ['断面の全部が降伏すると', `${f(FIX.Mp)} kN·m で止まる。いまは、その ${pct(r.end)}%`],
  ]);
  const hm = how(`真ん中の曲げ ${f(r.mid)} kN·m`, [['合計から引く', `重さ × 長さ² ÷ 8 = ${f((v.w * 36) / 8)}。端の ${f(r.end)} を引いて ${f(r.mid)} kN·m`], ['降伏する曲げと比べると', `${f(FIX.Mp)} の ${pct(r.mid)}%`]]);
  const h2 = how(`耐力 ${f(W2)} kN/m`, [['端と真ん中が、どちらも限界', `重さ × 長さ² ÷ 8 = 2 × ${f(FIX.Mp)} になる重さ`], ['計算', `16 × ${f(FIX.Mp)} ÷ 36 = ${f(W2)} kN/m。端の降伏 ${f(W1)} の ${f(W2 / W1, 2)} 倍`]]);
  const h1 = how(`端が降伏する重さ ${f(W1)} kN/m`, [['計算', `12 × ${f(FIX.Mp)} ÷ 36 = ${f(W1)} kN/m`]]);
  return {
    done: v.w >= W2 * 0.995,
    grip: { vertical: true, label: '重さ', text: `${f(v.w)} kN/m。端 ${pct(r.end)}%、真ん中 ${pct(r.mid)}%`, t: (v.w - WMIN) / (W2 - WMIN), hintText: '上へ増やす', onMove: (t: number) => set({ w: WMIN + t * (W2 - WMIN) }) },
    tags: (
      <>
        <Mark id="end" h={he} ask={ask} tone={r.stage >= 1 ? 'yield' : 'dim'} dy={-4} dx={24}>端 {pct(r.end)}%</Mark>
        <Mark id="mid" h={hm} ask={ask} tone={r.stage >= 2 ? 'yield' : 'dim'} dy={24}>真ん中 {pct(r.mid)}%</Mark>
      </>
    ),
    graph: (
      <Graph
        label={`重さ ${f(v.w)} kN/m で、たわみ ${f(r.defl, 1)} mm`}
        xMax={14}
        yMax={560}
        xTicks={[[0, '0'], [5, '5'], [10, '10 mm']]}
        yTicks={[[0, '0'], [200, '200'], [400, '400']]}
        lines={[{ pts: [[0, W2], [30, W2]], color: COL.red, dash: '7 5', width: 2 }, { pts: [...WL.filter(([, w]) => w < v.w), [r.defl, v.w]], color: COL.comp }]}
        dots={[...(r.stage ? [{ at: WL[1], color: COL.red, r: 5 }] : []), { at: [r.defl, v.w], color: COL.gold }]}
        marks={[
          { at: [0, W2], dx: 8, dy: -31, node: <Num h={h2} ask={ask} tone="yield">耐力 {f(W2)}</Num> },
          ...(r.stage ? [{ at: WL[1], dx: 12, dy: 4, right: false, node: <Num h={h1} ask={ask} tone="dim">端が降伏 {f(W1)}</Num> }] : []),
        ]}
        yTitle={<Num h={given(`重さ ${f(v.w)} kN/m`, 'つかんで決めた、長さ 1 m あたりの重さ')} ask={ask}>重さ {f(v.w)} kN/m</Num>}
        xTitle={<Num h={how(`たわみ ${f(r.defl, 1)} mm`, [['端が降伏するまで', '両端を固定した梁の式(重さ × 長さ⁴ ÷ 384 ÷ 硬さ)'], ['その後', '増えた分の重さは、両端がピンの梁として受ける']])} ask={ask} tone="comp">たわみ {f(r.defl, 1)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'yield',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'top'],
  view,
  waysTitle: '「降伏」と書かれていたら、どの計算かを見る',
  outLabel: '分かること',
  ways: [
    { title: '線形の計算', out: '最初に降伏する荷重まで。その先は、応力が降伏の値を超えて出る', check: '超えた値を、そのまま実物の応力と読んでいないか' },
    { title: '降伏を入れた計算', out: '降伏の広がりと、耐力', check: '鋼の性質(降伏の値・その後の硬さ)と、変形の大きさ。ひずみが大きすぎないか' },
    { title: '手計算の耐力', out: '断面の全部が降伏する曲げと、つり合いから出す荷重', check: '板が先に座屈しないか。せん断や押す力が、同じ所に重ならないか' },
  ],
  syms: syms({
    My: ['降伏が始まる曲げ', '断面のいちばん外が、降伏の応力になる曲げ'],
    Mp: ['断面の全部が降伏する曲げ', `この断面では ${f(FIX.Mp)} kN·m`],
    fy: ['降伏の応力', `${FY} N/mm²`],
    Z: ['断面係数', `いちばん外の応力を出すための値。${f(Z6 / 1e6, 2)} × 10⁶ mm³`],
    Zp: ['塑性断面係数', '断面の全部が降伏したときの値。この H形では、断面係数の 1.12 倍'],
    w1: ['端が降伏する重さ', '両端の断面の全部が降伏したとき'],
    w2: ['耐力', '端と真ん中の3か所が降伏したとき'],
    L: ['長さ', '6 m'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>断面: 降伏の始まりと、全部の降伏。比は断面の形だけで決まり、この H形では 1.12 倍です。</p>
      {eq(String.raw`${s('My', 'M_y')}=${s('fy', String.raw`f_y`)}\,${s('Z', 'Z')}\qquad ${s('Mp', 'M_p')}=${s('fy', String.raw`f_y`)}\,${s('Zp', 'Z_p')}`)}
      <p>両端を固定した梁: 端の降伏と、耐力。</p>
      {eq(String.raw`${s('w1', 'w_1')}=\dfrac{12\,${s('Mp', 'M_p')}}{${s('L', 'L')}^2}\qquad ${s('w2', 'w_2')}=\dfrac{16\,${s('Mp', 'M_p')}}{${s('L', 'L')}^2}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 断面を細かい層に分けて、どこが降伏したかを積み上げました。降伏の始まり {f(PY)} kN と耐力 {f(PU)} kN は、手計算の式と一致します。</li>
        <li>図2: 端の降伏と耐力の比は、教科書の 16 ÷ 12 = 1.33 です。</li>
      </ul>
      <p className="font-bold">入れていないこと: 降伏の後に鋼が強くなる分、板の座屈、横倒れ、せん断の影響。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['日本建築学会『鋼構造塑性設計指針』', 'W. F. Chen, D. J. Han『Plasticity for Structural Engineers』']} old={[['前の形の映像(7章)', 'ch-7-2']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
