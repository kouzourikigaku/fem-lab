import * as THREE from 'three';
import { stepCorner, stepFillet } from '../physics/stepbar.ts';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { NXS, PIECE, ROUND, TILT, bent, girder, type MeshAns, type Order } from './calc-mesh.ts';
import { Body, DARK, GOLD, Path, Sheet, TopicShow, aim, box, type BoxDef, type Map3, type Quad, type V3 } from './kit3d.ts';
import { Rods, steps } from './PickShow.ts';

/** 「どのくらい細かく切るか」の 3D。段1・3 は桁(1 = 1 m)、段2 は桁の1切れ(2 倍)、段4 は段のある板(50 mm = 1) */
export interface MeshV {
  /** 桁の切り方の段(NXS の番号) */
  c: number;
  /** 段2: 曲げた量(0〜1)と、1次の要素を切る数の段(1・2・4・8) */
  b: number;
  n: number;
  /** 段4: 隅の細かさの段 */
  h: number;
  /** 段5: いまの問いと答え */
  q: number;
  a: Pickd | null;
}
export type Pickd = 'x' | 'y' | 'z';
export const MESH0: MeshV = { c: 0, b: 0, n: 0, h: 0, q: 0, a: null };
export const KINDS: Order[] = ['q4', 'q6', 'q8'];
/** 段5 の問い1 の切り方 */
export const Q1: Record<Pickd, [number, Order]> = { x: [4, 'q4'], y: [4, 'q8'], z: [40, 'q4'] };
const BLUE = '#0b6bbf';
const K = 120;
const KB = 300;

/** 節点の点(数が変わる) */
class Marks {
  mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  constructor(max: number, r: number, color = GOLD) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), max);
    this.mesh.frustumCulled = false;
  }
  set(list: V3[], k = 1) {
    list.forEach((p, i) => {
      this.m.makeScale(k, k, k).setPosition(...p);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.count = list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** 横から見た面の要素の桁。nx = 長さの切り方(片側か1切れ)、ny = 高さの切り方。s = 絵の倍率 */
const beam = (x0: number, x1: number, n: number, gx: number, ny: number, s: number): BoxDef[] => {
  const fl = (k: number): BoxDef => ({ x: [x0, x1], y: [k * 0.29 * s - 0.01 * s, k * 0.29 * s + 0.01 * s], z: [-0.15 * s, 0.15 * s], n: [n, 1, 2], g: [gx, 0, 0] });
  return [fl(-1), fl(1), { x: [x0, x1], y: [-0.28 * s, 0.28 * s], z: [-0.006 * s, 0.006 * s], n: [n, 21, 1], g: [gx, gx ? 21 / ny : 0, 0] }];
};
/** 解いた答えで桁を動かす */
const move = (s: MeshAns): Map3 => (x, y, z) => {
  const [u, v] = s.disp(Math.max(0, 3000 - Math.abs(x) * 1000), y * 1000);
  return [x + (x < 0 ? u : -u) * (K / 1000), y + v * (K / 1000), z];
};
/** 節点の位置(手前の面に出す) */
function nodes(s: MeshAns, map: Map3): V3[] {
  const q8 = s.order === 'q8';
  const half = q8 ? s.xs.flatMap((x, i) => (i ? [(x + s.xs[i - 1]) / 2, x] : [x])) : s.xs;
  const xs = [...half.map((x) => x / 1000 - 3), ...half.slice(0, -1).map((x) => 3 - x / 1000)];
  const web = s.ys.slice(2, -2);
  if (q8) for (let j = 1; j + 2 < s.ys.length; j++) web.push((s.ys[j] + s.ys[j + 1]) / 2);
  const onLine = (x: number) => s.xs.some((a) => Math.abs(a - (3000 - Math.abs(x) * 1000)) < 1);
  return xs.flatMap((x) => [map(x, 0.3, 0.155), map(x, -0.3, 0.155), ...(onLine(x) ? web : []).map((y) => map(x, y / 1000, 0.012))]);
}

type Solved = ReturnType<typeof stepFillet>;
const U = 1 / 50;
/** 隅のまわりを切り出した板。色は 2.6 倍で赤。fine = 1辺がこれ(mm)以下になるまで割って描く */
function quads(r: Pick<Solved, 'xs' | 'cols' | 'ny' | 'n1' | 'id' | 's1'>, fine = 0): Quad[] {
  const out: Quad[] = [];
  for (let i = 0; i + 1 < r.xs.length; i++)
    for (let j = 0; j + 1 < r.ny; j++) {
      if (r.xs[i] >= -1e-9 && j >= r.n1) continue;
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
      const p = q.map(([a, b]) => [r.xs[a], r.cols[a][b]] as [number, number]);
      const c = q.map(([a, b]) => -Math.min(1, r.s1(r.id(a, b)) / 2.6));
      const cx = p.reduce((t, x) => t + x[0] / 4, 0);
      const cy = p.reduce((t, x) => t + x[1] / 4, 0);
      if (cx < -100 || cx > 62 || cy < 25 || cy > 190) continue;
      const len = (a: number, b: number) => Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]);
      const [na, nb] = fine ? [Math.max(1, Math.round(len(0, 1) / fine)), Math.max(1, Math.round(len(0, 3) / fine))] : [1, 1];
      const at = (s: number, t: number) => {
        const w = [(1 - s) * (1 - t), s * (1 - t), s * t, (1 - s) * t];
        return { p: [0, 1].map((m) => w.reduce((o, k, e) => o + k * p[e][m], 0)), c: w.reduce((o, k, e) => o + k * c[e], 0) };
      };
      for (let a = 0; a < na; a++)
        for (let b = 0; b < nb; b++) {
          const four = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]].map(([x, y]) => at(x / na, y / nb));
          out.push({ p: four.map((e) => [e.p[0] * U, (e.p[1] - 100) * U]), c: four.map((e) => e.c) });
        }
    }
  return out;
}
const memo = new Map<string, Quad[]>();
const once = (k: string, f: () => Quad[]) => memo.get(k) ?? (memo.set(k, f()), memo.get(k)!);
const round = (h: number) => once(`r${h}`, () => quads(stepFillet(20, ROUND[h][0])));
const sharp = (h: number) => once(`s${h}`, () => quads(stepCorner(50 / 2 ** h)));
const allFine = () => once('fine', () => quads(stepFillet(20, 16), 4));

