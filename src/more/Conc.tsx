import * as THREE from 'three';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, given, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { ICR, IG, KP, M_CR, P_CR, RC, SAND, X_CR, rc, sand } from './calc-real.ts';
import { read } from './calc-shape.ts';
import { Body, CONC, DARK, SOIL, TopicShow, aim, bend, box, cyl, man, mat, support } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  P: number;
  s3: number;
}
const V0: V = { P: 10, s3: 25 };
const L = 6;
const NC = 37;
/** 図2 の矢印: 100 kN/m² = 1.2 */
const KA = 0.012;

class Show extends TopicShow<V> {
  private beam = new Body([{ x: [0, L], y: [-0.3, 0.3], z: [-0.15, 0.15], n: [60, 8, 2] }], { color: CONC, opacity: 0.62 });
  private bars = new Body([-0.09, 0, 0.09].map((z) => ({ x: [0.05, L - 0.05] as [number, number], y: [-0.26, -0.22] as [number, number], z: [z - 0.02, z + 0.02] as [number, number], n: [60, 1, 1] as [number, number, number] })), { color: '#7a5c46', line: '#7a5c46' });
  private cracks = Array.from({ length: NC }, () => box(0.022, 1, 0.31, mat('#7f1d1d')));
  private load = arrow(C.load);
  private soil = cyl(0.5, 2, mat(SOIL, { transparent: true, opacity: 0.55, roughness: 1, depthWrite: false }), 0, 1.1);
  private slip = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  private side3 = Array.from({ length: 6 }, () => arrow(C.back));
  private top1 = [0, 1, 2].map(() => arrow(C.load));
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-1.05);
    const [a, b] = [support('pin', 0.4, 0.55), support('roll', 0.4, 0.55)];
    a.position.set(0.1, -0.3, 0);
    b.position.set(L - 0.1, -0.3, 0);
    this.fig(1).add(this.beam.group, this.bars.group, ...this.cracks, this.load, a, b, man(-0.9, -1.05, 1));
    this.slip.scale.set(0.5, 1, 1);
    this.slip.rotation.set(-Math.PI / 6, 0, 0);
    const tilt = new THREE.Group();
    tilt.add(this.slip);
    tilt.rotation.y = Math.PI / 2;
    tilt.position.y = 1.1;
    this.fig(2).add(this.soil, tilt, ...this.side3, ...this.top1, cyl(0.56, 0.12, DARK, 0, 2.16), cyl(0.7, 0.16, DARK, 0, 0.02), box(3, 0.1, 2, '#9aa6b8', 0, -0.1));
  }
  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) {
      const r = rc(v.P);
      const w = (x: number) => (read(r.shape, x / L) / 5.83) * 0.45;
      const map = bend(w, 0.03);
      const key = v.P.toFixed(2);
      this.beam.update(map, undefined, key);
      this.bars.update(map, () => (-0.8 * r.steel) / 200, key);
      this.cracks.forEach((c, i) => {
        const x = (L * (i + 1)) / (NC + 1);
        const k = r.mAt(x / L) / M_CR;
        c.visible = k > 1;
        if (!c.visible) return;
        const h = (0.6 - X_CR / 1000) * Math.min(1, 0.35 + 1.6 * (k - 1));
        const p = map(x, -0.3 + h / 2, 0);
        c.position.set(...p);
        c.scale.y = h;
        c.rotation.z = -Math.atan((w(x + 0.03) - w(x - 0.03)) / 0.06);
      });
      const y0 = 0.32 - w(L / 2);
      const len = (P: number) => 0.3 + (1.4 * P) / RC.max;
      aim(this.load, [L / 2, y0 + len(v.P), 0], [L / 2, y0, 0], 1.6);
      this.grab([L / 2, 0.3 + len(V0.P), 0.1], [L / 2, 0.3 + len(RC.max), 0.1], (v.P - V0.P) / (RC.max - V0.P), [L / 2, y0 + len(v.P), 0.1]);
      this.at('P', L / 2, y0 + len(v.P) * 0.45);
      this.at('bar', 1.1, -0.45, 0.2);
      this.fit(L / 2, 0.45, 3.7, 1.65, { az: 12, el: 7 });
    } else {
      const a = KA * v.s3;
      this.side3.forEach((g, i) => {
        const x = i % 2 ? 1 : -1;
        const y = 0.55 + 0.55 * Math.floor(i / 2);
        aim(g, [x * (0.54 + a), y, 0.05], [x * 0.54, y, 0.05], 1.4);
      });
      const b = KA * sand(v.s3);
      this.top1.forEach((g, i) => aim(g, [(i - 1) * 0.32, 2.25 + b, 0], [(i - 1) * 0.32, 2.25, 0], 1.7));
      this.grab([0.54 + KA * SAND.min, 1.1, 0.1], [0.54 + KA * SAND.max, 1.1, 0.1], (v.s3 - SAND.min) / (SAND.max - SAND.min));
      this.at('s1', 0, 2.25 + b);
      this.at('s3', 0.54 + a / 2, 1.65);
      this.fit(0, 2.95, 1.95, 3.3, { az: -10, el: 6 });
    }
  }
}

