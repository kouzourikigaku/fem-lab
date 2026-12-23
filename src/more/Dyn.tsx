import { DT, groundDisp } from '../physics/dyn.ts';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { Num } from '../ui/fig.tsx';
import Topic, { Label, Mark, Refs, fmt as f, how, syms, type Def, type ViewArgs } from './Topic.tsx';
import { HIST, POLE, SPEC, SWAY, accAt, poleT, sway } from './calc-real.ts';
import { Body, CONC, DARK, Path, TopicShow, aim, box, cyl, man, mat, type BoxDef } from './kit3d.ts';
import { COL, Graph, s } from './parts.tsx';

interface V {
  /** 図1: 引いた量(0〜1)と、離したか */
  x: number;
  go: boolean;
  /** 図2: 重りの高さ。top = 見た所まで */
  H: number;
  top: number;
  /** 図3: 時刻(秒) */
  t: number;
}
const V0: V = { x: 0, go: false, H: POLE.min, top: POLE.min, t: 1 };
const LONG = 8;
const free = (t: number) => {
  const w = (2 * Math.PI) / SWAY.T;
  const wd = w * Math.sqrt(1 - SWAY.h ** 2);
  return Math.exp(-SWAY.h * w * t) * (Math.cos(wd * t) + ((SWAY.h * w) / wd) * Math.sin(wd * t));
};
const floors = (n: number, h: number, w: number, d: number): BoxDef[] => [
  ...Array.from({ length: n + 1 }, (_, i) => ({ x: [-w / 2, w / 2], y: [i * h - 0.09, i * h + 0.09], z: [-d / 2, d / 2], n: [1, 1, 1] }) as BoxDef),
  ...[-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: [a * (w / 2 - 0.15) - 0.09, a * (w / 2 - 0.15) + 0.09], y: [0, n * h], z: [b * (d / 2 - 0.15) - 0.09, b * (d / 2 - 0.15) + 0.09], n: [1, n * 8, 1] }) as BoxDef)),
];
/** 図3: 高さ 1階 = 1.7、記録紙の横 = 時刻 */
const FH = 1.7;
const TMAX = 8;
const TX = (t: number) => -4.6 + (9.2 * t) / TMAX;
const ACC = HIST.acc;
const PEAK = [0, 1, 2].map((k) => ACC.reduce((m, a, i) => (Math.abs(a[k]) > Math.abs(ACC[m][k]) ? i : m), 0));

