import * as THREE from 'three';
import { arrow } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { DX, FL_Z, GIRDER, WEB_Y, beamAt, shell, solid, type Solved } from './calc-girder.ts';
import { Body, DARK, FRAME, GOLD, Path, TopicShow, aim, bend, box, hBeam, man, type BoxDef, type Map3, type V3 } from './kit3d.ts';

/** 「どの要素で解くか」の 3D。5段とも同じ桁(1 = 1 m。段2 の1切れだけ 2 倍に描く) */
export type Kind = 'beam' | 'shell' | 'solid';
export interface PickV {
  /** 段1: 載せた荷重(450 kN の何倍か) */
  p: number;
  /** 段2: 1切れの右端を下げた量(mm) */
  d: number;
  /** 段3: フランジの端を下げた量(0〜1) */
  w: number;
  /** 段4: 脚の位置(ウェブの真ん中から mm) */
  e: number;
  /** 段5: いまの問いと、選んだ要素 */
  q: number;
  kind: Kind | null;
}
export const PICK0: PickV = { p: 0, d: 0, w: 0, e: 10, q: 0, kind: null };
export const D_MAX = 0.27;
export const E_MAX = 100;
/** 応力の色: この値で赤 */
const RED = 235;
const K1 = 120;
const K2 = 650;
const K4 = 40;
const K5 = 60;

export const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);

