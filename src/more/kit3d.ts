import * as THREE from 'three';
import { writeStressColor } from '../three/common.ts';
import { FigShow } from '../three/fig.ts';

/** くわしく の 3D で共通の部品 */

export type V3 = [number, number, number];
/** もとの位置(x, y, z)→ 動いた後の位置 */
export type Map3 = (x: number, y: number, z: number) => V3;
/** もとの位置の色。数 = 応力の色(圧縮を正、±1 = 赤)、Color = その色 */
export type Paint = (x: number, y: number, z: number) => number | THREE.Color;

export const STEEL = '#93a3ba';
export const CONC = '#c3cad4';
export const SOIL = '#cdb892';
export const DARK = '#5f6e87';
export const FRAME = '#8b99af';
export const GOLD = '#6d28d9';

export const mat = (color: string, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.6, ...o });
export const box = (w: number, h: number, d: number, m: THREE.Material | string, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'string' ? mat(m) : m);
  b.position.set(x, y, z);
  return b;
};
export const cyl = (r: number, h: number, m: THREE.Material | string, x = 0, y = 0, z = 0, r2 = r) => {
  const b = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, h, 28), typeof m === 'string' ? mat(m) : m);
  b.position.set(x, y, z);
  return b;
};
export const group = (...o: THREE.Object3D[]) => {
  const g = new THREE.Group();
  g.add(...o);
  return g;
};
/** 大きさの目安の人(身長 1.7 m)。u = 1 m の絵の長さ */
export function man(x: number, y: number, z: number, u = 1) {
  const m = mat('#a9b5c7', { metalness: 0, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.0, 6, 16), m);
  body.position.y = 0.67;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), m);
  head.position.y = 1.55;
  const g = group(body, head);
  g.position.set(x, y, z);
  g.scale.setScalar(u);
  return g;
}
/** 支え(上の点が原点)。pin = 回る・横に動かない、roll = 回る・横に動く */
export function support(kind: 'pin' | 'roll', w = 0.5, h = 0.42) {
  const g = new THREE.Group();
  const m = mat(FRAME);
  if (kind === 'pin') {
    const s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(-h * 0.62, -h), new THREE.Vector2(h * 0.62, -h)]);
    const t = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }), m);
    t.position.z = -w / 2;
    g.add(t);
  } else {
    for (const s of [-1, 1]) {
      const c = cyl(h * 0.24, w, m, s * h * 0.34, -h * 0.76);
      c.rotation.x = Math.PI / 2;
      g.add(c);
    }
    g.add(box(h * 1.3, h * 0.5, w, m, 0, -h * 0.26));
  }
  g.add(box(h * 1.8, h * 0.25, w * 1.25, DARK, 0, -h * 1.12));
  return g;
}