export class MeshShow extends TopicShow<MeshV> {
  private rows: THREE.Group[] = [];
  private bodies = new Map<string, Body>();
  private dots = [0, 1, 2, 3].map(() => new Marks(900, 0.026));
  private cut = new Rods(4, 0.014, GOLD);
  private coarse = new Path(81, '#475569', true);
  private truth = [0, 1, 2].map(() => new Rods(80, 0.012, BLUE));
  private loads = [0, 1, 2, 3].map(() => arrow(C.load));
  // 段2
  private one = [1, 2, 4, 8].map((n) => new Body(beam(0, 3, 48, 48 / n, 1, 2), { lineOpacity: 0.7 }));
  private two = new Body(beam(0, 3, 48, 48, 1, 2), { lineOpacity: 0.7 });
  private plates = [0, 1, 2, 3].map(() => box(0.08, 1.34, 0.7, DARK));
  private dotsB = [0, 1].map(() => new Marks(80, 0.045));
  private real = new Path(49, BLUE);
  private axis = new Rods(100, 0.014, GOLD);
  private angle = new Rods(4, 0.014, '#e11d48');
  // 段4・5
  private left = new Sheet(1300, 0.3, 0.6);
  private right = new Sheet(1300, 0.3, 0.6);
  private quiz = new Sheet(4200, 0.3, 0.6);
  private plain = new Body(beam(-3, 3, 160, 0, 1, 1));
  private pull = Array.from({ length: 9 }, () => arrow(C.back));
  private bar = new THREE.Group();
  private corner = new THREE.Group();
  private key = '';

  constructor(c: HTMLCanvasElement) {
    super(c, MESH0);
    this.floor(-2.9, 1);
    for (const i of [0, 1, 2, 3]) {
      const g = new THREE.Group();
      g.add(box(0.22, 0.95, 0.6, DARK, -3.11), box(0.22, 0.95, 0.6, DARK, 3.11), this.dots[i].mesh, this.loads[i]);
      this.rows.push(g);
    }
    this.fig(1).add(this.rows[0], this.coarse.obj, this.cut.mesh);
    [1, 2, 3].forEach((i) => this.rows[i].add(this.truth[i - 1].mesh));
    this.fig(3).add(this.rows[1], this.rows[2], this.rows[3]);
    this.fig(2).add(...this.one.map((b) => b.group), this.two.group, ...this.plates, this.dotsB[0].mesh, this.dotsB[1].mesh, this.real.obj, this.axis.mesh, this.angle.mesh);
    this.left.group.position.x = X4[0];
    this.right.group.position.x = X4[1];
    this.fig(4).add(this.left.group, this.right.group, ...this.pull.slice(0, 6));
    this.bar.add(this.plain.group, box(0.22, 0.95, 0.6, DARK, -3.11), box(0.22, 0.95, 0.6, DARK, 3.11));
    this.corner.add(this.quiz.group, ...this.pull.slice(6));
    this.fig(5).add(this.bar, this.corner);
    // 真ん中の下の縁: 細かく切った答え
    const m = move(girder(24, 'q8', 6));
    const pts = steps(-3, 3, 80).map((x) => m(x, -0.3, 0.17));
    this.truth.forEach((t) => t.set(pts.slice(1).map((p, i) => [pts[i], p])));
    this.coarse.set(steps(-3, 3, 80).map((x) => move(girder(2, 'q4'))(x, -0.3, 0.17)));
  }

