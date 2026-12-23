import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num, Tag } from '../ui/fig.tsx';
import Topic, { Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { ES, H6, I6, LEGS, PIPE, Z6, flange, pipe, shearShare } from './calc-shape.ts';
import { Body, DARK, TopicShow, aim, bend, box, group, hBeam, man, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  L: number;
  e: number;
  a: number;
}
const V0: V = { L: 12, e: 10, a: 475 };
const [LMAX, LMIN] = [12, 2];
const [AMAX, AMIN] = [475, 250];
/** 図2 の縮尺: 100 mm = 1 */
const U = 0.01;

class Show extends TopicShow<V> {
  private beam = new Body(hBeam(1, 0.6, 0.3, 0.05, 0.04, 60));
  private load = arrow(C.load);
  private sup = [support('pin', 0.5, 0.45), support('roll', 0.5, 0.45)];
  private top = new Body([{ x: [-1.5, 1.5], y: [2.8, 3], z: [-2, 2], n: [60, 2, 4] }]);
  private rest = new Body([
    { x: [-0.06, 0.06], y: [-2.8, 2.8], z: [-2, 2], n: [1, 1, 1] },
    { x: [-1.5, 1.5], y: [-3, -2.8], z: [-2, 2], n: [1, 1, 1] },
  ]);
  private legs = [box(0.12, 1.1, 4, DARK), box(0.12, 1.1, 4, DARK)];
  private unit = group(box(3.1, 1.4, 4, '#4b8d99'), box(3.3, 0.14, 4.2, DARK, 0, -0.75));
  private down = [arrow(C.load), arrow(C.load)];
  private ring = new Body([{ x: [0, 1], y: [0, 1], z: [0, 2.2], n: [72, 10, 2] }]);
  private press = Array.from({ length: 8 }, () => arrow(C.back));
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.05);
    this.fig(1).add(this.beam.group, this.load, ...this.sup, man(-1, -1.05, 1.2));
    this.fig(2).add(this.top.group, this.rest.group, ...this.legs, this.unit, ...this.down);
    this.fig(3).add(this.ring.group, ...this.press);
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const { share } = shearShare(v.L * 1000);
      const D = 0.45;
      const map = bend((q) => D * (share * (1 - Math.abs(2 * q - 1)) + (1 - share) * (3 * Math.min(q, 1 - q) - 4 * Math.min(q, 1 - q) ** 3)), 0.004);
      this.beam.update(
        (x, y, z) => {
          const p = map(x, y, z);
          return [x * v.L, p[1], z];
        },
        (x, y) => (1 - share) * 0.8 * (1 - Math.abs(2 * x - 1)) * (y / 0.3),
        v.L.toFixed(2),
      );
      this.sup[0].position.set(0.12, -0.32, 0);
      this.sup[1].position.set(v.L - 0.12, -0.32, 0);
      aim(this.load, [v.L / 2, 1.7 - D, 0], [v.L / 2, 0.36 - D, 0], 1.6);
      this.grab([LMAX, 0, 0.2], [LMIN, 0, 0.2], (LMAX - v.L) / (LMAX - LMIN));
      this.at('P', v.L / 2, 1.7 - D);
      this.fit(LMAX / 2, 0.15, 6.6, 1.75, { az: 16, el: 10 });
    } else if (fig === 2) {
      const r = flange(v.e);
      const e = v.e * U;
      const arm = r.arm * U;
      const w = (x: number) => {
        const q = Math.max(0, Math.abs(x) - 0.06);
        return arm < 0.01 ? 0 : (0.5 * (q < arm ? q * q * (3 * arm - q) : arm * arm * (3 * q - arm))) / (2 * 1.24 ** 3);
      };
      this.top.update(
        (x, y, z) => [x + (y - 2.9) * ((w(x + 0.01) - w(x - 0.01)) / 0.02), y - w(x), z],
        (x, y) => (y > 2.9 ? -1 : 1) * Math.min(0.9, (r.plate / 156) * Math.max(0, 1 - Math.max(0, Math.abs(x) - 0.06) / Math.max(0.05, arm))),
        v.e.toFixed(1),
      );
      const y0 = 3 - w(e);
      this.legs.forEach((b, i) => b.position.set((i ? 1 : -1) * e, y0 + 0.55, 0));
      this.unit.position.set(0, y0 + 1.95, 0);
      this.down.forEach((a, i) => aim(a, [(i ? 1 : -1) * e, y0 + 0.95, 2.15], [(i ? 1 : -1) * e, y0 + 0.03, 2.15], 1.2));
      this.grab([0.1, y0 + 0.75, 2.2], [1.3, y0 + 0.75, 2.2], (v.e - 10) / (LEGS.eMax - 10));
      this.at('root', -0.9, 2.55, 2);
      this.at('web', 0, -0.6, 2);
      this.fit(0, 1.5, 2.1, 4.2, { az: -22, el: 14, cz: 0 });
    } else {
      const p = pipe(v.a);
      const k = 1 / 100;
      const [a, R] = [v.a * k, PIPE.R * k];
      const A0 = -Math.PI * 0.75;
      const A1 = Math.PI * 0.75;
      this.ring.update(
        (x, y, z) => {
          const t = A0 + (A1 - A0) * x;
          const r = a + (R - a) * y;
          return [r * Math.sin(t), r * Math.cos(t) + 4.2, z];
        },
        (_x, y) => (-0.93 * p.at(v.a + (PIPE.R - v.a) * y)) / p.inner,
        v.a.toFixed(1),
      );
      this.press.forEach((q, i) => {
        const t = -Math.PI * 0.68 + (i * Math.PI * 1.36) / 7;
        aim(q, [(a - 1.1) * Math.sin(t), (a - 1.1) * Math.cos(t) + 4.2, 2.2], [(a - 0.06) * Math.sin(t), (a - 0.06) * Math.cos(t) + 4.2, 2.2], 1.2);
      });
      this.grab([0, 4.2 + AMAX * k, 2.25], [0, 4.2 + AMIN * k, 2.25], (AMAX - v.a) / (AMAX - AMIN));
      this.at('p', 0, 4.4, 2.2);
      this.fit(0, 4.2, 5.4, 5.6, { az: -14, el: 8, cz: 1 });
    }
  }
}