export interface BoxDef {
  x: [number, number];
  y: [number, number];
  z: [number, number];
  /** 分け方 */
  n: V3;
  /** 要素の線を描く間隔(分け方の何個ごと)。0 = 描かない */
  g?: V3;
}
/** 形と色を式で動かせる物。箱を集めて作る(H形の桁・壁・地盤など) */
export class Body {
  group = new THREE.Group();
  meshes: THREE.Mesh[] = [];
  private base: Float32Array[] = [];
  private lineBase: number[] = [];
  lines: THREE.LineSegments;
  private own: THREE.Color;
  private key = '';
  constructor(defs: BoxDef[], o: { color?: string; opacity?: number; line?: string; lineOpacity?: number; rough?: number } = {}) {
    this.own = new THREE.Color(o.color ?? STEEL);
    for (const d of defs) {
      const [a, b, c] = [d.x[1] - d.x[0], d.y[1] - d.y[0], d.z[1] - d.z[0]];
      const geo = new THREE.BoxGeometry(a, b, c, ...d.n);
      geo.translate(d.x[0] + a / 2, d.y[0] + b / 2, d.z[0] + c / 2);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3));
      const op = o.opacity ?? 1;
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.15, roughness: o.rough ?? 0.55, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
      m.frustumCulled = false;
      this.meshes.push(m);
      this.base.push(new Float32Array(geo.attributes.position.array as Float32Array));
      this.group.add(m);
      this.addLines(d);
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.lineBase), 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: o.line ?? '#22304c', transparent: true, opacity: o.lineOpacity ?? 0.45 }));
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
    this.update();
  }
  private addLines(d: BoxDef) {
    const R = [d.x, d.y, d.z];
    const e = 0.0025 * Math.max(...R.map((r) => r[1] - r[0]), 1);
    const g = d.g ?? [0, 0, 0];
    // 軸 k に沿う線を、ほかの2軸(i, j)の決まった位置に引く。面の上だけ
    for (let k = 0; k < 3; k++) {
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      const at = (q: number) => {
        const out = [0, d.n[q]];
        if (g[q]) for (let s = g[q]; s < d.n[q]; s += g[q]) out.push(s);
        return out;
      };
      for (const si of at(i))
        for (const sj of at(j)) {
          const [ei, ej] = [si === 0 || si === d.n[i], sj === 0 || sj === d.n[j]];
          if (!ei && !ej) continue;
          const p: V3 = [0, 0, 0];
          const pos = (q: number, s: number) => R[q][0] + ((R[q][1] - R[q][0]) * s) / d.n[q] + (s === 0 ? -e : s === d.n[q] ? e : 0);
          p[i] = pos(i, si);
          p[j] = pos(j, sj);
          for (let s = 0; s < d.n[k]; s++) {
            const a = [...p];
            const b = [...p];
            a[k] = R[k][0] + ((R[k][1] - R[k][0]) * s) / d.n[k];
            b[k] = R[k][0] + ((R[k][1] - R[k][0]) * (s + 1)) / d.n[k];
            this.lineBase.push(...a, ...b);
          }
        }
    }
  }
  /** 形と色を作り直す。key が前と同じなら何もしない */
  update(map?: Map3, paint?: Paint, key?: string) {
    if (key !== undefined && key === this.key) return;
    this.key = key ?? '';
    this.meshes.forEach((m, q) => {
      const b = this.base[q];
      const p = m.geometry.attributes.position.array as Float32Array;
      const c = m.geometry.attributes.color.array as Float32Array;
      for (let i = 0; i < b.length; i += 3) {
        const [x, y, z] = [b[i], b[i + 1], b[i + 2]];
        if (map) [p[i], p[i + 1], p[i + 2]] = map(x, y, z);
        else [p[i], p[i + 1], p[i + 2]] = [x, y, z];
        const s = paint ? paint(x, y, z) : this.own;
        if (typeof s === 'number') writeStressColor(c, i, s, 1, this.own);
        else [c[i], c[i + 1], c[i + 2]] = [s.r, s.g, s.b];
      }
      m.geometry.attributes.position.needsUpdate = true;
      m.geometry.attributes.color.needsUpdate = true;
      m.geometry.computeVertexNormals();
    });
    const lp = this.lines.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < lp.length; i += 3) {
      const [x, y, z] = [this.lineBase[i], this.lineBase[i + 1], this.lineBase[i + 2]];
      [lp[i], lp[i + 1], lp[i + 2]] = map ? map(x, y, z) : [x, y, z];
    }
    this.lines.geometry.attributes.position.needsUpdate = true;
  }
}
/** H形の桁の箱(x = 0〜L、y = 0 が断面の真ん中) */
export const hBeam = (L: number, H: number, B: number, tf: number, tw: number, n = 60): BoxDef[] => [
  { x: [0, L], y: [H / 2 - tf, H / 2], z: [-B / 2, B / 2], n: [n, 1, 6] },
  { x: [0, L], y: [-H / 2, -H / 2 + tf], z: [-B / 2, B / 2], n: [n, 1, 6] },
  { x: [0, L], y: [-H / 2 + tf, H / 2 - tf], z: [-tw / 2, tw / 2], n: [n, 10, 1] },
];
/** たわむ梁の形: 真ん中の線の下がり v(x)(絵の長さ、下が正)に、断面を直角に立てる */
export const bend = (v: (x: number) => number, e = 1e-3): Map3 => {
  const memo = new Map<number, [number, number]>();
  return (x, y, z) => {
    let m = memo.get(x);
    if (!m) memo.set(x, (m = [v(x), (v(x + e) - v(x - e)) / (2 * e)]));
    const a = Math.atan(m[1]);
    return [x + y * Math.sin(a), -m[0] + y * Math.cos(a), z];
  };
};