class Show extends TopicShow<V> {
  private house = new Body(floors(4, 1.1, 2.2, 1.8), { color: CONC });
  private ground1 = box(6, 0.2, 3.4, DARK, 0, -0.2);
  private rope = new Path(2, COL.gold);
  private ball = new Body([{ x: [-0.55, 0.55], y: [-0.4, 0.4], z: [-0.55, 0.55], n: [1, 1, 1] }], { color: '#4b8d99' });
  private pole = new Body([{ x: [-0.11, 0.11], y: [0, 1], z: [-0.11, 0.11], n: [1, 30, 1] }]);
  private slab = box(4, 0.35, 3, mat('#b49b74', { roughness: 1 }), 0, -0.18);
  private hist: Float64Array = sway(0.2);
  private histKey = '';
  private now = 0;
  private tower = new Body(floors(3, FH, 2.4, 1.7), { color: CONC });
  private forces = [0, 1, 2].map(() => arrow(C.load));
  private lanes = [0, 1, 2].map((k) => new Path(401, [COL.comp, '#64748b', COL.tens][k]));
  private peaks = [0, 1, 2].map((k) => cyl(0.09, 0.06, [COL.comp, '#64748b', COL.tens][k]));
  private rod = box(0.05, 0.05, 2.5, mat(COL.gold));
  constructor(c: HTMLCanvasElement) {
    super(c, V0);
    this.floor(-0.4);
    this.fig(1).add(this.house.group, this.ground1, this.rope.obj, man(-2.4, -0.1, 0.8));
    this.fig(2).add(this.ball.group, this.pole.group, this.slab, man(-1.5, 0, 0.7));
    const lane = (k: number) => 2.4 + (2 - k) * 0.85;
    this.lanes.forEach((l, k) => l.set(Array.from({ length: 401 }, (_, i) => [TX(i * 2 * DT), 0.06, lane(k) - (ACC[i * 2][k] / 2.3) * 0.38])));
    this.peaks.forEach((p, k) => p.position.set(TX(PEAK[k] * DT), 0.09, lane(k) - (ACC[PEAK[k]][k] / 2.3) * 0.38));
    this.fig(3).add(this.tower.group, ...this.forces, ...this.lanes.map((l) => l.obj), ...this.peaks, this.rod, box(9.8, 0.06, 2.75, mat('#ffffff', { metalness: 0, roughness: 1 }), 0, 0, 3.25), box(4, 0.2, 2.6, DARK, 0, -0.2));
  }
  protected onScene() {
    super.onScene();
    this.now = 0;
  }
  protected draw(fig: number, dt: number) {
    const v = this.v;
    if (fig === 1) {
      if (v.go) {
        this.now = Math.min(LONG, this.now + Math.min(dt, 0.1));
        this.live = Math.round(this.now * 25) / 25;
      } else this.now = this.live = 0;
      const d = 1.5 * v.x * (v.go ? free(this.now) : 1);
      const H = 4.4;
      this.house.update((x, y, z) => [x + d * Math.max(0, y / H) ** 1.4, y, z], undefined, d.toFixed(4));
      this.rope.obj.visible = !v.go && v.x > 0.02;
      this.rope.set([[1.1 + d, H, 0.9], [3.4, H + 0.3, 0.9]]);
      this.grab([1.1, H, 0.95], [2.6, H, 0.95], v.x, [1.1 + d, H, 0.95]);
      this.at('d', d - 0.4, H + 0.1, 0.9);
      this.fit(0.45, 2.1, 2.7, 2.6, { az: -12, el: 8 });
    } else if (fig === 2) {
      const key = v.H.toFixed(2);
      if (key !== this.histKey) {
        this.histKey = key;
        this.hist = sway(poleT(v.H));
      }
      this.now = (this.now + Math.min(dt, 0.1)) % 12;
      const i = this.now / DT;
      const K = 16;
      const g = groundDisp(this.now) * K;
      const u = (this.hist[Math.min(this.hist.length - 1, Math.floor(i))] ?? 0) * K;
      this.slab.position.x = g;
      const shape = (q: number) => (3 * q * q - q ** 3) / 2;
      this.pole.update((x, y, z) => [x + g + u * shape(y), y * v.H, z]);
      this.ball.update((x, y, z) => [x + g + u, y + v.H + 0.3, z]);
      this.grab([0, POLE.min + 0.3, 0.6], [0, POLE.max + 0.3, 0.6], (v.H - POLE.min) / (POLE.max - POLE.min), [g + u, v.H + 0.3, 0.6]);
      this.at('H', 0, v.H / 2, 0);
      this.fit(0, 4.7, 2.3, 5.4, { az: -10, el: 6 });
    } else {
      const i = Math.round(v.t / DT);
      const u = HIST.u[i];
      const K = 30;
      const g = groundDisp(v.t) * K;
      const at = (y: number) => {
        const q = Math.max(0, y / FH);
        const j = Math.min(2, Math.floor(q));
        const a = j ? u[j - 1] : 0;
        const r = q - j;
        const e = r * r * (3 - 2 * r);
        return g + (a + (u[j] - a) * Math.min(1, e)) * K;
      };
      this.tower.update((x, y, z) => [x + (y > 3 * FH ? g + u[2] * K : at(y)), y, z], undefined, String(i));
      this.forces.forEach((a, k) => {
        const F = -ACC[i][k];
        const y = (k + 1) * FH;
        const x0 = at(y - 1e-6) + (F > 0 ? 1.25 : -1.25);
        aim(a, [x0, y, 0.3], [x0 + (F / 2.3) * 1.9, y, 0.3], 1.8);
      });
      this.rod.position.set(TX(v.t), 0.12, 3.25);
      this.grab([TX(0.5), 0.12, 4.5], [TX(TMAX), 0.12, 4.5], (v.t - 0.5) / (TMAX - 0.5));
      [0, 1, 2].forEach((k) => this.at(`f${k}`, at((k + 1) * FH - 1e-6) + (ACC[i][k] > 0 ? -1.25 : 1.25) - (ACC[i][k] / 2.3) * 1.9, (k + 1) * FH, 0.3));
      this.at('p0', TX(PEAK[0] * DT), 0.1, 4.45);
      this.at('p2', TX(PEAK[2] * DT), 0.1, 2.05);
      this.at('l0', TX(0), 0.1, 4.1);
      this.at('l2', TX(0), 0.1, 2.4);
      this.fit(0, 2.2, 5.1, 3.85, { az: -8, el: 24, cz: 1.2 });
    }
  }
}