/** 太さのある線の束 */
export class Rods {
  mesh: THREE.InstancedMesh;
  private q = new THREE.Quaternion();
  private m = new THREE.Matrix4();
  private r: number;
  constructor(max: number, r: number, color: string) {
    this.r = r;
    this.mesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), max);
    this.mesh.frustumCulled = false;
  }
  set(list: [V3, V3][]) {
    list.forEach(([a, b], i) => {
      const [p, s] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
      const d = s.clone().sub(p);
      const l = Math.max(1e-6, d.length());
      this.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(l));
      this.m.compose(p.add(s).multiplyScalar(0.5), this.q, new THREE.Vector3(this.r, l, this.r));
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.count = list.length;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** 節点の点 */
export class Dots {
  mesh: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  base: V3[];
  constructor(base: V3[], r: number, color = GOLD) {
    this.base = base;
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshStandardMaterial({ color, roughness: 0.4 }), base.length);
    this.mesh.frustumCulled = false;
    this.update();
  }
  update(map?: Map3) {
    this.base.forEach((b, i) => {
      this.m.makeTranslation(...(map ? map(...b) : b));
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
const YM = (GIRDER.H - GIRDER.tf) / 2000;
/** 板の真ん中の面だけで描く桁(シェル)。長さ x0〜x1 m、n 個に切る */
const sheets = (x0: number, x1: number, n: number, t = 0.004): BoxDef[] => [
  ...[-1, 1].map((s): BoxDef => ({ x: [x0, x1], y: [s * YM - t / 2, s * YM + t / 2], z: [-0.15, 0.15], n: [n, 1, 8], g: [1, 0, 1] })),
  { x: [x0, x1], y: [-YM, YM], z: [-t / 2, t / 2], n: [n, 8, 1], g: [1, 1, 0] },
];
/** 厚さを k 倍に描いた桁。grid = 要素の線(シェルの切り方 / ソリッドの切り方) */
const thick = (x0: number, x1: number, n: number, k: number, grid: 'none' | 'shell' | 'solid'): BoxDef[] => {
  const [f, w] = [(GIRDER.tf / 2000) * k, (GIRDER.tw / 2000) * k];
  const gx = grid === 'none' ? 0 : 1;
  const z = grid === 'solid';
  const fl = (s: number): BoxDef[] =>
    z
      ? ([[-0.15, -w, 4], [-w, w, 2], [w, 0.15, 4]] as const).map(([a, b, m]) => ({ x: [x0, x1], y: [s * YM - f, s * YM + f], z: [a, b], n: [n, 2, m], g: [1, 1, 1] }))
      : [{ x: [x0, x1], y: [s * YM - f, s * YM + f], z: [-0.15, 0.15], n: [n, 1, 8], g: [gx, 0, gx] }];
  return [...fl(-1), ...fl(1), { x: [x0, x1], y: [-YM + f, YM - f], z: [-w, w], n: [n, 8, z ? 2 : 1], g: [gx, gx, z ? 1 : 0] }];
};
const shellNodes = (xs: number[]): V3[] =>
  xs.flatMap((x) => [
    ...WEB_Y.map((y): V3 => [x, y / 1000, 0]),
    ...[-1, 1].flatMap((s) => FL_Z.slice(1).flatMap((z): V3[] => [[x, s * YM, z / 1000], [x, s * YM, -z / 1000]])),
  ]);
/** 立体の節点: 見えている切り口(x = 0)と、板の表の面だけに打つ */
const solidNodes = (xs: number[]): V3[] => {
  const [f, w] = [GIRDER.tf / 1000, GIRDER.tw / 1000];
  const zs = [...steps(-0.15, -w, 4), 0, ...steps(w, 0.15, 4)];
  return xs.flatMap((x) => [
    ...[-1, 1].flatMap((s) => zs.flatMap((z): V3[] => (x === 0 ? [-f, 0, f] : [f]).map((d): V3 => [x, s * YM + d, z]))),
    ...steps(-YM + f, YM - f, 8).slice(1, -1).flatMap((y): V3[] => (x === 0 ? [-w, 0, w] : [-w, w]).map((z): V3 => [x, y, z])),
  ]);
};

/** 桁の全長の座標(x = −3〜3 m)から、解いた 4 分の 1 の中の点(mm)へ */
const quarter = (x: number, z: number) => [Math.max(0, 3000 - Math.abs(x) * 1000), Math.abs(z) * 1000] as const;
/** 解いた答えで、桁を動かす / 色を付ける */
const byField = (s: Solved, k: number, m = 1): Map3 => (x, y, z) => {
  const [X, Z] = quarter(x, z);
  const [u, v, w] = s.disp(X, Math.max(-300, Math.min(300, y * 1000)), Z);
  const q = (k * m) / 1000;
  return [x + (x < 0 ? u : -u) * q, y + v * q, z + Math.sign(z || 1) * w * q];
};
const paintField = (s: Solved, m = 1) => (x: number, y: number, z: number) => {
  const [X, Z] = quarter(x, z);
  const Y = Math.max(-300, Math.min(300, y * 1000));
  const [a, b] = [s.sx(X, Y, Z), Math.abs(Y) > 279 ? s.sz(X, Y, Z) : 0];
  return (-(Math.abs(b) > Math.abs(a) ? b : a) * m) / RED;
};
const beamMap = (k: number, m = 1) => bend((x) => ((beamAt(Math.max(0, 3000 - Math.abs(x) * 1000)).db * m) / 1000) * k);
const beamPaint = (m = 1) => (x: number, y: number) => (((-beamAt(Math.max(0, 3000 - Math.abs(x) * 1000)).M * -y * 1000) / 1.185e9) * m) / RED;

export class PickShow extends TopicShow<PickV> {
  // 段1
  private two = [new Body(hBeam(6, 0.6, 0.3, 0.02, 0.012, 80).map((d) => ({ ...d, x: [-3, 3] as [number, number] }))), new Body(thick(-3, 3, 80, 1, 'none'))];
  private loads = [arrow(C.load), arrow(C.load)];
  private rest = [new Path(2, '#475569', true), new Path(2, '#475569', true)];
  private drop = new Rods(2, 0.014, GOLD);
  private rows: THREE.Group[] = [];
  // 段2
  private cutB = new Body(hBeam(1.2, 1.2, 0.6, 0.04, 0.024, 24), { opacity: 0.45 });
  private cutS = new Body([
    ...[-1, 1].map((s): BoxDef => ({ x: [0, 1.2], y: [s * 0.58 - 0.006, s * 0.58 + 0.006], z: [-0.3, 0.3], n: [24, 1, 8], g: [3, 0, 1] })),
    { x: [0, 1.2], y: [-0.58, 0.58], z: [-0.006, 0.006], n: [24, 8, 1], g: [3, 1, 0] },
  ]);
  private axis = new Rods(64, 0.011, GOLD);
  private secs = new Rods(24, 0.009, '#22304c');
  private marks = new Rods(4, 0.009, '#e11d48');
  private ends2 = new Dots([[0, 0, 0], [1.2, 0, 0]], 0.042);
  private nodes2 = new Dots(steps(0, 1.2, 8).flatMap((x) => [...steps(-0.58, 0.58, 8).map((y): V3 => [x, y, 0]), ...[-1, 1].flatMap((s) => steps(-0.3, 0.3, 8).map((z): V3 => [x, s * 0.58, z]))]), 0.014);
  private walls = Array.from({ length: 4 }, (_, i) => box(0.1, 1.5, 0.5, i % 2 ? FRAME : DARK));
  // 段3
  private ghost = new Body(thick(-0.6, 0, 8, 2, 'none'), { opacity: 0.22 });
  private line3 = new Rods(1, 0.008, GOLD);
  private node3 = new Dots([[-0.6, 0, 0], [0, 0, 0]], 0.022);
  private shell3 = new Body(sheets(-0.6, 0, 8), { lineOpacity: 0.6 });
  private dots3 = new Dots(shellNodes(steps(-0.6, 0, 8)), 0.0075);
  private solid3 = new Body(thick(-0.6, 0, 8, 2, 'solid'), { lineOpacity: 0.6 });
  private dots3s = new Dots(solidNodes(steps(-0.6, 0, 8)), 0.006);
  private pulls = [arrow(C.load), arrow(C.load), arrow(C.load)];
  // 段4
  private cut4 = [new Body(thick(-1.2, 0, 16, 2, 'none')), new Body(thick(-1.2, 0, 16, 2, 'shell'), { lineOpacity: 0.3 })];
  private legs = Array.from({ length: 4 }, () => box(0.15, 0.2, 0.02, DARK));
  private unit = [0, 1].map(() => box(0.32, 0.16, 0.3, '#4b8d99'));
  private down = Array.from({ length: 4 }, () => arrow(C.load));
  // 段5
  private whole: Record<Kind | 'none', Body> = {
    none: new Body(thick(-3, 3, 80, 1, 'none')),
    beam: new Body(thick(-3, 3, 80, 1, 'none'), { opacity: 0.4 }),
    shell: new Body(sheets(-3, 3, 80, 0.006), { lineOpacity: 0.45 }),
    solid: new Body(thick(-3, 3, 80, 1, 'solid'), { lineOpacity: 0.35 }),
  };
  private line5 = new Rods(80, 0.012, GOLD);
  private node5 = new Dots(steps(-3, 3, 10).map((x): V3 => [x, 0, 0]), 0.045);
  private legs5 = [box(0.3, 0.3, 0.03, DARK), box(0.3, 0.3, 0.03, DARK)];
  private unit5 = box(0.6, 0.35, 0.34, '#4b8d99');
  /** 板の付け根を見る問いでは、機械を透かす */
  private see = [...this.legs5, this.unit5].map((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; m.transparent = true; return m; });
  private ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 10, 48), new THREE.MeshBasicMaterial({ color: '#e11d48', depthTest: false, transparent: true }));

  constructor(c: HTMLCanvasElement) {
    super(c, PICK0);
    this.floor(-1.35, 1);
    const f1 = this.fig(1);
    f1.add(this.drop.mesh, man(-3.7, -1.35, 0.9));
    for (const i of [0, 1]) {
      const g = new THREE.Group();
      this.rows.push(g);
      g.add(this.two[i].group, box(0.22, 0.95, 0.6, DARK, -3.11), box(0.22, 0.95, 0.6, DARK, 3.11), this.rest[i].obj, this.loads[i]);
      this.rest[i].set([[-3, -0.3, 0.17], [3, -0.3, 0.17]]);
      f1.add(g);
    }
    const f2 = this.fig(2);
    this.cutB.group.position.x = this.ends2.mesh.position.x = X2[0];
    this.cutS.group.position.x = this.nodes2.mesh.position.x = X2[1];
    f2.add(this.cutB.group, this.cutS.group, this.ends2.mesh, this.nodes2.mesh, this.axis.mesh, this.secs.mesh, this.marks.mesh, ...this.walls);
    const f3 = this.fig(3);
    const put3 = (z: number, ...o: THREE.Object3D[]) => {
      const g = new THREE.Group();
      g.position.z = z;
      g.add(...o);
      f3.add(g);
    };
    put3(Z3[0], this.ghost.group, this.line3.mesh, this.node3.mesh, this.pulls[0]);
    put3(Z3[1], this.shell3.group, this.dots3.mesh, this.pulls[1]);
    put3(Z3[2], this.solid3.group, this.dots3s.mesh, this.pulls[2]);
    this.line3.set([[[-0.6, 0, 0], [0, 0, 0]]]);
    const f4 = this.fig(4);
    for (const i of [0, 1]) {
      const g = new THREE.Group();
      g.position.z = Z4[i];
      g.add(this.cut4[i].group, this.legs[2 * i], this.legs[2 * i + 1], this.unit[i], this.down[2 * i], this.down[2 * i + 1]);
      f4.add(g);
    }
    this.ring.renderOrder = 9;
    this.fig(5).add(...Object.values(this.whole).map((b) => b.group), this.line5.mesh, this.node5.mesh, ...this.legs5, this.unit5, this.ring, box(0.22, 1.1, 0.7, DARK, -3.11), box(0.22, 1.1, 0.7, DARK, 3.11), man(-3.9, -1.35, 0.9));
  }

  protected draw(fig: number) {
    const v = this.v;
    if (fig === 1) this.draw1(v.p);
    else if (fig === 2) this.draw2(v.d);
    else if (fig === 3) this.draw3(v.w);
    else if (fig === 4) this.draw4(v.e);
    else this.draw5(v.q, v.kind);
  }

  private draw1(p: number) {
    const s = shell(0);
    // 縦長の画面では、上下の桁を離して、札が重ならないようにする
    const Y1 = this.narrow ? [1.75, -0.95] : [1.35, -0.5];
    this.rows.forEach((g, i) => (g.position.y = Y1[i]));
    const up = this.narrow ? 0.78 : 0.52;
    const key = p.toFixed(3);
    this.two[0].update(beamMap(K1, p), beamPaint(p), key);
    this.two[1].update(byField(s, K1, p), paintField(s, p), key);
    const low = [beamAt(3000).db, s.mid].map((d) => ((d * p) / 1000) * K1);
    const tail = (q: number) => 0.52 + 0.55 * q;
    this.loads.forEach((a, i) => aim(a, [0, tail(p), 0], [0, 0.32 - low[i], 0], 1.3));
    this.drop.set(low.map((d, i): [V3, V3] => [[0, Y1[i] - 0.3, 0.17], [0, Y1[i] - 0.3 - Math.max(0.002, d), 0.17]]));
    this.grab([0, Y1[0] + tail(0), 0], [0, Y1[0] + tail(1), 0], p);
    this.at('P', 0, Y1[0] + tail(p));
    this.at('na', -2.9, Y1[0] + up);
    this.at('nb', -2.9, Y1[1] + up);
    this.at('va', 0, Y1[0] - 0.3 - low[0]);
    this.at('vb', 0, Y1[1] - 0.3 - low[1]);
    this.fit(-0.1, this.narrow ? 0.45 : 0.42, 3.55, this.narrow ? 2.5 : 1.85, { az: 12, el: 6 });
  }

  private draw2(d: number) {
    const D = (d / 1000) * 2 * K2;
    const L = 1.2;
    // 梁: 両端を傾けずにずらすと、S の字に曲げるしかない
    const S = (x: number, h: number) => { const q = Math.max(0, Math.min(1, x / L)); return h * (3 * q * q - 2 * q ** 3); };
    const mb = bend((x) => S(x, D));
    this.cutB.update(mb, (x, y) => ((-276 * (d / D_MAX) * (1 - (2 * x) / L) * -(y / 0.6)) / RED) * -1, d.toFixed(4));
    this.ends2.update((x, y, z) => [x, y - S(x, D), z]);
    // シェル: ほとんどは、ずれで下がる。曲げの分はわずか
    const bendPart = 0.061;
    const ms: Map3 = (x, y, z) => {
      const b = S(x, D * bendPart);
      const e = 1e-3;
      const sl = (S(x + e, D * bendPart) - S(x - e, D * bendPart)) / (2 * e);
      return [x + y * sl, y - b - D * (1 - bendPart) * (x / L), z];
    };
    this.cutS.update(ms, (x, y) => ((-17 * (d / D_MAX) * (1 - (2 * x) / L) * -(y / 0.6)) / RED) * -1, d.toFixed(4));
    this.nodes2.update(ms);
    const maps = [mb, ms];
    const Z = 0.32;
    const shift = (i: number, p: V3): V3 => [p[0] + X2[i], p[1], p[2]];
    const n = 16;
    this.axis.set(maps.flatMap((m, i) => steps(0, L, n).slice(1).map((x, k): [V3, V3] => [shift(i, m((k * L) / n, 0, i ? 0.02 : 0)), shift(i, m(x, 0, i ? 0.02 : 0))])));
    this.secs.set(maps.flatMap((m, i) => steps(0, L, 6).map((x): [V3, V3] => [shift(i, m(x, -0.6, Z)), shift(i, m(x, 0.6, Z))])));
    // 真ん中の断面と軸のあいだの角
    const c = 0.16;
    this.marks.set(maps.flatMap((m, i): [V3, V3][] => {
      const o = m(L / 2, 0, Z);
      const a = m(L / 2 + 0.02, 0, Z);
      const b = m(L / 2, 0.02, Z);
      const u = [a[0] - o[0], a[1] - o[1]].map((q) => (q / Math.hypot(a[0] - o[0], a[1] - o[1])) * c);
      const w = [b[0] - o[0], b[1] - o[1]].map((q) => (q / Math.hypot(b[0] - o[0], b[1] - o[1])) * c);
      const P = (s: number, t: number): V3 => shift(i, [o[0] + s * u[0] + t * w[0], o[1] + s * u[1] + t * w[1], Z + 0.01]);
      return [[P(1, 0), P(1, 1)], [P(1, 1), P(0, 1)]];
    }));
    this.walls.forEach((w, i) => w.position.set(X2[i >> 1] + (i % 2 ? L + 0.05 : -0.05), i % 2 ? -D : 0, -0.32));
    const gx = X2[1] + L + 0.05;
    this.grab([gx, 0, 0], [gx, -((D_MAX / 1000) * 2 * K2), 0], d / D_MAX);
    this.at('na', X2[0] + L / 2, 0.98);
    this.at('nb', X2[1] + L / 2, 0.98);
    this.at('fa', X2[0] + L / 2, -1.02);
    this.at('fb', X2[1] + L / 2, -1.02);
    const [ma, mc] = maps.map((m, i) => shift(i, m(L / 2, 0, Z)));
    this.at('ra', ma[0], ma[1], Z);
    this.at('rb', mc[0], mc[1], Z);
    this.fit(0, -0.14, 1.58, 1.1, { az: 5, el: 8 });
  }

  private draw3(w: number) {
    const down = 0.085 * w;
    const m: Map3 = (x, y, z) => {
      const s = Math.max(0, -z / 0.15);
      if (y < 0.2 || s === 0) return [x, y, z];
      const f = (3 * s * s - s ** 3) / 2;
      const sl = (down * (6 * s - 3 * s * s)) / 2 / 0.15;
      return [x, y - down * f, z + (y - YM) * -sl];
    };
    const col = (x: number, y: number, z: number) => { void x; const s = -z / 0.15; return y < 0.2 || s < 0 ? 0 : -(y > YM ? 1 : -1) * w * Math.max(0, 1 - s) * 0.95; };
    this.shell3.update(m, (x, y, z) => { const s = -z / 0.15; void x; return y < 0.2 || s < 0 ? 0 : -w * Math.max(0, 1 - s) * 0.95; }, w.toFixed(3));
    this.dots3.update(m);
    this.solid3.update(m, col, w.toFixed(3));
    this.dots3s.update(m);
    const top = [0.31, 0.293, 0.31];
    this.pulls.forEach((a, i) => { const q = top[i] - (i ? down : 0); aim(a, [-0.02, q + 0.2, -0.142], [-0.02, q, -0.142], 0.42); });
    this.grab([0, 0.5, Z3[1] - 0.142], [0, 0.5 - 0.085, Z3[1] - 0.142], w);
    this.at('na', 0, 0.66, Z3[0] + 0.02);
    this.at('nb', 0, 0.66, Z3[1] + 0.1);
    this.at('nc', 0, 0.66, Z3[2] + 0.06);
    this.at('none', 0, 0.22, Z3[0] - 0.14);
    this.fit(-0.1, 0.13, 0.98, 0.54, { az: 72, el: 13 });
  }

  private draw4(e: number) {
    const s = shell(e);
    // 高さは、切り口の真ん中をそろえて描く
    const back = (y: number) => (Math.abs(y) > 0.265 ? Math.sign(y) * (YM + (Math.abs(y) - YM) / 2) : y);
    const k = K4 / 1000;
    const pos = (x: number) => 3000 + x * 1000;
    const Zq = (z: number) => Math.min(150, Math.abs(z) * 1000 < 12.5 ? (Math.abs(z) * 1000) / 2 : Math.abs(z) * 1000);
    this.cut4[0].update(
      (x, y, z) => [x, y + (beamAt(3000).db - beamAt(pos(x)).db) * k, z],
      (x, y) => (((-beamAt(pos(x)).M * -y * 1000) / 1.185e9)) / RED,
      'beam',
    );
    this.cut4[1].update(
      (x, y, z) => {
        const [, v, w] = s.disp(pos(x), back(y) * 1000, Math.abs(y) > 0.265 ? Zq(z) : 0);
        return [x, y + (v + s.mid) * k, z + Math.sign(z) * w * k];
      },
      (x, y, z) => {
        const [Y, Z] = [back(y) * 1000, Zq(z)];
        const [a, b] = [s.sx(pos(x), Y, Z), Math.abs(y) > 0.265 ? s.sz(pos(x), Y, Math.max(6, Z)) : 0];
        return -(Math.abs(b) > Math.abs(a) ? b : a) / RED;
      },
      e.toFixed(1),
    );
    const z = e / 1000;
    const sink = [0, (s.disp(3000, 300, e)[1] + s.mid) * k];
    this.legs.forEach((l, i) => l.position.set(-0.075, YM + 0.02 + 0.1 + sink[i >> 1], (i % 2 ? 1 : -1) * z));
    this.unit.forEach((u, i) => u.position.set(-0.16, YM + 0.02 + 0.28 + sink[i], 0));
    this.down.forEach((a, i) => { const y = YM + 0.02 + sink[i >> 1]; aim(a, [0.02, y + 0.17, (i % 2 ? 1 : -1) * z], [0.02, y + 0.005, (i % 2 ? 1 : -1) * z], 0.42); });
    const gy = YM + 0.13 + sink[1];
    this.grab([0.03, gy, Z4[1] - 0.01], [0.03, gy, Z4[1] - E_MAX / 1000], (e - 10) / (E_MAX - 10));
    this.at('na', 0, 0.78, Z4[0]);
    this.at('nb', 0, 0.78, Z4[1]);
    this.at('sa', 0, -0.42, Z4[0]);
    this.at('sb', 0, 0.12, Z4[1] - 0.17);
    this.fit(-0.1, 0.17, 0.66, 0.62, { az: 76, el: 12, cz: -0.05 });
  }

  private draw5(q: number, kind: Kind | null) {
    const e = q === 1 ? 100 : 0;
    const key = `${q}`;
    for (const m of this.see) { m.opacity = q === 1 ? 0.3 : 1; m.depthWrite = q !== 1; }
    for (const [k, b] of Object.entries(this.whole)) b.group.visible = k === (kind ?? 'none');
    if (kind === 'beam') {
      // ずれも入れる種類の梁(たわみを確かめる問い)
      const m = bend((x) => { const b = beamAt(Math.max(0, 3000 - Math.abs(x) * 1000)); return ((b.db + (q === 0 ? b.ds : 0)) / 1000) * K5; });
      this.whole.beam.update(m, beamPaint(), key);
      this.line5.set(steps(-3, 3, 80).slice(1).map((x, i): [V3, V3] => [m(-3 + (i * 6) / 80, 0, 0), m(x, 0, 0)]));
      this.node5.update(m);
    } else if (kind) {
      const s = kind === 'shell' ? shell(e) : solid(e);
      this.whole[kind].update(byField(s, K5), paintField(s), key);
    }
    this.line5.mesh.visible = this.node5.mesh.visible = kind === 'beam';
    const s = kind === 'shell' ? shell(e) : kind === 'solid' ? solid(e) : null;
    const low = (kind === 'beam' ? -beamAt(3000).db - (q === 0 ? beamAt(3000).ds : 0) : s ? s.disp(3000, 300, e)[1] : 0) * (K5 / 1000);
    this.legs5.forEach((l, i) => l.position.set(0, 0.45 + low, (i ? 1 : -1) * (q === 1 ? 0.1 : 0.012)));
    this.unit5.position.set(0, 0.78 + low, 0);
    const t = 1 + 0.12 * Math.sin(this.time * 4);
    this.ring.scale.setScalar(t);
    if (q === 0) {
      this.ring.position.set(0, -0.3 + low, 0.16);
      this.ring.rotation.set(0, 0, 0);
      this.at('spot', 0, -0.62 + low);
      this.fit(0, -0.02, 3.55, 1.25, { az: 14, el: 7 });
    } else if (q === 1) {
      this.ring.position.set(0, 0.31 + low, 0);
      this.ring.rotation.set(-1.0, 0.45, 0);
      this.at('spot', 0, -0.12 + low, 0.2);
      this.fit(0, 0.14, 0.85, 0.62, { az: 38, el: 30 });
    } else {
      this.ring.position.set(-2.97, -0.29, 0.1);
      this.ring.rotation.set(0, 0.5, 0);
      this.at('spot', -2.75, -0.6, 0.2);
      this.fit(-2.6, -0.14, 0.8, 0.6, { az: 32, el: 10 });
    }
  }
}
const X2 = [-1.5, 0.3];
const Z3 = [0.64, 0, -0.62];
const Z4 = [0.34, -0.3];
/** 図の切り方(文で使う) */
export const CELL = DX;