/** 上下2本の線の間を塗った面(曲げの図など)。z は一定 */
export class Area {
  mesh: THREE.Mesh;
  line: THREE.Line;
  constructor(private n: number, color: string, opacity = 0.35) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 6), 3));
    const idx: number[] = [];
    for (let i = 0; i < n; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }));
    this.mesh.frustumCulled = false;
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 3), 3));
    this.line = new THREE.Line(l, new THREE.LineBasicMaterial({ color }));
    this.line.frustumCulled = false;
  }
  addTo(g: THREE.Object3D) {
    g.add(this.mesh, this.line);
    return this;
  }
  set(f: (t: number) => { x: number; y0: number; y: number; z?: number }) {
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const l = this.line.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i <= this.n; i++) {
      const q = f(i / this.n);
      p.setXYZ(2 * i, q.x, q.y0, q.z ?? 0);
      p.setXYZ(2 * i + 1, q.x, q.y, q.z ?? 0);
      l.setXYZ(i, q.x, q.y, q.z ?? 0);
    }
    p.needsUpdate = true;
    l.needsUpdate = true;
  }
}
/** 点をつないだ線。点の数は n まで */
export class Path {
  obj: THREE.Line;
  constructor(private n: number, color: string, dashed = false, opacity = 1) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const o = { color, transparent: opacity < 1, opacity };
    this.obj = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ ...o, dashSize: 0.12, gapSize: 0.08 }) : new THREE.LineBasicMaterial(o));
    this.obj.frustumCulled = false;
  }
  set(pts: V3[]) {
    const p = this.obj.geometry.attributes.position as THREE.BufferAttribute;
    const m = Math.min(this.n, pts.length);
    for (let i = 0; i < m; i++) p.setXYZ(i, ...pts[i]);
    p.needsUpdate = true;
    this.obj.geometry.setDrawRange(0, m);
    this.obj.computeLineDistances();
  }
}
/** 四角形の要素を並べた板(厚さ d)。要素ごとに、角の位置と色を与える */
export interface Quad {
  p: [number, number][];
  c: number[];
}
export class Sheet {
  group = new THREE.Group();
  private face: THREE.Mesh;
  private line: THREE.LineSegments;
  private own = new THREE.Color(STEEL);
  constructor(private max: number, private d = 0.3, line = 0.55) {
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'color', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(max * 90), 3));
    this.face = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.1, roughness: 0.6, side: THREE.DoubleSide }));
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 24), 3));
    this.line = new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: '#22304c', transparent: true, opacity: line }));
    this.face.frustumCulled = this.line.frustumCulled = false;
    this.group.add(this.face, this.line);
  }
  /** c は応力の色(圧縮を正、±1 = 赤) */
  set(qs: Quad[]) {
    const [P, K, N] = ['position', 'color', 'normal'].map((k) => this.face.geometry.attributes[k].array as Float32Array);
    const L = this.line.geometry.attributes.position.array as Float32Array;
    const z = this.d / 2;
    let [i, l] = [0, 0];
    const put = (p: [number, number], zz: number, c: number, n: V3) => {
      P.set([p[0], p[1], zz], i);
      N.set(n, i);
      writeStressColor(K, i, c, 1, this.own);
      i += 3;
    };
    for (const q of qs.slice(0, this.max)) {
      for (const k of [0, 1, 2, 0, 2, 3]) put(q.p[k], z, q.c[k], [0, 0, 1]);
      for (let k = 0; k < 4; k++) {
        const [a, b] = [k, (k + 1) % 4];
        const [dx, dy] = [q.p[b][0] - q.p[a][0], q.p[b][1] - q.p[a][1]];
        const s = Math.hypot(dx, dy) || 1;
        const n: V3 = [dy / s, -dx / s, 0];
        for (const [k2, zz] of [[a, z], [a, -z], [b, -z], [a, z], [b, -z], [b, z]] as const) put(q.p[k2], zz, q.c[k2], n);
        L.set([...q.p[a], z + 0.004, ...q.p[b], z + 0.004], l);
        l += 6;
      }
    }
    this.face.geometry.setDrawRange(0, i / 3);
    this.line.geometry.setDrawRange(0, l / 3);
    for (const k of ['position', 'color', 'normal']) this.face.geometry.attributes[k].needsUpdate = true;
    this.line.geometry.attributes.position.needsUpdate = true;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
/** 矢印(kit の arrow)を a から b へ向けて置く(b が矢じりの先) */
export function aim(g: THREE.Group, a: V3, b: V3, k = 1) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  g.visible = len > 0.03;
  if (!g.visible) return;
  g.position.set(...a);
  g.quaternion.setFromUnitVectors(UP, d.normalize());
  const head = Math.min(0.26 * k, len * 0.6);
  const s = g.getObjectByName('shaft')!;
  const h = g.getObjectByName('head')!;
  s.scale.set(k, len - head, k);
  s.position.y = (len - head) / 2;
  h.scale.set(k, head / 0.26, k);
  h.position.y = len - head / 2;
}