const LINE = Array.from({ length: 46 }, (_, i) => [rc(i * 2).mid, i * 2] as [number, number]);
function view({ fig, v, set, ask }: ViewArgs<V>) {
  if (fig === 1) {
    const r = rc(v.P);
    const hc = how(`割れ始める荷重 ${f(P_CR)} kN`, [
      ['割れる曲げ', `引っ張りの強さ ${RC.ft} × 300 × 600² ÷ 6 = ${f(M_CR)} kN·m`],
      ['荷重にすると', `4 × ${f(M_CR)} ÷ 6 = ${f(P_CR)} kN`],
    ]);
    const hd = how(`たわみ ${f(r.mid, 1)} mm`, [
      ['割れた所', `曲がりにくさは、割れる前の ${f((ICR / IG) * 100)}%`],
      ['全体', `場所ごとの曲がりを足し合わせて ${f(r.mid, 1)} mm。割れない計算の ${f(r.ratio, 1)} 倍`],
    ], '割れた断面と割れていない断面の間は、ブランソンの式でつなぎました。');
    return {
      done: v.P >= 87,
      grip: { vertical: true, label: '荷重', text: `${f(v.P)} kN、たわみ ${f(r.mid, 1)} mm`, t: (v.P - V0.P) / (RC.max - V0.P), hintText: '上へ増やす', onMove: (t: number) => set({ P: V0.P + t * (RC.max - V0.P) }) },
      tags: (
        <>
          <Mark id="P" h={given(`荷重 ${f(v.P)} kN`, 'つかんで決めた、真ん中の荷重')} ask={ask} dx={52}>{f(v.P)} kN</Mark>
          <Label id="bar" dy={14}>鉄筋</Label>
        </>
      ),
      graph: (
        <Graph
          label={`荷重 ${f(v.P)} kN で、たわみ ${f(r.mid, 1)} mm`}
          xMax={6.6}
          yMax={100}
          xTicks={[[0, '0'], [2, '2'], [4, '4'], [6, '6 mm']]}
          yTicks={[[0, '0'], [30, '30'], [60, '60'], [90, '90']]}
          lines={[{ pts: [[0, 0], [rc(100).linear, 100]], color: COL.dim, dash: '3 5', width: 2 }, { pts: [...LINE.filter(([, P]) => P < v.P), [r.mid, v.P]], color: COL.comp }]}
          dots={[...(v.P > P_CR ? [{ at: [rc(P_CR).mid, P_CR] as [number, number], color: COL.red, r: 5 }] : []), { at: [r.mid, v.P], color: COL.gold }]}
          marks={v.P > P_CR ? [{ at: [rc(P_CR).mid, P_CR], dx: 12, dy: 2, right: false, node: <Num h={hc} ask={ask} tone="yield">割れ始め {f(P_CR)} kN</Num> }] : []}
          yTitle={<Num h={hd} ask={ask} tone="comp">たわみ {f(r.mid, 1)} mm</Num>}
          xTitle={<Num h={how(`割れない計算なら ${f(r.linear, 1)} mm`, [['比例のまま', '割れても硬さが変わらない、とした値(点線)']])} ask={ask} tone="dim">割れない {f(r.linear, 1)} mm</Num>}
        />
      ),
    };
  }
  const s1 = sand(v.s3);
  const h = how(`壊れる縦の応力 ${f(s1)} kN/m²`, [
    ['倍率', `tan²(45° + 30° ÷ 2) = tan² 60° = ${f(KP)}`],
    ['計算', `${f(KP)} × 押さえる ${f(v.s3)} = ${f(s1)} kN/m²`],
  ], '粘り(粘着力)のある土では、これに一定の強さが加わります。');
  return {
    done: v.s3 >= 97,
    grip: { label: '押さえる力', text: `${f(v.s3)} kN/m²、壊れる力 ${f(s1)}`, t: (v.s3 - SAND.min) / (SAND.max - SAND.min), hintText: '強く押さえる', onMove: (t: number) => set({ s3: SAND.min + t * (SAND.max - SAND.min) }) },
    tags: (
      <>
        <Mark id="s1" h={h} ask={ask} tone="yield" dy={-18}>{f(s1)}</Mark>
        <Mark id="s3" h={given(`押さえる力 ${f(v.s3)} kN/m²`, 'つかんで決めた、まわりからの力')} ask={ask} tone="comp" dy={-26}>{f(v.s3)}</Mark>
      </>
    ),
    graph: (
      <Graph
        label={`押さえる力 ${f(v.s3)} で、壊れる力 ${f(s1)}`}
        xMax={108}
        yMax={340}
        xTicks={[[0, '0'], [50, '50'], [100, '100']]}
        yTicks={[[0, '0'], [100, '100'], [200, '200'], [300, '300']]}
        lines={[{ pts: [[0, 0], [SAND.min, sand(SAND.min)]], color: COL.red, dash: '3 5', width: 2 }, { pts: [[SAND.min, sand(SAND.min)], [v.s3, s1]], color: COL.red }]}
        dots={[{ at: [v.s3, s1], color: COL.gold }]}
        yTitle={<Num h={h} ask={ask} tone="yield">壊れる力 {f(s1)} kN/m²</Num>}
        xTitle={<Num h={given(`押さえる力 ${f(v.s3)} kN/m²`, 'つかんで決めた、まわりからの力')} ask={ask}>押さえる力 {f(v.s3)} kN/m²</Num>}
      />
    ),
  };
}