const WAVE = Array.from({ length: LONG * 25 + 1 }, (_, i) => [i / 25, free(i / 25)] as [number, number]);
const FORCE = SPEC.map(([T, a]) => [T, a * (POLE.m / 1000)] as [number, number]);
function view({ fig, v, set, ask, live }: ViewArgs<V>) {
  if (fig === 1) {
    const now = v.go ? v.x * free(live) : v.x;
    const hT = how(`周期 ${f(SWAY.T, 1)} 秒`, [['意味', '1往復にかかる時間。引く量を変えても同じ'], ['何で決まるか', '重いほど長く、硬いほど短い。周期 = 2π × √(重さ ÷ 硬さ)']]);
    const hh = how('減衰 5%', [['意味', '揺れが止まっていく速さを表す割合'], ['1往復ごと', `揺れの大きさが ${f(free(1), 2)} 倍になる`]], '建物で 2〜5% ほど。大きいほど、地震のときの揺れも小さくなります。');
    return {
      done: v.go && v.x > 0.2 && live >= 3,
      grip: {
        label: '建物の上の位置',
        text: v.go ? '離して揺れている' : `引いた量 ${f(v.x * 100)}%`,
        t: v.x,
        hintText: '引いて離す',
        onMove: (t: number) => set({ x: t, go: false }),
        onStep: (k: number) => set({ x: Math.max(0, Math.min(1, v.x + k * 0.25)), go: false }),
        onEnd: () => set({ go: true }),
      },
      tags: v.go && live < 0.8 && v.x > 0.1 ? <Label id="d" dy={-16}>離した</Label> : null,
      graph: (
        <Graph
          label="離した後の揺れ"
          xMax={LONG}
          yMin={-1.15}
          yMax={1.15}
          xTicks={[[0, '0'], [1, '1'], [2, '2'], [4, '4'], [6, '6 秒']]}
          yTicks={[[-1, ''], [0, '0'], [1, '']]}
          lines={[...[1, 2, 3].map((t) => ({ pts: [[t, -1.2], [t, 1.2]] as [number, number][], color: COL.dim, dash: '3 5', width: 1.5 })), { pts: v.go ? [...WAVE.filter(([t]) => t < live).map(([t, y]) => [t, v.x * y] as [number, number]), [live, now]] : [[0, v.x]], color: COL.comp }]}
          dots={[{ at: [v.go ? live : 0, now], color: COL.gold }]}
          yTitle={<Num h={hT} ask={ask} tone="comp">周期 1.0 秒</Num>}
          xTitle={<Num h={hh} ask={ask}>減衰 5%</Num>}
        />
      ),
    };
  }
  if (fig === 2) {
    const T = poleT(v.H);
    const a = accAt(T);
    const F = a * (POLE.m / 1000);
    const sd = a * (T / (2 * Math.PI)) ** 2;
    const hF = how(`重りにかかる力 ${f(F, 1)} kN`, [
      ['この波で揺らす', `周期 ${f(T, 2)} 秒・減衰 5% の重りの、いちばん大きい加速度は ${f(a, 2)} m/s²`],
      ['力', `重さ 2 t × ${f(a, 2)} = ${f(F, 1)} kN`],
    ], '波が違えば、この曲線の形も変わります。');
    const hT = how(`周期 ${f(T, 2)} 秒`, [['計算', `2π × √(重さ × 高さ³ ÷ (3 × 硬さ × 曲がりにくさ))。高さ ${f(v.H, 1)} m で ${f(T, 2)} 秒`]], '高さが2倍になると、周期は約 2.8 倍です。');
    const hd = how(`動き ${f(sd * 100, 1)} cm`, [['計算', `加速度 ${f(a, 2)} × (周期 ÷ 2π)² = ${f(sd * 100, 1)} cm(地面に対する動き)`]]);
    return {
      done: v.H >= 8.6,
      grip: { vertical: true, label: '重りの高さ', text: `${f(v.H, 1)} m、周期 ${f(T, 2)} 秒、力 ${f(F, 1)} kN`, t: (v.H - POLE.min) / (POLE.max - POLE.min), hintText: '高くする', onMove: (t: number) => { const H = POLE.min + t * (POLE.max - POLE.min); set({ H, top: Math.max(v.top, H) }); } },
      tags: <Mark id="H" h={hd} ask={ask} tone="comp" dx={50}>{f(sd * 100, 1)} cm</Mark>,
      graph: (
        <Graph
          label={`周期 ${f(T, 2)} 秒で、力 ${f(F, 1)} kN`}
          xMax={1.95}
          yMax={9.2}
          xTicks={[[0, '0'], [0.5, '0.5'], [1, '1.0'], [1.5, '1.5 秒']]}
          yTicks={[[0, '0'], [2, '2'], [4, '4'], [6, '6'], [8, '8']]}
          lines={[{ pts: [...FORCE.filter(([t]) => t < poleT(v.top) && t >= poleT(POLE.min)), ...(v.H >= v.top ? [[T, F] as [number, number]] : [])], color: COL.tens }]}
          dots={[{ at: [T, F], color: COL.gold }]}
          yTitle={<Num h={hF} ask={ask} tone="tens">力 {f(F, 1)} kN</Num>}
          xTitle={<Num h={hT} ask={ask}>周期 {f(T, 2)} 秒</Num>}
        />
      ),
    };
  }
  const i = Math.round(v.t / DT);
  const m = 20; // 1階あたり 20 t
  const F = [0, 1, 2].map((k) => -ACC[i][k] * m);
  const hf = (k: number) => how(`${k + 1}階が受ける力 ${f(Math.abs(F[k]))} kN`, [['この瞬間の加速度', `${f(Math.abs(ACC[i][k]), 2)} m/s²`], ['力', `1階あたり ${m} t × ${f(Math.abs(ACC[i][k]), 2)} = ${f(Math.abs(F[k]))} kN`]]);
  const hp = (k: number) => how(`${k + 1}階の最大 ${f(Math.abs(ACC[PEAK[k]][k]) * m)} kN`, [['時刻', `${f(PEAK[k] * DT, 1)} 秒。ほかの階の最大は、${[0, 1, 2].filter((q) => q !== k).map((q) => `${q + 1}階が ${f(PEAK[q] * DT, 1)} 秒`).join('、')}`]]);
  return {
    done: v.t >= PEAK[2] * DT + 0.1,
    grip: { label: '時刻', text: `${f(v.t, 1)} 秒。3階の力 ${f(Math.abs(F[2]))} kN`, t: (v.t - 0.5) / (TMAX - 0.5), hintText: '時刻を動かす', onMove: (t: number) => set({ t: Math.round((0.5 + t * (TMAX - 0.5)) * 100) / 100 }), onStep: (k: number) => set({ t: Math.max(0.5, Math.min(TMAX, Math.round((v.t + k * 0.1) * 100) / 100)) }) },
    tags: (
      <>
        {[0, 1, 2].map((k) => (
          <Mark key={k} id={`f${k}`} h={hf(k)} ask={ask} tone={['comp', 'dim', 'tens'][k]} dx={ACC[i][k] > 0 ? -28 : 28}>{f(Math.abs(F[k]))}</Mark>
        ))}
        <Label id="l0" dx={-16}>1階</Label>
        <Label id="l2" dx={-16}>3階</Label>
        <Mark id="p0" h={hp(0)} ask={ask} tone="comp" dy={24} dx={-12}>1階の最大 {f(PEAK[0] * DT, 1)} 秒</Mark>
        <Mark id="p2" h={hp(2)} ask={ask} tone="tens" dy={-10} dx={36}>3階の最大 {f(PEAK[2] * DT, 1)} 秒</Mark>
      </>
    ),
  };
}