/** グラフを重ねる所。right = 右半分、top = 上、none = 無し */
export type Side = 'right' | 'top' | 'none';

/** くわしく の 3D の土台。図ごとのまとまり(fig)を出し分け、グラフの残りの範囲に絵を収める */
export abstract class TopicShow<V> extends FigShow {
  v: V;
  /** 画面へ知らせる、動きの進み(0〜1 など)。draw の中で変える */
  live = 0;
  side: Side = 'none';
  private figs: Record<number, THREE.Group> = {};
  constructor(c: HTMLCanvasElement, v0: V) {
    super(c);
    this.v = { ...v0 };
  }
  /** 床。遠くはかすませる */
  protected floor(y: number, far = 1) {
    this.addFloor(y);
    this.scene.fog = new THREE.Fog('#eef2f8', 34 * far, 90 * far);
  }
  /** 毎コマ: いまの v に合わせて動かし、札・つかむ点の位置とカメラを決める */
  protected abstract draw(fig: number, dt: number): void;
  /** 図 n だけに出すまとまり */
  protected fig(n: number) {
    if (!this.figs[n]) this.scene.add((this.figs[n] = new THREE.Group()));
    return this.figs[n];
  }
  protected get narrow() {
    return this.canvas.clientWidth < 560;
  }
  protected onScene() {
    this.live = 0;
  }
  /** 絵の中心(cx, cy, cz)と、収めたい半分の幅・高さ */
  protected fit(cx: number, cy: number, hw: number, hh: number, o: { az?: number; el?: number; cz?: number } = {}) {
    const n = this.narrow;
    const b = this.canvas.clientHeight < 420 ? 0.86 : 0.91;
    this.region = this.side === 'right' ? { x: 0.01, y: 0.02, w: n ? 0.39 : 0.42, h: b } : this.side === 'top' ? { x: 0.02, y: 0.46, w: 0.96, h: b - 0.45 } : { x: 0.02, y: 0.03, w: 0.96, h: b - 0.02 };
    this.look(cx, cy, hw, hh, o.az ?? -20, o.el ?? 8, o.cz ?? 0);
  }
  protected tick(dt: number) {
    this.clearMarks();
    for (const [k, g] of Object.entries(this.figs)) g.visible = Number(k) === this.sceneIndex || Number(k) === 0;
    this.draw(this.sceneIndex, dt);
  }
  /** つかむ点: a → b の線の t(0〜1)の所。p は点を描く所 */
  protected grab(a: V3, b: V3, t: number, p?: V3) {
    this.handle = { a: new THREE.Vector3(...a), b: new THREE.Vector3(...b), t, p: p && new THREE.Vector3(...p) };
  }
}