  /** まとまり g の中に、この切り方の桁を出す */
  private put(g: THREE.Group, slot: string, nx: number, o: Order) {
    const s = girder(nx, o);
    const id = `${slot}-${nx}-${o}`;
    let b = this.bodies.get(id);
    if (!b) {
      this.bodies.set(id, (b = new Body(beam(-3, 3, 160, 80 / nx, s.ny, 1), { lineOpacity: 0.75 })));
      b.update(move(s));
      g.add(b.group);
    }
    for (const [k, x] of this.bodies) if (k.startsWith(`${slot}-`)) x.group.visible = k === id;
    return s;
  }
  private row(i: number, y: number, nx: number, o: Order) {
    const s = this.put(this.rows[i], `r${i}`, nx, o);
    this.rows[i].position.y = y;
    this.dots[i].set(nodes(s, move(s)), nx > 8 ? 0.7 : 1);
    const low = (s.mid * K) / 1000;
    aim(this.loads[i], [0, 0.3 - low + 0.62, 0], [0, 0.32 - low, 0], 1.2);
    return low;
  }

  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) this.draw1(v.c);
    else if (fig === 2) this.draw2(v.b, v.n);
    else if (fig === 3) this.draw3(v.c);
    else if (fig === 4) this.draw4(v.h);
    else this.draw5(v.q, v.a);
  }
  private draw1(c: number) {
    const nx = NXS[c];
    const s = girder(nx, 'q4');
    const m = move(s);
    const low = this.row(0, 0, nx, 'q4');
    const x = -3 + 3 / nx;
    this.cut.set([[m(x, -0.3, 0.17), m(x, 0.3, 0.17)]]);
    this.grab([-1.5, -0.3, 0.17], [-3, -0.3, 0.17], 1 - 2 / nx, m(x, -0.3, 0.17));
    this.at('v', this.narrow ? 0.9 : 0, -0.3 - low, 0.17);
    this.at('P', 0, 0.95 - low);
    this.fit(0, 0.05, 3.45, this.narrow ? 1.6 : 1.3, { az: 10, el: 7 });
  }

  private draw2(b: number, n: number) {
    const y = [1.0, -0.95];
    const ans = [bent([1, 2, 4, 8][n], 'q4'), bent(1, 'q8')];
    const f = (2 * KB * b) / 1000;
    const maps = ans.map((s, i): Map3 => {
      const v0 = s.disp(0, 0)[1];
      return (px, py, pz) => {
        const [u, w] = s.disp((px / 3) * PIECE, (py / 2) * 1000);
        return [px - 1.5 + u * f, y[i] + py + (w - v0) * f, pz];
      };
    });
    const key = `${b.toFixed(3)}-${n}`;
    this.one.forEach((o, i) => (o.group.visible = i === n));
    this.one[n].update(maps[0], undefined, key);
    this.two.update(maps[1], undefined, key);
    const cuts = steps(0, 3, [1, 2, 4, 8][n]);
    this.dotsB[0].set(cuts.flatMap((x) => [maps[0](x, 0.6, 0.31), maps[0](x, -0.6, 0.31)]));
    this.dotsB[1].set([0, 1.5, 3].flatMap((x) => [maps[1](x, 0.6, 0.31), maps[1](x, -0.6, 0.31), ...(x === 1.5 ? [] : [maps[1](x, 0, 0.31)])]));
    // 上の図に、2次の形(手計算と同じ)を重ねる
    this.real.set(steps(0, 3, 48).map((x) => { const p = maps[1](x, -0.6, 0.315); return [p[0], p[1] - y[1] + y[0], p[2]]; }));
    this.real.obj.visible = b > 0.05;
    const tilt = TILT * KB * b;
    this.plates.forEach((p, i) => {
      const e = i % 2;
      p.position.set((e ? 1.5 : -1.5) + (e ? 0.05 : -0.05), y[i >> 1], 0);
      p.rotation.z = e ? tilt : -tilt;
    });
    this.axis.set(maps.flatMap((m) => steps(0, 3, 48).slice(1).map((x, i): [V3, V3] => [m(i / 16, 0, 0.03), m(x, 0, 0.03)])));
    // 端の面と、真ん中の線のあいだの角
    this.angle.set(maps.flatMap((m, i): [V3, V3][] => {
      const o: V3 = [-1.5, y[i], 0.33];
      const p = m(0.04, 0, 0);
      const l = Math.hypot(p[0] - o[0], p[1] - o[1]);
      const t = [(p[0] - o[0]) / l, (p[1] - o[1]) / l].map((q) => q * 0.24);
      const w = [Math.sin(tilt) * 0.24, Math.cos(tilt) * 0.24];
      const at = (s: number, r: number): V3 => [o[0] + s * t[0] + r * w[0], o[1] + s * t[1] + r * w[1], o[2]];
      return [[at(1, 0), at(1, 1)], [at(1, 1), at(0, 1)]];
    }));
    const top = (k: number): V3 => [1.55 - Math.sin(k) * 0.67, y[0] + Math.cos(k) * 0.67, 0.1];
    this.grab(top(0), top(TILT * KB), b, top(tilt));
    this.at('na', -0.95, y[0] + 0.86, 0.3);
    this.at('nb', -0.95, y[1] + 0.84, 0.3);
    this.at('fa', 0.95, y[0] - 0.92, 0.3);
    this.at('fb', 0.95, y[1] - 0.86 - 0.2 * b, 0.3);
    this.at('ra', -1.2, y[0] + 0.12, 0.33);
    this.at('rb', -1.2, y[1] + 0.12, 0.33);
    this.fit(0, -0.08, 1.95, 2.02, { az: 9, el: 7 });
  }

  private draw3(c: number) {
    const gap = this.narrow ? 1.75 : 1.5;
    const nx = NXS[c];
    KINDS.forEach((o, i) => {
      const y = (1 - i) * gap;
      this.row(i + 1, y, nx, o);
      this.at(`n${i}`, 1.9, y + 0.46);
      this.at(`v${i}`, 1.9, y - 0.44, 0.17);
    });
    const p = move(girder(nx, 'q4'))(-3 + 3 / nx, -0.3, 0.17);
    this.grab([-1.5, gap - 0.3, 0.17], [-3, gap - 0.3, 0.17], 1 - 2 / nx, [p[0], p[1] + gap, p[2]]);
    this.fit(0, -0.05, 3.45, gap * 1.5 + 0.1, { az: 9, el: 6 });
  }

  private draw4(h: number) {
    const key = `4-${h}`;
    if (key !== this.key) {
      this.key = key;
      this.left.set(round(h));
      this.right.set(sharp(h));
    }
    X4.forEach((x, i) => {
      aim(this.pull[3 * i], [x - 2.05, 0.7, 0], [x - 2.4, 0.7, 0], 1);
      aim(this.pull[3 * i + 1], [x - 2.05, -0.7, 0], [x - 2.4, -0.7, 0], 1);
      aim(this.pull[3 * i + 2], [x + 1.28, -0.75, 0], [x + 1.8, -0.75, 0], 1.4);
      this.at(i ? 'nb' : 'na', x - 0.5, 2.15, 0);
      this.at(i ? 'vb' : 'va', x + (this.narrow ? 0.95 : 0.75), this.narrow ? 0.85 : 0.62, 0.18);
    });
    const d = 1 / 2 ** h;
    this.grab([X4[1] - 1, -1, 0.18], [X4[1], 0, 0.18], 1 - d, [X4[1] - d, -d, 0.18]);
    this.fit(0, 0.12, 4.35, 2.35, { az: -6, el: 7 });
  }

  private draw5(q: number, a: Pickd | null) {
    this.bar.visible = q === 0;
    this.corner.visible = q > 0;
    if (q === 0) {
      this.plain.group.visible = !a;
      let low = 0;
      if (a) low = (this.put(this.bar, 'q', ...Q1[a]).mid * K) / 1000;
      else for (const [k, b] of this.bodies) if (k.startsWith('q-')) b.group.visible = false;
      this.at('spot', 0, -0.62 - low);
      this.fit(0, -0.05, 3.45, 1.3, { az: 10, el: 7 });
      return;
    }
    const key = `5-${q}-${a}`;
    if (key !== this.key) {
      this.key = key;
      this.quiz.set(q === 1 ? (a === 'x' ? round(0) : a === 'z' ? allFine() : a ? round(2) : round(3).map((o) => ({ ...o, c: [0, 0, 0, 0] }))) : a === 'y' ? round(3) : a === 'z' ? sharp(0) : sharp(3));
    }
    aim(this.pull[6], [-2.05, 0.7, 0], [-2.5, 0.7, 0], 1);
    aim(this.pull[7], [-2.05, -0.7, 0], [-2.5, -0.7, 0], 1);
    aim(this.pull[8], [1.28, -0.75, 0], [1.9, -0.75, 0], 1.4);
    this.at('spot', 0.85, 0.6, 0.18);
    this.fit(-0.3, 0.15, 2.4, 2.1, { az: -8, el: 8 });
  }
}
const X4 = [-1.95, 2.35];