const def: Def<V> = {
  id: 'conc',
  make: (c) => new Show(c),
  init: V0,
  sides: ['top', 'right'],
  view,
  waysTitle: '入れた材料の性質を、表で確かめる',
  outLabel: 'どう振る舞うか',
  ways: [
    { title: 'コンクリート', out: '押す力には強く、その約 10 分の 1 の引っ張りで割れる', check: '割れるとしたか。割れた後の硬さを、どう決めたか。引っ張りの応力が強さを超えたまま残っていないか' },
    { title: '鉄筋', out: '割れた所の引っ張りを、すべて受け持つ', check: '鉄筋を入れた模型か。入れていないなら、足りる量を別に計算したか' },
    { title: '土と岩', out: '押さえるほど強い。引っ張りには、ほとんど耐えない', check: '粘着力と内部摩擦角の根拠。引っ張りの範囲が広く残っていないか。水の圧力をどう入れたか' },
  ],
  syms: syms({
    Mc: ['割れ始める曲げ', `下の面が、引っ張りの強さに届く曲げ。${f(M_CR)} kN·m`],
    ft: ['引っ張りの強さ', `図では ${RC.ft} N/mm²`],
    b: ['幅', '300 mm'],
    h: ['高さ', '600 mm'],
    I: ['効いている曲がりにくさ', '割れた所と割れていない所を、ならした値'],
    Ig: ['割れる前の曲がりにくさ', `${f(IG / 1e9, 2)} × 10⁹ mm⁴`],
    Ic: ['割れた後の曲がりにくさ', `${f(ICR / 1e9, 2)} × 10⁹ mm⁴`],
    M: ['いまの曲げ', '場所ごとに違う'],
    K: ['受け身の係数', '押さえる力が、何倍になって効くか。摩擦角 30° なら 3'],
    s1: ['壊れるときの縦の応力', '図の、上からの矢印'],
    s3: ['押さえる応力', '図の、横の矢印'],
    c: ['粘着力', '押さえなくても残る強さ。乾いた砂では 0'],
    p: ['内部摩擦角', '粒どうしの滑りにくさ。図では 30°'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>割れ始める曲げと、割れた後の曲がりにくさ(ブランソンの式)。</p>
      {eq(String.raw`${s('Mc', 'M_{cr}')}=${s('ft', 'f_t')}\,\dfrac{${s('b', 'b')}\,${s('h', 'h')}^2}{6}`)}
      {eq(String.raw`${s('I', 'I_e')}=${s('Ic', 'I_{cr}')}+\left(\dfrac{${s('Mc', 'M_{cr}')}}{${s('M', 'M')}}\right)^{3}(${s('Ig', 'I_g')}-${s('Ic', 'I_{cr}')})`)}
      <p>土が壊れるとき(モール・クーロンの式)。</p>
      {eq(String.raw`${s('s1', String.raw`\sigma_1`)}=${s('K', 'K_p')}\,${s('s3', String.raw`\sigma_3`)}+2\,${s('c', 'c')}\sqrt{${s('K', 'K_p')}}\qquad ${s('K', 'K_p')}=\tan^2\!\left(45^\circ+\dfrac{${s('p', String.raw`\varphi`)}}{2}\right)`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>図1: 割れるまでは、線形の式(荷重 × 長さ³ ÷ 48 ÷ 硬さ)と一致します。割れた断面の曲がりにくさは、鉄筋を {RC.n} 倍の面積のコンクリートに置き換えて求めました。</li>
        <li>90 kN のときの鉄筋の応力は {f(rc(90).steel)} N/mm²。ふつうの鉄筋の降伏(345)より下です。</li>
      </ul>
      <p className="font-bold">入れていないこと: 乾いて縮むこと、長い時間で変形が増えること、割れ目の幅。土の、水の圧力。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['土木学会『コンクリート標準示方書 設計編』', 'D. E. Branson『Deformation of Concrete Structures』(1977年)', 'D. M. Potts, L. Zdravković『Finite Element Analysis in Geotechnical Engineering: Theory』(1999年)']} old={[['前の形の映像(7章)', 'ch-7-5']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