const def: Def<V> = {
  id: 'dyn',
  make: (c) => new Show(c),
  init: V0,
  sides: ['right', 'right', 'none'],
  view,
  waysTitle: '揺れの計算は、おもに3通り',
  outLabel: '出てくるもの',
  ways: [
    { title: '固有値解析', out: 'その物の周期と、揺れる形。大きさは出ない', check: '手計算や実測の周期と合うか。見たい向きの、重さの合計の 9 割ほどを拾っているか' },
    { title: '応答スペクトル法', out: '最大の値だけ。形ごとの最大を、二乗和の平方根などで足す', check: '符号と時刻は消えている。力と動きを、同時に起きたとして足していないか' },
    { title: '時刻歴解析', out: '時刻ごとの動きと力。降伏や浮き上がりも入れられる', check: '使った波の数と選び方。減衰の決め方。時間の刻みを半分にしても、答えが変わらないか' },
  ],
  syms: syms({
    pi: ['円周率', '約 3.14'],
    T: ['周期', '1往復にかかる時間'],
    m: ['重さ(質量)', '図2 では 2 t'],
    k: ['硬さ', '1 m 動かすのに要る力'],
    H: ['高さ', '柱の長さ'],
    E: ['硬さ(ヤング率)', '205,000 N/mm²'],
    I: ['曲がりにくさ', '柱の断面二次モーメント'],
    u: ['地面に対する動き', '重りの、横のずれ'],
    h: ['減衰', '図では 5%'],
    w: ['揺れの速さ', '2π ÷ 周期'],
    a: ['地面の加速度', '使った波'],
  }),
  folds: ({ eq }) => [
    ['式で見る', <>
      <p className="text-ink-dim">青い記号を押すと、説明が出ます。</p>
      <p>周期は、重さと硬さで決まります。図2 の柱では、高さの 1.5 乗に比例します。</p>
      {eq(String.raw`${s('T', 'T')}=2${s('pi', String.raw`\pi`)}\sqrt{\dfrac{${s('m', 'm')}}{${s('k', 'k')}}}=2${s('pi', String.raw`\pi`)}\sqrt{\dfrac{${s('m', 'm')}\,${s('H', 'H')}^3}{3\,${s('E', 'E')}${s('I', 'I')}}}`)}
      <p>地面が揺れるときの、動きの式。時刻歴解析は、これを短い時間ごとに解きます。</p>
      {eq(String.raw`\ddot{${s('u', 'u')}}+2\,${s('h', 'h')}\,${s('w', String.raw`\omega`)}\,\dot{${s('u', 'u')}}+${s('w', String.raw`\omega`)}^2\,${s('u', 'u')}=-${s('a', String.raw`\ddot{u}_g`)}`)}
    </>],
    ['計算の確かめと、入れていないこと', <>
      <ul className="list-disc space-y-2 pl-5">
        <li>0.01 秒ごとに解く方法(ニューマーク法)です。5つのサインの波を重ねた、教材用の揺れで、実際の地震の記録ではありません。</li>
        <li>図3 の3つの階の最大の時刻は {PEAK.map((p) => f(p * DT, 2)).join('・')} 秒。動きの最大は、3つの階ともほぼ同じ {f(3.84, 2)} 秒で、ずれるのは力の側です。1階の重さは 20 t としました。</li>
      </ul>
      <p className="font-bold">入れていないこと: 降伏、柱の重さ、上下の揺れ、地盤の硬さ。</p>
    </>],
    ['参考文献と、もっと見る', <Refs list={['A. K. Chopra『Dynamics of Structures』', '日本建築学会『建築物の減衰』(2000年)']} old={[['前の形の映像(12章)', 'ch-12-1']]} />],
  ],
};
export default ({ fig }: { fig: number }) => <Topic def={def} fig={fig} />;