const SH = Array.from({ length: 41 }, (_, i) => [2 + i / 4, shearShare((2 + i / 4) * 1000).share * 100] as [number, number]);
const FL = Array.from({ length: 27 }, (_, i) => [i * 5, flange(i * 5).plate] as [number, number]);
const PI = Array.from({ length: 46 }, (_, i) => [25 + i * 5, pipe(475 - i * 5).ratio] as [number, number]);

function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = shearShare(v.L * 1000);
    const h = how(`せん断の分 ${f(r.share * 100)}%`, [
      ['曲げの分', `荷重 × 長さ³ ÷ (48 × 硬さ × 曲がりにくさ) = ${f(r.db, 2)} mm`],
      ['せん断の分', `荷重 × 長さ ÷ (4 × せん断の硬さ × ウェブの面積) = ${f(r.ds, 2)} mm`],
      ['割合', `${f(r.ds, 2)} ÷ (${f(r.db, 2)} + ${f(r.ds, 2)}) = ${f(r.share * 100)}%`],
    ], '曲げの分は長さの3乗、せん断の分は長さの1乗に比例。だから短いほど、せん断が目立ちます。');
    return {
      done: v.L <= 2.6,
      grip: { label: '梁の長さ', text: `${f(v.L, 1)} m、せん断の分 ${f(r.share * 100)}%`, t: (LMAX - v.L) / (LMAX - LMIN), hintText: 'つかんで短く', onMove: (t: number) => set({ L: LMAX - t * (LMAX - LMIN) }) },
      tags: <Mark id="P" h={given('荷重 450 kN', '真ん中に載せた荷重。長さを変えても同じ')} ask={ask} tone="dim" dx={52}>450 kN</Mark>,
      graph: (
        <Graph
          label={`長さ ${f(v.L, 1)} m で、せん断の分は ${f(r.share * 100)}%`}
          xMax={12.5}
          yMax={70}
          xTicks={[[2, '2'], [4, '4'], [6, '6'], [8, '8'], [12, '12 m']]}
          yTicks={[[0, '0'], [25, '25'], [50, '50%']]}
          lines={[{ pts: [[v.L, r.share * 100], ...SH.filter(([x]) => x > v.L)], color: COL.comp }]}
          dots={[{ at: [v.L, r.share * 100], color: COL.gold }]}
          yTitle={<Num h={h} ask={ask} tone="comp">せん断の分 {f(r.share * 100)}%</Num>}
          xTitle={<Num h={given(`長さ ${f(v.L, 1)} m`, `高さ 0.6 m の ${f(v.L / 0.6, 1)} 倍`)} ask={ask}>長さ {f(v.L, 1)} m</Num>}
        />
      ),
    };
  }
  if (fig === 2) {
    const r = flange(v.e);
    const hp = how(`板の付け根 ${f(r.plate)} N/mm²`, [
      ['片持ちの板', `脚1列 ${LEGS.q} N/mm が、付け根から ${f(r.arm)} mm 離れて載る`],
      ['曲げの応力', `6 × ${LEGS.q} × ${f(r.arm)} ÷ 板の厚さ ${H6.tf}² = ${f(r.plate)} N/mm²`],
    ]);
    const hb = how(`桁の曲げ ${f(r.beam)} N/mm²`, [
      ['桁の曲げ', `2列で ${2 * LEGS.q} kN/m × 6² ÷ 8 = ${f((2 * LEGS.q * 36) / 8)} kN·m`],
      ['応力', `÷ 断面係数 ${f(Z6 / 1e6, 2)} × 10⁶ mm³ = ${f(r.beam)} N/mm²`],
    ], '脚の左右の位置は、この式に出てきません。');
    return {
      done: v.e >= 124,
      grip: { label: '脚の位置', text: `真ん中から ${f(v.e)} mm、板の付け根 ${f(r.plate)}`, t: (v.e - 10) / (LEGS.eMax - 10), hintText: '外へ動かす', onMove: (t: number) => set({ e: 10 + t * (LEGS.eMax - 10) }) },
      tags: <Mark id="root" h={hp} ask={ask} tone="tens" dy={34} dx={-6}>{f(r.plate)}</Mark>,
      graph: (
        <Graph
          label={`脚の位置 ${f(v.e)} mm で、板の付け根は ${f(r.plate)}`}
          xMax={138}
          yMax={175}
          xTicks={[[0, '0'], [50, '50'], [100, '100 mm']]}
          yTicks={[[0, '0'], [50, '50'], [100, '100'], [150, '150']]}
          lines={[{ pts: [[0, r.beam], [200, r.beam]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...FL.filter(([x]) => x < v.e), [v.e, r.plate]], color: COL.tens }]}
          dots={[{ at: [v.e, r.plate], color: COL.gold }]}
          marks={[{ at: [0, r.beam], dx: 8, dy: -31, node: <Num h={hb} ask={ask} tone="dim">梁の要素 {f(r.beam)}</Num> }]}
          yTitle={<Num h={hp} ask={ask} tone="tens">付け根 {f(r.plate)} N/mm²</Num>}
          xTitle={<Num h={given(`真ん中から ${f(v.e)} mm`, 'つかんで決めた、脚の位置')} ask={ask}>脚の位置 {f(v.e)} mm</Num>}
        />
      ),
    };
  }
  const p = pipe(v.a);
  const t = PIPE.R - v.a;
  const h = how(`内側は、平均の ${f(p.ratio, 2)} 倍`, [
    ['厚さの平均', `圧力 ${PIPE.p} × 内の半径 ${f(v.a)} ÷ 厚さ ${f(t)} = ${f(p.mean, 1)} N/mm²`],
    ['内側の面', `ラメの式で ${f(p.inner, 1)} N/mm²。外側の面は ${f(p.outer, 1)} N/mm²`],
    ['比', `${f(p.inner, 1)} ÷ ${f(p.mean, 1)} = ${f(p.ratio, 2)}`],
  ]);
  return {
    done: v.a <= 262,
    grip: { vertical: true, label: '壁の厚さ', text: `厚さ ${f(t)} mm、内側は平均の ${f(p.ratio, 2)} 倍`, t: (AMAX - v.a) / (AMAX - AMIN), hintText: '内へ厚くする', onMove: (q: number) => set({ a: AMAX - q * (AMAX - AMIN) }) },
    tags: <Mark id="p" h={given(`圧力 ${PIPE.p} N/mm²`, '中から押す圧力')} ask={ask} tone="comp">{PIPE.p} N/mm²</Mark>,
    graph: (
      <Graph
        label={`厚さ ${f(t)} mm で、内側は平均の ${f(p.ratio, 2)} 倍`}
        xMax={265}
        yMin={0.8}
        yMax={1.85}
        xTicks={[[50, '50'], [150, '150'], [250, '250']]}
        yTicks={[[0.8, ''], [1, '1.0'], [1.2, '1.2'], [1.4, '1.4'], [1.6, '1.6']]}
        lines={[{ pts: [[0, 1], [300, 1]], color: COL.gold, dash: '7 5', width: 2 }, { pts: [...PI.filter(([x]) => x < t), [t, p.ratio]], color: COL.tens }]}
        dots={[{ at: [t, p.ratio], color: COL.gold }]}
        marks={[{ at: [265, 1], dy: 5, right: true, node: <Tag>厚さの平均</Tag> }]}
        yTitle={<Num h={h} ask={ask} tone="tens">内側は平均の {f(p.ratio, 2)} 倍</Num>}
        xTitle={<Num h={given(`厚さ ${f(t)} mm`, `外の半径 ${PIPE.R} mm の ${f((t / PIPE.R) * 100)}%`)} ask={ask}>厚さ {f(t)} mm</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'elem',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'right', 'right'],
  view,
  waysTitle: '報告書では、要素ごとに見る所が違う',
  outLabel: '出てくるもの',
  ways: [
    { title: '梁の要素(線)', out: '軸の力・曲げ・せん断と、たわみ。断面の中の細かい応力は出ない', check: '太くて短い所を梁で表していないか。接合部の応力は、別に確かめたか' },
    { title: 'シェルの要素(面)', out: '板の面の応力と、板の曲げ。上と下の面の値', check: '板の厚さの真ん中に面を置いたか。重なる所や段の食い違いを、どう扱ったか' },
    { title: 'ソリッドの要素(立体)', out: '3つの向きの応力すべて', check: '厚さの向きに何層あるか。1次の要素1層だけでは、曲げが硬く出る' },
  ],
  syms: syms({
    db: ['曲げのたわみ', '断面が平らなまま回ることで出る、真ん中の下がり'],
    ds: ['せん断のたわみ', '断面が上下にずれることで出る、真ん中の下がり'],
    P: ['荷重', '真ん中に載せた 450 kN'],
    L: ['長さ', '支えの間の長さ'],
    E: ['硬さ(ヤング率)', `鋼は ${f(ES)} N/mm²`],
    I: ['曲がりにくさ', `断面二次モーメント。この桁は ${f(I6 / 1e8, 1)} × 10⁸ mm⁴`],
    G: ['せん断の硬さ', 'ヤング率の約 0.38 倍'],
    A: ['せん断を受ける面積', 'ここではウェブの面積 6,720 mm²'],
    q: ['まわりの向きの応力', '管の壁を、輪の向きに引く応力'],
    p: ['中の圧力', '図では 10 N/mm²'],
    a: ['内の半径', '図でつかんだ、内側の面の位置'],
    R: ['外の半径', '図では 500 mm'],
    r: ['見る所の半径', '内の半径から外の半径まで'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>図1。曲げの分は長さの3乗、せん断の分は長さの1乗に比例します。</p>
      {eq(String.raw`${s('db', String.raw`\delta_b`)}=\dfrac{${s('P', 'P')}${s('L', 'L')}^3}{48\,${s('E', 'E')}${s('I', 'I')}}\qquad ${s('ds', String.raw`\delta_s`)}=\dfrac{${s('P', 'P')}${s('L', 'L')}}{4\,${s('G', 'G')}${s('A', 'A')}}`)}
      <p>図3。厚い管の応力(ラメの式)。内側ほど大きくなります。</p>
      {eq(String.raw`${s('q', String.raw`\sigma_\theta`)}=\dfrac{${s('p', 'p')}\,${s('a', 'a')}^2}{${s('R', 'R')}^2-${s('a', 'a')}^2}\left(1+\dfrac{${s('R', 'R')}^2}{${s('r', 'r')}^2}\right)`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 長さが高さの 10 倍(6 m)でも、せん断の分は {f(shearShare(6000).share * 100)}%。H形鋼はウェブが薄いので、長方形の断面より大きめです。</li>
        <li>図3: 薄い管(厚さ 25 mm)では平均の {f(pipe(475).ratio, 2)} 倍。薄い管の式(圧力 × 半径 ÷ 厚さ)と、ほぼ一致します。</li>
      </ul>
      <p className="font-bold">入れていないこと: 図2 の板の座屈と、脚が途中で切れる端の影響。図3 の、管の端のふた。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['S. P. Timoshenko, J. N. Goodier『Theory of Elasticity』(厚い管の式)', 'O. C. Zienkiewicz ほか『The Finite Element Method: Its Basis and Fundamentals』']} old={[['前の形の映像(3章)', 'ch-3-3']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
