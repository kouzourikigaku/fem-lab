import * as THREE from 'three';
import { SEC, curvatureOf, deflection, fiberStress, fibers } from '../physics/hbeam.ts';
import type { ElemType } from '../physics/hbeam.ts';
import { writeStressColor } from './common.ts';
import { ShowBase, arrow, placeArrow, ramp, setArrow, smooth } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像5「要素の選び方」。同じ H形鋼の梁(H-600×300×12×20、長さ 6 m、両端で支えて真ん中を押す)を4通りに表す。
 *  0 4つの表し方 → 1 ビーム → 2 束か、貼り合わせか → 3 ファイバー → 4 シェル → 5 ソリッド → 6 4つを比べる → 7 全体と部分(サブモデル)→ 8 実験室
 * どの要素も「入れるもの・出てくるもの・見えないもの」の3つで見せる。
 * 絵の単位は m(梁の長さ 6、せい 0.6)。たわみは誇張(真ん中で最大 0.22)。ファイバーの断面図は板厚を 2.5 倍に誇張。
 * 局部座屈の波とピンのまわりの色は模式図。
 */

export const L = SEC.H / 1000; // 0.6
export const HH = L / 2;
export const BB = SEC.B / 1000 / 2; // 0.15
export const TF = SEC.tf / 1000;
export const TW = SEC.tw / 1000;
/** 板厚の真ん中の面(シェル)の高さ */
const YM = HH - TF / 2;
export const SPAN = 6;
export const X0 = -SPAN / 2;
/** たわみの誇張: 弾性で My に達したときの真ん中のたわみを、絵で 0.22 に */
const DEF = 0.22;

const NEUTRAL = new THREE.Color('#9aa8bd');

/** たわみ(下向き、絵の単位)と傾きを x(絵の座標)で読む */
export class Defl {
  d = new Float64Array(121);
  set(p: number, plastic: boolean, k: number) {
    const a = deflection(p, plastic, 120);
    for (let i = 0; i <= 120; i++) this.d[i] = a[i] * DEF * k;
  }
  at(x: number) {
    const u = Math.max(0, Math.min(1, (x - X0) / SPAN)) * 120;
    const i = Math.min(119, Math.floor(u));
    const t = u - i;
    return this.d[i] + (this.d[i + 1] - this.d[i]) * t;
  }
  slope(x: number) {
    const u = Math.max(0, Math.min(1, (x - X0) / SPAN)) * 120;
    const i = Math.min(119, Math.floor(u));
    return ((this.d[i + 1] - this.d[i]) * 120) / SPAN;
  }
  /** 平らなままの断面: 高さ y の点は、傾きの分だけ横へずれ、たわみの分だけ下がる */
  map(p: THREE.Vector3, out = p) {
    const s = this.slope(p.x);
    const d = this.at(p.x);
    out.set(p.x + p.y * s, p.y - d, p.z);
    return out;
  }
}

/** 格子の線つきの面。base(u, v) で元の位置を決め、update で変形させる */
/** 鋼の地の色(応力の色を混ぜる元) */
const STEEL_C = new THREE.Color('#c4cede');
/**
 * 両端で支えて真ん中を押す梁の、元の位置 p での曲げの応力(降伏の応力に対する比)。P = 真ん中の曲げ(My を 1)。
 * 曲げは三角形 P(1 − |x|/3)。区画の応力はファイバーと同じ式(平らな断面、完全弾塑性)。x ごとに曲率を覚えておく
 */
function bendStressAt(P: number) {
  const memo = new Map<number, number>();
  return (b: THREE.Vector3) => {
    const xk = Math.round(b.x * 1000);
    let k = memo.get(xk);
    if (k === undefined) {
      k = curvatureAt(P * (1 - Math.abs(b.x) / (SPAN / 2)));
      memo.set(xk, k);
    }
    return fiberStress(k, b.y * 1000);
  };
}

/** シェル・ソリッドの節点の小さな点(紫) */
const DOT_MAT = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.4, roughness: 0.4 });
const DOT_GEO = new THREE.SphereGeometry(1, 8, 6);

class Sheet {
  mesh: THREE.Mesh;
  lines: THREE.LineSegments;
  /** 頂点の色(応力の色。材質が vertexColors のときだけ効く) */
  private col: Float32Array;
  /** 節点(格子の交点)の点。dot > 0 のときだけ */
  dots: THREE.InstancedMesh | null = null;
  private dotR = 0;
  private base: THREE.Vector3[] = [];
  private nu: number;
  private nv: number;
  constructor(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], mat: THREE.Material, lineMat: THREE.LineBasicMaterial, dot = 0) {
    this.nu = nu;
    this.nv = nv;
    this.dotR = dot;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.base.push(new THREE.Vector3(...f(i / nu, j / nv)));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.base.length * 3), 3));
    const ix: number[] = [];
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i;
        ix.push(a, a + 1, a + nu + 2, a, a + nu + 2, a + nu + 1);
      }
    g.setIndex(ix);
    this.col = new Float32Array(this.base.length * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    const nseg = nu * (nv + 1) + nv * (nu + 1);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nseg * 6), 3));
    this.lines = new THREE.LineSegments(lg, lineMat);
    this.lines.frustumCulled = false;
    if (dot > 0) {
      this.dots = new THREE.InstancedMesh(DOT_GEO, DOT_MAT, this.base.length);
      this.dots.frustumCulled = false;
    }
    this.update((p, o) => o.copy(p));
  }
  update(map: (p: THREE.Vector3, out: THREE.Vector3) => void) {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const q = new THREE.Vector3();
    this.base.forEach((b, k) => {
      map(b, q);
      pa[k * 3] = q.x;
      pa[k * 3 + 1] = q.y;
      pa[k * 3 + 2] = q.z;
    });
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
    const la = (this.lines.geometry.attributes.position as THREE.BufferAttribute).array as Float32Array;
    let o = 0;
    const put = (k: number) => {
      la[o++] = pa[k * 3];
      la[o++] = pa[k * 3 + 1];
      la[o++] = pa[k * 3 + 2];
    };
    const nu = this.nu;
    for (let j = 0; j <= this.nv; j++)
      for (let i = 0; i < nu; i++) {
        put(j * (nu + 1) + i);
        put(j * (nu + 1) + i + 1);
      }
    for (let i = 0; i <= nu; i++)
      for (let j = 0; j < this.nv; j++) {
        put(j * (nu + 1) + i);
        put((j + 1) * (nu + 1) + i);
      }
    this.lines.geometry.attributes.position.needsUpdate = true;
    if (this.dots) {
      const m4 = new THREE.Matrix4();
      const r = this.dotR;
      for (let k = 0; k < this.base.length; k++) {
        m4.makeScale(r, r, r).setPosition(pa[k * 3], pa[k * 3 + 1], pa[k * 3 + 2]);
        this.dots.setMatrixAt(k, m4);
      }
      this.dots.instanceMatrix.needsUpdate = true;
    }
  }
  /** 応力の色で塗る。sAt(元の位置) = 降伏の応力に対する比(−1〜1)、mix = 色の濃さ */
  colorize(sAt: (p: THREE.Vector3) => number, mix: number) {
    this.base.forEach((b, k) => writeStressColor(this.col, k * 3, sAt(b), mix, STEEL_C));
    (this.mesh.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }
  add(g: THREE.Group) {
    g.add(this.mesh, this.lines);
    if (this.dots) g.add(this.dots);
  }
}

/** 箱(板1枚)を、格子の線つきの6面で作る。n = [x, y, z] の分け数 */
function boxSheets(x: [number, number], y: [number, number], z: [number, number], n: [number, number, number], mat: THREE.Material, lm: THREE.LineBasicMaterial, dot = 0) {
  const lerp = (r: [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
  return [
    new Sheet(n[0], n[2], (u, v) => [lerp(x, u), y[1], lerp(z, v)], mat, lm, dot),
    new Sheet(n[0], n[2], (u, v) => [lerp(x, u), y[0], lerp(z, v)], mat, lm, dot),
    new Sheet(n[0], n[1], (u, v) => [lerp(x, u), lerp(y, v), z[1]], mat, lm, dot),
    new Sheet(n[0], n[1], (u, v) => [lerp(x, u), lerp(y, v), z[0]], mat, lm, dot),
    new Sheet(n[2], n[1], (u, v) => [x[0], lerp(y, v), lerp(z, u)], mat, lm, dot),
    new Sheet(n[2], n[1], (u, v) => [x[1], lerp(y, v), lerp(z, u)], mat, lm, dot),
  ];
}

/** 変形する箱(長さ方向に細かく分けた BoxGeometry) */
export class DBox {
  mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(lx: number, ly: number, lz: number, cx: number, cy: number, cz: number, mat: THREE.Material, nx = 60) {
    const g = new THREE.BoxGeometry(lx, ly, lz, nx, 1, 1);
    g.translate(cx, cy, cz);
    this.base = new Float32Array(g.attributes.position.array as Float32Array);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
  }
  update(map: (p: THREE.Vector3, out: THREE.Vector3) => void) {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.set(this.base[i * 3], this.base[i * 3 + 1], this.base[i * 3 + 2]);
      map(p, q);
      pa[i * 3] = q.x;
      pa[i * 3 + 1] = q.y;
      pa[i * 3 + 2] = q.z;
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export const steelMat = (o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.45, roughness: 0.45, side: THREE.DoubleSide, ...o });

/** 本物の H形鋼(厚みのある3枚の板) */
class RealH {
  group = new THREE.Group();
  parts: DBox[];
  constructor() {
    const m = steelMat();
    this.parts = [
      new DBox(SPAN, TF, 2 * BB, 0, HH - TF / 2, 0, m),
      new DBox(SPAN, TF, 2 * BB, 0, -HH + TF / 2, 0, m),
      new DBox(SPAN, L - 2 * TF, TW, 0, 0, 0, m),
    ];
    for (const p of this.parts) this.group.add(p.mesh);
  }
  update(df: Defl) {
    for (const p of this.parts) p.update((a, b) => df.map(a, b));
  }
}

/** 線の要素の棒(ビーム・ファイバー共通): 細い棒と節点 */
class LineBeam {
  group = new THREE.Group();
  rod: DBox;
  nodes: THREE.Mesh[] = [];
  constructor() {
    this.rod = new DBox(SPAN, 0.035, 0.035, 0, 0, 0, new THREE.MeshStandardMaterial({ color: '#1f2a44', metalness: 0.2, roughness: 0.5 }), 120);
    this.group.add(this.rod.mesh);
    const nm = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.35, roughness: 0.3 });
    for (let i = 0; i <= 12; i++) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), nm);
      this.nodes.push(n);
      this.group.add(n);
    }
  }
  update(df: Defl) {
    this.rod.update((a, b) => df.map(a, b));
    this.nodes.forEach((n, i) => {
      const x = X0 + (SPAN * i) / 12;
      n.position.set(x, -df.at(x), 0);
    });
  }
}

/** 支え(両端)と押す力 */
export class Supports {
  group = new THREE.Group();
  load = arrow(C.load);
  loadTag = tag('押す力', C.load, 0.42);
  constructor() {
    const m = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 });
    for (const x of [X0, -X0]) {
      const tri = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.16, 0.22, 3), m);
      tri.rotation.y = Math.PI / 6;
      tri.position.set(x, -HH - 0.11, 0);
      this.group.add(tri);
    }
    this.load.scale.set(1.2, 1, 1.2);
    this.group.add(this.load, this.loadTag);
  }
  update(p: number, df: Defl) {
    const top = HH - df.at(0) + 0.02;
    setArrow(this.load, 0, top + 0.7 * Math.min(1, p), -0.7 * Math.min(1, p));
    this.loadTag.position.set(0.45, top + 0.75, 0);
    this.loadTag.visible = p > 0.3;
  }
}

/** 曲げモーメント図(梁の下に、真ん中で最大の三角形) */
class MomentDiagram {
  group = new THREE.Group();
  private fill: THREE.Mesh;
  private edge: THREE.Line;
  tagM = tag('曲げモーメント図', C.tens, 0.62);
  constructor() {
    const pts: number[] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const x = X0 + (SPAN * i) / n;
      const m = 1 - Math.abs(x) / (SPAN / 2);
      pts.push(x, 0, 0, x, -m, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const ix: number[] = [];
    for (let i = 0; i < n; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
    g.setIndex(ix);
    this.fill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#fdba74', transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false }));
    this.edge = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(X0, 0, 0), new THREE.Vector3(0, -1, 0), new THREE.Vector3(-X0, 0, 0)]),
      new THREE.LineBasicMaterial({ color: C.tens, toneMapped: false }),
    );
    this.group.add(this.fill, this.edge, this.tagM);
    this.tagM.position.set(0.9, -0.75, 0);
  }
  /** h: 真ん中の深さ(0 で見えない) */
  update(h: number, y0: number) {
    this.group.visible = h > 0.01;
    this.group.position.y = y0;
    this.fill.scale.y = this.edge.scale.y = Math.max(0.001, h);
    this.tagM.position.y = -h - 0.18;
  }
}

/** 節点の6つの未知数(移動3つ・回転3つ)の目印 */
class DofGizmo {
  group = new THREE.Group();
  arrows = [arrow(C.mark), arrow(C.mark), arrow(C.mark)];
  arcs: THREE.Group[] = [];
  tagT = tag('移動 3つ', C.mark, 0.5);
  tagR = tag('回転 3つ', C.mark, 0.5);
  constructor(
    rot: boolean,
    private k = 1,
  ) {
    for (const a of this.arrows) {
      a.scale.set(0.5 * k, k, 0.5 * k);
      this.group.add(a);
    }
    this.tagT.scale.multiplyScalar(k);
    this.tagR.scale.multiplyScalar(k);
    if (rot) {
      const m = new THREE.MeshBasicMaterial({ color: '#a855f7', toneMapped: false, transparent: true });
      for (let k = 0; k < 3; k++) {
        const g = new THREE.Group();
        const tor = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 32, Math.PI * 1.5), m);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.11, 10), m);
        cone.position.set(0.24, -0.03, 0);
        cone.rotation.z = Math.PI;
        g.add(tor, cone);
        g.scale.setScalar(this.k);
        if (k === 0) g.rotation.y = Math.PI / 2; // x 軸まわり
        if (k === 1) g.rotation.x = Math.PI / 2; // y 軸まわり
        this.arcs.push(g);
        this.group.add(g);
      }
      this.group.add(this.tagR);
    }
    this.group.add(this.tagT);
  }
  place(x: number, y: number, z: number, a: number) {
    fade(this.group, a);
    const s = 0.6 * a;
    placeArrow(this.arrows[0], x, y, z, s, 0);
    this.arrows[1].rotation.set(0, 0, 0);
    setArrow(this.arrows[1], x, y, s, z);
    this.arrows[2].position.set(x, y, z);
    this.arrows[2].rotation.set(Math.PI / 2, 0, 0);
    const sh = this.arrows[2].getObjectByName('shaft')!;
    const hd = this.arrows[2].getObjectByName('head')!;
    sh.scale.y = Math.max(0.01, s - 0.26);
    sh.position.y = sh.scale.y / 2;
    hd.position.y = sh.scale.y + 0.13;
    this.arrows[2].visible = s > 0.04;
    for (const g of this.arcs) g.position.set(x, y, z);
    this.tagT.position.set(x + 0.75 * this.k, y + 0.6 * this.k, z);
    this.tagR.position.set(x - 0.75 * this.k, y + 0.6 * this.k, z);
  }
}

/** ファイバーの断面図(真ん中の断面を拡大し、板厚を誇張して上に浮かべる) */
export class FiberSection {
  group = new THREE.Group();
  private inst: THREE.InstancedMesh;
  private fs = fibers(12, 2, 14);
  private col = new Float32Array(0);
  axisLine: THREE.LineSegments;
  title = tag('真ん中の断面(拡大)', C.mark, 0.55);
  /** 断面の横に出す、伸び縮みの図(断面は平らなまま回るので、高さに比例する直線) */
  profile = new THREE.Group();
  private prof = new THREE.Group();
  profTag = tag('伸び縮み(高さに比例)', C.mark, 0.42);
  static K = 3.4; // 拡大
  static EX = 2.5; // 板厚の誇張
  constructor() {
    const K = FiberSection.K;
    const EX = FiberSection.EX;
    const n = this.fs.length;
    this.inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.1 }), n);
    this.col = new Float32Array(n * 3);
    this.inst.instanceColor = new THREE.InstancedBufferAttribute(this.col, 3);
    const m4 = new THREE.Matrix4();
    const hwD = (SEC.H / 2 - SEC.tf * EX) / 1000; // 誇張した板厚でのウェブの半分の高さ(m)
    this.fs.forEach((f, i) => {
      let y: number;
      let h: number;
      let w: number;
      if (f.part === 'flange') {
        // 外側から何番目か
        const fromOut = (SEC.H / 2 - Math.abs(f.y)) / SEC.tf; // 0〜1
        y = Math.sign(f.y) * (SEC.H / 2 - fromOut * SEC.tf * EX) / 1000;
        h = (f.h * EX) / 1000;
        w = f.w / 1000;
      } else {
        y = (f.y / ((SEC.H - 2 * SEC.tf) / 2)) * hwD;
        h = ((f.h / (SEC.H - 2 * SEC.tf)) * 2 * hwD * 1000) / 1000;
        w = (f.w * EX) / 1000;
      }
      m4.compose(
        new THREE.Vector3(0, y * K, f.z / 1000 * K),
        new THREE.Quaternion(),
        new THREE.Vector3(0.05, Math.max(0.004, h * K - 0.012), Math.max(0.004, w * K - 0.012)),
      );
      this.inst.setMatrixAt(i, m4);
    });
    this.group.add(this.inst, this.title);
    this.title.position.set(0, HH * K + 0.3, 0);
    // 中立軸の線
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -BB * K - 0.15), new THREE.Vector3(0, 0, BB * K + 0.15)]);
    this.axisLine = new THREE.LineSegments(lg, new THREE.LineDashedMaterial({ color: '#334155', dashSize: 0.04, gapSize: 0.03 }));
    this.axisLine.computeLineDistances();
    this.group.add(this.axisLine);
    // 伸び縮みの図: 縦の軸と、上が縮み(青)・下が伸び(オレンジ)の三角(横の幅 = 伸び縮みの大きさ)
    const hh = HH * K;
    const z0 = -(BB * K + 0.45);
    const tri = (pts: number[], color: string) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
      return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, toneMapped: false }));
    };
    this.prof.add(tri([0, 0, 0, 0, hh, 0, 0, hh, 1], '#0284c7'), tri([0, 0, 0, 0, -hh, 0, 0, -hh, -1], '#ea580c'));
    const sl = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, hh, 1), new THREE.Vector3(0, -hh, -1)]),
      new THREE.LineBasicMaterial({ color: '#1f2a44', toneMapped: false }),
    );
    this.prof.add(sl);
    this.prof.position.z = z0;
    const ax = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, -hh - 0.05, z0), new THREE.Vector3(0, hh + 0.05, z0)]),
      new THREE.LineBasicMaterial({ color: '#334155', toneMapped: false }),
    );
    this.profile.add(this.prof, ax, this.profTag);
    this.profTag.position.set(0, -hh - 0.25, z0);
    this.profile.visible = false;
    this.group.add(this.profile);
  }
  /** 伸び縮みの図の幅(a: 上下の端での幅) */
  setProfile(a: number) {
    this.profile.visible = a > 0.005;
    this.prof.scale.z = Math.max(0.001, a);
  }
  /** 市松模様(区画に分けたことを見せる)。小さく並べるとき用 */
  checker() {
    const a = new THREE.Color('#c4b5fd');
    const b = new THREE.Color('#5b21b6');
    this.fs.forEach((f, i) => {
      const cz = Math.round(f.z / f.w);
      const cy = Math.round(f.y / f.h);
      const c = (cz + cy) % 2 === 0 ? a : b;
      this.col[i * 3] = c.r;
      this.col[i * 3 + 1] = c.g;
      this.col[i * 3 + 2] = c.b;
    });
    this.inst.instanceColor!.needsUpdate = true;
    this.title.visible = false;
    this.axisLine.visible = false;
    this.profile.visible = false;
  }
  /** k: 曲率(κy を 1)。mix: 色の濃さ */
  update(k: number, mix: number) {
    this.fs.forEach((f, i) => writeStressColor(this.col, i * 3, fiberStress(k, f.y), mix, NEUTRAL));
    this.inst.instanceColor!.needsUpdate = true;
  }
}

/** 上のフランジの波打ち(局部座屈の模式図)の上下の動き。x = 梁の長さ方向、z = 幅の方向 */
function waveY(x: number, z: number, w: number) {
  return w * Math.exp(-((x / 1.3) ** 2)) * Math.sin((Math.PI * x) / 0.32) * (z / BB);
}

/** シェルのモデル: 板の厚みの真ん中の面3枚 */
class ShellModel {
  group = new THREE.Group();
  sheets: Sheet[];
  /** 応力の色(P = 真ん中の曲げ、mix = 色の濃さ。0 で鋼の地の色) */
  colorize(P: number, mix: number) {
    const f = bendStressAt(P);
    for (const s of this.sheets) s.colorize(f, mix);
  }
  /** 局部座屈の波(模式図)の大きさ */
  wave = 0;
  constructor(nx = 48, nb = 4, nw = 8) {
    const m = steelMat({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.92 });
    const lm = new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.6 });
    this.sheets = [
      new Sheet(nx, nb, (u, v) => [X0 + SPAN * u, YM, -BB + 2 * BB * v], m, lm, 0.011),
      new Sheet(nx, nb, (u, v) => [X0 + SPAN * u, -YM, -BB + 2 * BB * v], m, lm, 0.011),
      new Sheet(nx, nw, (u, v) => [X0 + SPAN * u, -YM + 2 * YM * v, 0], m, lm, 0.011),
    ];
    for (const s of this.sheets) s.add(this.group);
  }
  update(df: Defl) {
    const w = this.wave;
    this.sheets.forEach((s, k) =>
      s.update((p, o) => {
        df.map(p, o);
        // 上のフランジ(圧縮)の張り出しが、ウェブの線を軸に波打つ(模式図)
        if (k === 0 && w > 0.001) o.y += waveY(p.x, p.z, w);
      }),
    );
  }
}

/** ソリッドのモデル: 3枚の板を、板厚の方向にも要素を重ねた箱で */
class SolidModel {
  group = new THREE.Group();
  sheets: Sheet[];
  colorize(P: number, mix: number) {
    const f = bendStressAt(P);
    for (const s of this.sheets) s.colorize(f, mix);
  }
  constructor(nx = 60, nb = 8, layers = 2, nw = 14) {
    const m = steelMat({ color: '#ffffff', vertexColors: true });
    const lm = new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.55 });
    this.sheets = [
      ...boxSheets([X0, -X0], [HH - TF, HH], [-BB, BB], [nx, layers, nb], m, lm, 0.0045),
      ...boxSheets([X0, -X0], [-HH, -HH + TF], [-BB, BB], [nx, layers, nb], m, lm, 0.0045),
      ...boxSheets([X0, -X0], [-HH + TF, HH - TF], [-TW / 2, TW / 2], [nx, nw, layers], m, lm, 0.0045),
    ];
    for (const s of this.sheets) s.add(this.group);
  }
  /** 局部座屈の波(模式図)の大きさ。シェルと同じ形 */
  wave = 0;
  update(df: Defl) {
    const w = this.wave;
    const yTop = HH - TF - 1e-4;
    for (const s of this.sheets)
      s.update((p, o) => {
        df.map(p, o);
        // 上のフランジの立体(板厚の上から下まで)が、シェルと同じ形で波打つ
        if (w > 0.001 && p.y > yTop) o.y += waveY(p.x, p.z, w);
      });
  }
}

/** ピンと孔(ソリッドで解く所の例)。色は模式図 */
class Lug {
  group = new THREE.Group();
  constructor() {
    const sh = new THREE.Shape();
    const w = 0.32;
    sh.moveTo(-w, -w);
    sh.lineTo(w, -w);
    sh.lineTo(w, 0.05);
    sh.absarc(0, 0.05, w, 0, Math.PI, false);
    sh.lineTo(-w, -w);
    const hole = new THREE.Path();
    hole.absarc(0, 0.05, 0.12, 0, Math.PI * 2, true);
    sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false, curveSegments: 40 });
    g.translate(0, 0, -0.06);
    // 色(模式図): ピンが押す孔の上側ほど濃いオレンジ
    const pos = g.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i) - 0.05;
      const r = Math.hypot(x, y);
      const top = Math.max(0, y / Math.max(r, 1e-6));
      const s = Math.max(0, 1 - (r - 0.12) / 0.22) * (0.35 + 0.65 * top);
      c.set('#c3ccd9').lerp(new THREE.Color('#ea580c'), Math.min(1, s));
      cols.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const plate = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 }));
    // 要素の線(同心円と放射の線)
    const lp: number[] = [];
    for (const z of [0.061, -0.061]) {
      for (let k = 0; k < 4; k++) {
        const r = 0.12 + 0.05 * (k + 1) * (1 + k * 0.25);
        for (let i = 0; i < 48; i++) {
          const a0 = (i / 48) * Math.PI * 2;
          const a1 = ((i + 1) / 48) * Math.PI * 2;
          const p0 = [r * Math.cos(a0), 0.05 + r * Math.sin(a0)];
          const p1 = [r * Math.cos(a1), 0.05 + r * Math.sin(a1)];
          if (p0[1] < -w || p1[1] < -w || Math.abs(p0[0]) > w || Math.abs(p1[0]) > w) continue;
          lp.push(p0[0], p0[1], z, p1[0], p1[1], z);
        }
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        lp.push(0.12 * Math.cos(a), 0.05 + 0.12 * Math.sin(a), z, 0.3 * Math.cos(a), 0.05 + 0.3 * Math.sin(a), z);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(lp), 3));
    const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.5 }));
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.34, 32), new THREE.MeshStandardMaterial({ color: '#8a96aa', metalness: 0.8, roughness: 0.25 }));
    pin.rotation.x = Math.PI / 2;
    pin.position.y = 0.05;
    this.group.add(plate, lines, pin);
  }
}

/** 骨組み(門形)。柱 x = ±3、梁 y = 4。線の要素で描く */
class Frame {
  group = new THREE.Group();
  rods: THREE.Mesh[] = [];
  nodes: THREE.Mesh[] = [];
  /** 接合部(左上)のシェルのモデル */
  joint = new THREE.Group();
  /** 柱の脚(右下)のピン */
  lug = new Lug();
  base: THREE.Mesh;
  arrowsB: THREE.Group[] = [];
  constructor() {
    const rm = new THREE.MeshStandardMaterial({ color: '#1f2a44', roughness: 0.5, transparent: true });
    const nm = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.35, transparent: true });
    const seg = (a: THREE.Vector3, b: THREE.Vector3) => {
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.04), rm);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      if (Math.abs(a.y - b.y) < 1e-6) m.rotation.z = Math.PI / 2;
      this.rods.push(m);
      this.group.add(m);
    };
    seg(new THREE.Vector3(-3, 0, 0), new THREE.Vector3(-3, 4, 0));
    seg(new THREE.Vector3(3, 0, 0), new THREE.Vector3(3, 4, 0));
    seg(new THREE.Vector3(-3, 4, 0), new THREE.Vector3(3, 4, 0));
    const add = (x: number, y: number) => {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), nm);
      n.position.set(x, y, 0);
      this.nodes.push(n);
      this.group.add(n);
    };
    for (let i = 0; i <= 8; i++) {
      add(-3, i * 0.5);
      add(3, i * 0.5);
    }
    for (let i = 1; i < 12; i++) add(-3 + i * 0.5, 4);
    // 左の柱脚は固定(台)
    this.base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.7), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 }));
    this.base.position.set(-3, -0.1, 0);
    this.group.add(this.base);
    // 右の柱脚のピン(ソリッドで解く所)
    this.lug.group.scale.setScalar(0.6);
    this.lug.group.position.set(3, -0.02, 0);
    this.group.add(this.lug.group);
    // 接合部のシェル: 柱(縦)と梁(横)の H形を、板の真ん中の面で
    const m = steelMat({ color: '#c4cede', transparent: true });
    const lm = new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.6 });
    const sh = (s: Sheet) => s.add(this.joint);
    const cx = -3;
    const yb = 4;
    // 柱: フランジ x = cx ± YM(縦の面)、ウェブ z = 0
    for (const sx of [-1, 1]) sh(new Sheet(5, 12, (u, v) => [cx + sx * YM, 2.75 + 1.85 * v, -BB + 2 * BB * u], m, lm));
    sh(new Sheet(6, 12, (u, v) => [cx - YM + 2 * YM * u, 2.75 + 1.85 * v, 0], m, lm));
    // 梁: フランジ y = yb ± YM、ウェブ z = 0
    for (const sy of [-1, 1]) sh(new Sheet(12, 4, (u, v) => [cx + YM + 1.35 * u, yb + sy * YM, -BB + 2 * BB * v], m, lm));
    sh(new Sheet(12, 6, (u, v) => [cx + YM + 1.35 * u, yb - YM + 2 * YM * v, 0], m, lm));
    // 柱の中の補剛材(梁のフランジの高さ)
    for (const sy of [-1, 1]) sh(new Sheet(6, 4, (u, v) => [cx - YM + 2 * YM * u, yb + sy * YM, -BB + 2 * BB * v], m, lm));
    this.group.add(this.joint);
    // 切り口に渡す変位の矢印(紫)
    for (let k = 0; k < 4; k++) {
      const a = arrow(C.mark);
      a.scale.set(0.6, 1, 0.6);
      this.arrowsB.push(a);
      this.group.add(a);
    }
  }
}

export interface Lab2 {
  type: ElemType;
  p: number;
  size: number;
}

export const TYPE_NAME: Record<ElemType, string> = { beam: 'ビーム', fiber: 'ファイバー', shell: 'シェル', solid: 'ソリッド' };

/**
 * 束か、貼り合わせか(模式図): 長方形の材を薄い板 5 枚に分けたもの。
 *  loose = 束ねただけ(1枚ずつ自分の芯のまわりで曲がり、互いに滑る。端がのこぎりの歯になる)
 *  glued = 貼り合わせ(断面は平らなまま。ファイバーはこちら)
 * 曲がりは一様(純曲げ)として描く。同じ曲げなら、束ねただけの方は 5² = 25 倍曲がる。
 */
class StripStack {
  group = new THREE.Group();
  readonly n = 5;
  readonly len = 3.2;
  readonly h = 0.16;
  readonly w = 0.5;
  private seg = 48;
  private meshes: THREE.Mesh[] = [];
  private sup: THREE.Mesh[] = [];
  load = arrow(C.load);
  constructor(private glued: boolean) {
    const nv = (this.seg + 1) * 4;
    for (let i = 0; i < this.n; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      const ix: number[] = [];
      // 4つの角: 0 = 上手前, 1 = 上奥, 2 = 下奥, 3 = 下手前
      for (let k = 0; k < this.seg; k++) {
        const a = k * 4;
        const b = a + 4;
        for (let c = 0; c < 4; c++) {
          const c1 = (c + 1) % 4;
          ix.push(a + c, b + c, b + c1, a + c, b + c1, a + c1);
        }
      }
      // 両端のふた
      const e = this.seg * 4;
      ix.push(0, 2, 1, 0, 3, 2, e, e + 1, e + 2, e, e + 2, e + 3);
      g.setIndex(ix);
      const m = new THREE.Mesh(g, steelMat({ color: i % 2 ? '#8796ad' : '#c4cede', flatShading: true }));
      m.frustumCulled = false;
      this.meshes.push(m);
      this.group.add(m);
    }
    const sm = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 });
    for (let k = 0; k < 2; k++) {
      const tri = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.13, 0.18, 3), sm);
      this.sup.push(tri);
      this.group.add(tri);
    }
    this.load.scale.set(0.9, 1, 0.9);
    this.group.add(this.load);
  }
  /** kappa: 曲がり(1/半径)。load: 押す力の矢印の大きさ(0〜1) */
  update(kappa: number, load: number) {
    const { n, len, h, w, seg } = this;
    const k = Math.max(1e-6, kappa);
    const R = 1 / k;
    const yEnd = R - R * Math.cos((len / 2) * k);
    const pt = (s: number, yl: number, ya: number): [number, number] => {
      const d = yl - ya;
      const th = s * k;
      return [(R - d) * Math.sin(th), ya + R - (R - d) * Math.cos(th) - yEnd];
    };
    for (let i = 0; i < n; i++) {
      const yi = (i - (n - 1) / 2) * h;
      const ya = this.glued ? 0 : yi;
      const pos = this.meshes[i].geometry.attributes.position as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      for (let j = 0; j <= seg; j++) {
        const s = -len / 2 + (len * j) / seg;
        const [xt, yt] = pt(s, yi + h / 2 - 0.004, ya);
        const [xb, yb] = pt(s, yi - h / 2 + 0.004, ya);
        a.set([xt, yt, w / 2, xt, yt, -w / 2, xb, yb, -w / 2, xb, yb, w / 2], j * 12);
      }
      pos.needsUpdate = true;
      this.meshes[i].geometry.computeVertexNormals();
    }
    const bottom = -(n / 2) * h;
    this.sup.forEach((t, j) => t.position.set((j ? 1 : -1) * (len / 2 - 0.05), bottom - 0.09, 0));
    const top = (n / 2) * h - yEnd + 0.03;
    setArrow(this.load, 0, top + 0.55 * load, -0.55 * load);
    this.load.visible = load > 0.05;
  }
}

export class Stage2Show extends ShowBase {
  private df = new Defl();
  /** ビーム(弾性の断面)のたわみ。弾性なので、降伏を超えても比例のまま */
  private dfE = new Defl();
  private real = new RealH();
  private beam = new LineBeam();
  private fiberLine = new LineBeam();
  private fiberSec = new FiberSection();
  private shell = new ShellModel();
  private solid = new SolidModel();
  private sup = new Supports();
  private md = new MomentDiagram();
  private dof6 = new DofGizmo(true, 1.6);
  private dof3 = new DofGizmo(false, 0.11);
  /** 平らなままの断面(ビームの場面) */
  private planes: THREE.Mesh[] = [];
  /** ファイバーの線に沿って並べる、区画に分けた小さな断面(市松模様) */
  private miniFib: FiberSection[] = [];
  /** 引いた画面で浮かべるビームの断面の図(板厚 2.5 倍、塗りつぶし)と札 */
  private beamIcon: THREE.Mesh;
  private iconTags = [tag('断面は数字1つ', C.mark, 0.62), tag('断面を区画に分ける', C.mark, 0.62)];
  /** シェルの場面で、厚みのある板が面へ縮む */
  private ghost = new RealH();
  private lug = new Lug();
  private portal = new Frame();
  /** 4つを並べるときの見出し */
  private names: THREE.Sprite[] = [];
  /** 4つの表し方の置き場所(z) */
  private rows: THREE.Group[] = [];
  private notes = { a: tag('', C.mark, 0.45), b: tag('', C.mark, 0.45), c: tag('', C.red, 0.42) };
  /** 束か、貼り合わせか */
  private stacks = [new StripStack(false), new StripStack(true)];
  private stackTags = [tag('束ねただけ', '#475569', 0.55), tag('貼り合わせ(ファイバー)', C.mark, 0.55)];
  private endTags = [tag('端がずれる', '#475569', 0.42), tag('端は1枚の平らな面', C.mark, 0.42)];
  /** ビームの場面: 最初に降伏に届く所(真ん中の上下の縁) */
  private firstYield = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.6 })));
  private fyTag = tag('最初に降伏に届く所(σ = M/Z で計算)', C.red, 0.42);
  info = { phase: -1, k: 0, p: 0 };
  lab: Lab2 = { type: 'fiber', p: 0.7, size: 50 };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-1.75);
    // 4つの置き場所(ビーム・ファイバー・シェル・ソリッド)
    for (let k = 0; k < 4; k++) {
      const g = new THREE.Group();
      this.rows.push(g);
      this.scene.add(g);
      // 比べる場面の名札。材料の扱いの違いも書く(ビームだけ弾性の断面)
      const n = tag(['ビーム(弾性)', 'ファイバー(弾塑性)', 'シェル(弾塑性)', 'ソリッド(弾塑性)'][k], C.mark, 1.6);
      n.renderOrder = 20; // 手前の梁に隠れないよう、最後に描く
      this.names.push(n);
      this.scene.add(n);
    }
    this.rows[0].add(this.beam.group);
    this.rows[1].add(this.fiberLine.group, this.fiberSec.group);
    this.rows[2].add(this.shell.group);
    this.rows[3].add(this.solid.group);
    this.fiberSec.group.position.set(0, 1.6, 0);
    this.fiberSec.group.rotation.y = -Math.PI / 2 + 0.35;
    // 平らなままの断面(H形の薄い板)
    const pm = new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.35, side: THREE.DoubleSide, toneMapped: false });
    // ファイバーの断面図と同じく板厚を 2.5 倍に誇張(引いた画面でも見えるように)
    const TFX = TF * FiberSection.EX;
    const TWX = TW * FiberSection.EX;
    const hs = new THREE.Shape();
    hs.moveTo(-BB, HH);
    hs.lineTo(BB, HH);
    hs.lineTo(BB, HH - TFX);
    hs.lineTo(TWX / 2, HH - TFX);
    hs.lineTo(TWX / 2, -HH + TFX);
    hs.lineTo(BB, -HH + TFX);
    hs.lineTo(BB, -HH);
    hs.lineTo(-BB, -HH);
    hs.lineTo(-BB, -HH + TFX);
    hs.lineTo(-TWX / 2, -HH + TFX);
    hs.lineTo(-TWX / 2, HH - TFX);
    hs.lineTo(-BB, HH - TFX);
    const hg = new THREE.ShapeGeometry(hs);
    hg.rotateY(Math.PI / 2);
    // 要素ごとに1つ(12 要素の真ん中)
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(hg, pm.clone());
      this.planes.push(m);
      this.rows[0].add(m);
    }
    {
      // 板厚を 2.5 倍にした H(ファイバーの断面図と同じ誇張)
      const EX = FiberSection.EX;
      const tf = TF * EX;
      const tw = TW * EX;
      const hs2 = new THREE.Shape();
      hs2.moveTo(-BB, HH);
      hs2.lineTo(BB, HH);
      hs2.lineTo(BB, HH - tf);
      hs2.lineTo(tw / 2, HH - tf);
      hs2.lineTo(tw / 2, -HH + tf);
      hs2.lineTo(BB, -HH + tf);
      hs2.lineTo(BB, -HH);
      hs2.lineTo(-BB, -HH);
      hs2.lineTo(-BB, -HH + tf);
      hs2.lineTo(-tw / 2, -HH + tf);
      hs2.lineTo(-tw / 2, HH - tf);
      hs2.lineTo(-BB, HH - tf);
      const g2 = new THREE.ShapeGeometry(hs2);
      g2.rotateY(Math.PI / 2);
      this.beamIcon = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ color: '#7c3aed', side: THREE.DoubleSide, toneMapped: false }));
      this.rows[0].add(this.beamIcon);
      this.rows[0].add(this.iconTags[0]);
      this.rows[1].add(this.iconTags[1]);
    }
    for (let i = 0; i < 12; i++) {
      const f = new FiberSection();
      f.checker();
      f.group.scale.setScalar(1 / FiberSection.K);
      this.miniFib.push(f);
      this.rows[1].add(f.group);
    }
    this.scene.add(this.real.group, this.sup.group, this.md.group, this.dof6.group, this.dof3.group, this.ghost.group, this.lug.group, this.portal.group);
    this.scene.add(this.notes.a, this.notes.b, this.notes.c);
    this.stacks.forEach((st, i) => {
      st.group.position.set(0, i === 0 ? 1.35 : -0.05, 0);
      this.scene.add(st.group);
    });
    this.scene.add(...this.stackTags, ...this.endTags, ...this.firstYield, this.fyTag);
    for (const p of this.ghost.parts) {
      const m = p.mesh.material as THREE.MeshStandardMaterial;
      p.mesh.material = m.clone();
    }
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
    // 前の場面で塗った応力の色を、鋼の地の色に戻す
    this.shell.colorize(0, 0);
    this.solid.colorize(0, 0);
  }

  private hideAll() {
    for (const o of [this.real.group, this.sup.group, this.md.group, this.dof6.group, this.dof3.group, this.ghost.group, this.lug.group, this.portal.group, ...this.rows, ...this.names, this.notes.a, this.notes.b, this.notes.c, ...this.stacks.map((s) => s.group), ...this.stackTags, ...this.endTags, ...this.firstYield, this.fyTag])
      o.visible = false;
    this.fiberSec.group.visible = true;
    for (const p of this.planes) p.visible = false;
    for (const f of this.miniFib) f.group.visible = false;
    this.beamIcon.visible = false;
    for (const tg of this.iconTags) tg.visible = false;
    // ファイバーの寄りの場面で消した梁の線・節点を戻す(場面を離れても消えたままだった)
    this.fiberLine.group.traverse((o) => (o.visible = true));
    fade(this.fiberLine.group, 1);
    this.shell.wave = 0;
    this.solid.wave = 0;
  }

  /** 1つの表し方を真ん中に出す */
  private solo(k: number) {
    this.rows.forEach((g, i) => {
      g.visible = i === k;
      g.position.set(0, 0, 0);
      if (i === k) {
        g.traverse((o) => (o.visible = true));
        fade(g, 1);
      }
    });
    for (const p of this.planes) p.visible = false;
    // 小さな断面は、場面が sectionMarks で出す(見出しや補助線は出さない)
    for (const f of this.miniFib) {
      f.group.visible = false;
      f.title.visible = f.axisLine.visible = f.profile.visible = false;
    }
    this.beamIcon.visible = false;
    for (const tg of this.iconTags) tg.visible = false;
  }

  /** 見せる場面の番号 → 中の場面の番号(「束か、貼り合わせか」(2)は補足へ移した) */
  map: number[] = [0, 1, 3, 4, 5, 6, 7, 8];

  protected tick() {
    const s = this.map[this.sceneIndex] ?? 8;
    const c = this.clock;
    this.hideAll();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickIntro(this.cyc(30, c), narrow);
    else if (s === 1) this.tickBeam(this.cyc(31, c), narrow);
    else if (s === 2) this.tickStack(this.cyc(26, c), narrow);
    else if (s === 3) this.tickFiber(this.cyc(36, c), narrow);
    else if (s === 4) this.tickShell(this.cyc(31, c), narrow);
    else if (s === 5) this.tickSolid(this.cyc(38, c), narrow);
    else if (s === 6) this.tickCompare(this.cyc(22, c), narrow);
    else if (s === 7) this.tickSub(this.cyc(34, c), narrow);
    else this.tickLab(narrow);
  }

  /** 梁1本の構図(カードを避けて右寄り) */
  private lookBeam(narrow: boolean, az = 34, el = 18, cy = 0.15) {
    if (narrow) this.look(0.15, cy + 0.3, 3.3, 1.6, az, el);
    else this.look(0, cy + 0.15, 3.3, 1.3, az, el);
  }

  /** ビームの塗りつぶしの断面と、ファイバーの市松の断面を、線に沿って置く */
  private sectionMarks(beam: number, fib: number, big = false) {
    if (big) {
      // 引いた画面: 各列の真ん中の上に、断面を正面向きの図として浮かべる(カメラの向き az ≒ 40°)
      const yaw = THREE.MathUtils.degToRad(40) - Math.PI / 2;
      const y = -this.df.at(0) + 0.95;
      this.beamIcon.visible = beam > 0.01;
      this.beamIcon.position.set(0, y, 0);
      this.beamIcon.rotation.set(0, yaw, 0);
      this.beamIcon.scale.setScalar(2.2);
      fade(this.beamIcon, beam);
      const f = this.miniFib[0];
      f.checker();
      f.group.visible = fib > 0.01;
      f.group.position.set(0, y, 0);
      f.group.rotation.set(0, yaw, 0);
      f.group.scale.setScalar(2.2 / FiberSection.K);
      this.iconTags.forEach((tg, i) => {
        tg.visible = (i === 0 ? beam : fib) > 0.6;
        tg.position.set(1.45, y - 0.05, 0);
      });
      for (const p of this.planes) p.visible = false;
      for (let i = 1; i < this.miniFib.length; i++) this.miniFib[i].group.visible = false;
      return;
    }
    this.beamIcon.visible = false;
    for (const tg of this.iconTags) tg.visible = false;
    // 要素ごとに1つ: 12 要素(節点の間)の真ん中
    const xs = this.miniFib.map((_, i) => X0 + (SPAN * (i + 0.5)) / 12);
    this.miniFib.forEach((f, i) => {
      const x = xs[i];
      f.group.visible = fib > 0.01;
      f.group.position.set(x, -this.df.at(x), 0);
      f.group.rotation.set(0, 0, -Math.atan(this.df.slope(x)));
      f.group.scale.setScalar(1 / FiberSection.K);
    });
  }

  /**
   * 要素ごとの断面を置いて色を付ける(P = 真ん中の曲げ、mix = 色の濃さ)。
   * ビーム: 紫の板。縁が降伏に届いた要素(M ≧ My)は断面まるごと赤。ファイバー: 区画ごとの応力の色(mix 0 なら市松)
   */
  private elemSections(P: number, mix: number, show = 1) {
    const red = new THREE.Color(C.red);
    const purple = new THREE.Color(C.mark);
    this.beamIcon.visible = false;
    for (const tg of this.iconTags) tg.visible = false;
    this.planes.forEach((m, i) => {
      const x = X0 + (SPAN * (i + 0.5)) / 12;
      m.visible = show > 0.01;
      const yl = P * (1 - Math.abs(x) / (SPAN / 2)) >= 1;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(yl ? red : purple);
      mat.opacity = (yl ? 0.9 : 0.55) * show;
      m.position.set(x, -this.dfE.at(x), 0);
      m.rotation.set(0, 0, -Math.atan(this.dfE.slope(x)));
      m.scale.setScalar(1);
    });
    this.miniFib.forEach((f, i) => {
      const x = X0 + (SPAN * (i + 0.5)) / 12;
      f.group.visible = show > 0.01;
      f.group.position.set(x, -this.df.at(x), 0);
      f.group.rotation.set(0, 0, -Math.atan(this.df.slope(x)));
      f.group.scale.setScalar(1 / FiberSection.K);
      if (mix < 0.01) f.checker();
      else f.update(curvatureAt(P * (1 - Math.abs(x) / (SPAN / 2))), mix);
      f.title.visible = f.axisLine.visible = f.profile.visible = false;
      fade(f.group, show);
    });
  }

  /** 全部の形を、たわみ df で置く */
  private pose(p: number, plastic = false) {
    this.df.set(p, plastic, 1);
    this.dfE.set(p, false, 1);
    this.real.update(this.df);
    // ビームはこの映像では弾性の断面。弾塑性で比べる場面でも、ビームの列だけは弾性のたわみ
    this.beam.update(this.dfE);
    this.fiberLine.update(this.df);
    this.shell.update(this.df);
    this.solid.update(this.df);
    this.sup.update(p, this.df);
  }

  // 0 4つの表し方
  private tickIntro(t: number, narrow: boolean) {
    // 曲げ(真ん中): 0.3 My → 13〜23 秒で 1.11 My(全塑性 1.12 My の手前)。4つを同じ荷重で曲げ比べる
    const P = 0.3 * ramp(t, 1, 3) + 0.81 * ramp(t, 13, 23);
    this.pose(P, true);
    const split = ramp(t, 5, 9);
    // 本物の H形鋼 → 4つの表し方が手前へ並ぶ
    this.real.group.visible = split < 0.98;
    fade(this.real.group, 1 - split);
    this.sup.group.visible = split < 0.5;
    const zs = [-2.4, -0.8, 0.8, 2.4];
    this.rows.forEach((g, k) => {
      g.visible = split > 0.02;
      g.position.set(0, 0, zs[k] * smooth(split));
      fade(g, split);
      const n = this.names[k];
      n.visible = split > 0.6;
      n.position.set(X0 - 1.25, 0.05, zs[k] * smooth(split));
    });
    this.fiberSec.group.visible = false;
    // 要素ごとの断面(9 秒〜)と、応力の色(12 秒〜)。4つとも同じ式の色
    const mix = ramp(t, 12, 13.5);
    this.elemSections(P, mix, ramp(t, 9, 10.5));
    this.shell.colorize(P, mix);
    this.solid.colorize(P, mix);
    this.info.phase = t < 5 ? 0 : t < 12 ? 1 : t < 24 ? 2 : 3;
    this.caption =
      t < 5
        ? '同じ H形鋼の梁。真ん中を押す'
        : t < 12
          ? 'これを、4通りの要素で表す(ビームとファイバーは、要素ごとに断面を持つ)'
          : t < 24
            ? '4つとも同じように曲げていく。真ん中から降伏(赤)が広がる'
            : '降伏の見え方が違う: ビームは要素まるごと、ほかは断面・面・立体の中で';
    if (split < 0.5) this.lookBeam(narrow, 34, 22);
    else if (narrow) this.look(-0.2, 0.1, 4.4, 2.8, 34 + 6 * split, 22 + 8 * split);
    else this.look(-0.35, 0.0, 4.6, 2.3, 34 + 6 * split, 22 + 8 * split);
  }

  // 1 ビーム
  private tickBeam(t: number, narrow: boolean) {
    this.solo(0);
    const collapse = ramp(t, 1, 4);
    // 曲げ(真ん中): 0.75 My → 19〜23 秒で 1.1 My まで(ビームは弾性のまま比例で計算が続く)
    const p = 0.75 * ramp(t, 8, 10.5) + 0.35 * ramp(t, 19, 23);
    this.pose(p);
    // 本物の H形鋼が薄れて、線と節点になる
    this.real.group.visible = collapse < 0.98;
    fade(this.real.group, 1 - collapse);
    fade(this.beam.group, collapse);
    this.sup.group.visible = true;
    this.dof6.place(0, 0, 0, 0);
    // 要素ごとの断面(紫の H の板)。縁が降伏に届いた要素は、断面まるごと赤
    const pl = ramp(t, 4.5, 6) * (1 - ramp(t, 29.5, 31));
    const red = new THREE.Color(C.red);
    const purple = new THREE.Color(C.mark);
    this.planes.forEach((m, i) => {
      const x = X0 + (SPAN * (i + 0.5)) / 12;
      m.visible = pl > 0.01;
      const mm = p * (1 - Math.abs(x) / (SPAN / 2));
      const yl = mm >= 1;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.color.copy(yl ? red : purple);
      mat.opacity = (yl ? 0.9 : 0.55) * pl;
      m.position.set(x, -this.dfE.at(x), 0);
      m.rotation.set(0, 0, -Math.atan(this.dfE.slope(x)));
      m.scale.setScalar(1);
    });
    this.md.update(ramp(t, 12, 14.5) * 0.65 * (p / 0.75), -HH - 0.35);
    this.info.phase = t < 6 ? 0 : t < 12 ? 1 : t < 19 ? 2 : t < 25 ? 3 : 4;
    this.caption =
      t < 6
        ? '断面を1本のバネにまとめ、梁を1本の線で表す'
        : t < 12
          ? '入れるもの: 断面の数字(断面積・断面2次モーメント)と材料の硬さ'
          : t < 19
            ? '出てくるもの: たわみと、曲げモーメントなどの断面力'
            : t < 25
              ? '曲げを増やす。縁が降伏に届いた要素は、断面まるごと赤'
              : '見えないもの: 断面の中で降伏がどこまで広がったか、板の波打ち';
    this.lookBeam(narrow);
  }

  // 2 束か、貼り合わせか(ファイバーは細いビームの束ではない)
  private tickStack(t: number, narrow: boolean) {
    // 同じ力: 貼り合わせ κ、束ねただけ 25κ。9 秒からは、同じだけ曲げて端を比べる
    const load = ramp(t, 3, 5.5);
    const same = ramp(t, 9, 11) * (1 - ramp(t, 24, 25.5));
    const kg = 0.012 * load;
    const kl = 0.3 * load;
    const K2 = 0.3;
    this.stacks[0].update(kl + (K2 - kl) * same, load * (1 - same));
    this.stacks[1].update(kg + (K2 - kg) * same, load * (1 - same));
    this.stacks.forEach((st, i) => {
      st.group.visible = true;
      const tg = this.stackTags[i];
      tg.visible = true;
      tg.position.set(0.9, st.group.position.y + (i === 0 ? 0.62 : 0.52), 0);
      const et = this.endTags[i];
      et.visible = same > 0.7 && t < 24;
      et.position.set(1.95, st.group.position.y - 0.62, 0.3);
    });
    this.info.phase = t < 3 ? 0 : t < 9 ? 1 : t < 16 ? 2 : 3;
    this.caption =
      t < 3
        ? '細いビームを束ねたもの? それとも、貼り合わせた1本?'
        : t < 9
          ? '同じ力で押すと、束ねただけの方は 25 倍曲がる(5枚の場合)'
          : t < 16
            ? '同じだけ曲げて端を見る。束はずれ、貼り合わせは平らなまま'
            : 'ファイバーは貼り合わせの方。区画は自分では動かない';
    // 端が見えるよう、少し右から
    if (narrow) this.look(0.25, 0.45, 2.7, 2.2, 30, 12);
    else this.look(0, 0.4, 2.8, 1.85, 30, 12);
  }

  // 2 ファイバー
  private tickFiber(t: number, narrow: boolean) {
    this.solo(1);
    // 曲げモーメント(真ん中): 0.3 My で止めて仕組みを見せ、19 秒から 1.11 My(全塑性 1.12 My の手前)まで
    const p = t < 18 ? 0.3 * ramp(t, 2, 4) : 0.3 + 0.81 * ramp(t, 19, 29);
    this.pose(p, true);
    this.sup.group.visible = true;
    // 大きく浮かべた断面図はやめ、要素ごとの断面そのものを応力の色で塗る
    this.fiberSec.group.visible = false;
    const sec = ramp(t, 1, 3.5);
    this.sectionMarks(0, sec);
    // 1つの要素(真ん中の右隣)に寄る: 6〜8 秒で寄り、29.5〜32 秒で引く
    const FOC = 6;
    const zoom = ramp(t, 6, 8) * (1 - ramp(t, 29.5, 32));
    const mix = ramp(t, 3, 5);
    let kF = 0;
    this.miniFib.forEach((f, i) => {
      const x = X0 + (SPAN * (i + 0.5)) / 12;
      // 両端で支えて真ん中を押す梁: 曲げは真ん中で最大、支点で 0 の三角形
      const m = p * (1 - Math.abs(x) / (SPAN / 2));
      const k = curvatureAt(m);
      f.update(k, mix);
      f.profTag.visible = false;
      if (i === FOC) {
        kF = k;
        f.axisLine.visible = zoom > 0.5;
        f.setProfile(ramp(t, 12, 13.5) * (1 - ramp(t, 29.5, 30.5)) * 0.16 * Math.min(4, k / curvatureAt(0.3 * (1 - Math.abs(x) / (SPAN / 2)))) ** 0.5);
        fade(f.group, sec);
      } else fade(f.group, sec * (1 - 0.92 * zoom));
    });
    // 寄っている間は、手前に大きく映る梁の線・節点・押す力・支点を消す
    this.fiberLine.group.visible = zoom < 0.98;
    fade(this.fiberLine.group, 1 - zoom);
    this.sup.group.visible = zoom < 0.3;
    this.info.phase = t < 6 ? 0 : t < 12 ? 1 : t < 18 ? 2 : t < 30 ? 3 : 4;
    this.info.k = kF;
    this.info.p = p;
    this.caption =
      t < 6
        ? '要素ごとに、区画に分けた断面を持つ。色は区画ごとの応力'
        : t < 12
          ? '1つの要素の断面に寄る。入れるもの: 断面の形と分け方、鋼の降伏の性質'
          : t < 18
            ? '貼り合わせなので、伸び縮みは高さに比例(右の三角)'
            : t < 30
              ? '曲げを増やす。外側の区画から降伏(赤)が広がる'
              : '引いて見ると、降伏したのは曲げの大きい真ん中の要素だけ';
    // カメラ: 梁全体 ⇄ 1つの要素の断面(断面を正面に近い向きから、少し右に置く)
    const xF = X0 + (SPAN * (FOC + 0.5)) / 12;
    const yF = -this.df.at(xF);
    const az = 72;
    const r = THREE.MathUtils.degToRad(az);
    const off = narrow ? 0.18 : 0.32;
    const far = narrow ? [0.15, 0.45, 3.3, 1.6, 34, 18, 0] : [-0.4, 0.3, 3.8, 1.3, 34, 18, 0];
    const near = narrow ? [xF - off * Math.cos(r), yF + 0.05, 0.5, 0.62, az, 10, off * Math.sin(r)] : [xF - off * Math.cos(r), yF, 0.75, 0.46, az, 10, off * Math.sin(r)];
    const L = (i: number) => far[i] + (near[i] - far[i]) * zoom;
    this.look(L(0), L(1), L(2), L(3), L(4), L(5), L(6));
  }

  // 3 シェル
  private tickShell(t: number, narrow: boolean) {
    this.solo(2);
    // 曲げ(真ん中): 0.3 My → 9〜18 秒で 1.11 My(ファイバーと同じ荷重の流れ)
    const p = 0.3 * ramp(t, 1, 3) + 0.81 * ramp(t, 9, 18);
    const flat = ramp(t, 2.5, 6);
    // さらに(20 秒〜): 上のフランジが波打つ(模式図)
    this.shell.wave = 0.075 * ramp(t, 20, 23) * (1 - ramp(t, 28.5, 30));
    this.pose(p, true);
    this.shell.colorize(p, ramp(t, 7, 8.5));
    // 厚みのある板 → 厚みの真ん中の面へ
    this.ghost.update(this.df);
    this.ghost.group.visible = flat < 0.98;
    fade(this.ghost.group, 0.75 * (1 - flat));
    fade(this.shell.group, 0.25 + 0.75 * flat);
    this.sup.group.visible = true;
    this.dof6.place(0, 0, 0, 0);
    this.notes.a.visible = t > 20.5 && t < 28.5;
    retag(this.notes.a, '上のフランジが波打つ(模式図)', C.mark, 0.45);
    this.notes.a.position.set(0, YM + 0.55, -0.1);
    this.info.phase = t < 8 ? 0 : t < 19 ? 1 : t < 28.5 ? 2 : 3;
    this.caption =
      t < 8
        ? '板を、厚みのない面で表す。厚みは数字で持つ'
        : t < 19
          ? '曲げを増やす。板の各点の応力が出る。外側から降伏(ファイバーと同じ)'
          : t < 28.5
            ? 'さらに: 板そのものがあるので、波打つ形(局部座屈)も表せる'
            : '見えないもの: 板厚の中の細かい応力';
    // 波を見せるときは斜め上から
    const up = ramp(t, 19, 21) * (1 - ramp(t, 28.5, 30));
    if (up > 0.01) {
      if (narrow) this.look(-0.1, 0.2, 2.2 - 0.3 * up, 1.4, 20 + 25 * up, 14 + 22 * up);
      else this.look(-0.9 + 0.5 * up, 0.15, 3.6 - 1.2 * up, 1.3, 20 + 25 * up, 14 + 22 * up);
    } else this.lookBeam(narrow);
  }

  // 4 ソリッド
  private tickSolid(t: number, narrow: boolean) {
    this.solo(3);
    // 曲げ(真ん中): 0.3 My → 5〜13 秒で 1.11 My(ファイバー・シェルと同じ荷重の流れ)
    const p = 0.3 * ramp(t, 1, 3) + 0.81 * ramp(t, 5, 13);
    // さらに(13〜19 秒): シェルと同じく、上のフランジが波打つ(模式図)。板厚に寄る前に戻す(板厚の2層を見やすく)
    const wv = 0.075 * ramp(t, 13.5, 16) * (1 - ramp(t, 18, 19.5));
    this.solid.wave = wv;
    this.pose(p, true);
    this.solid.colorize(p, ramp(t, 3, 4.5));
    this.sup.group.visible = true;
    // さらに(19〜27 秒): 上のフランジの先(真ん中の近く)の板厚に寄る。厚みの方向にも2層に切ってある
    const zin = ramp(t, 19, 21.5) * (1 - ramp(t, 25, 27));
    // さらに(27〜35 秒): ピンと孔
    const lug = ramp(t, 27.5, 29.5) * (1 - ramp(t, 35, 36));
    this.lug.group.visible = lug > 0.01;
    fade(this.lug.group, lug);
    this.lug.group.position.set(1.4, -0.95 + 0.6 * lug, 1.3);
    this.lug.group.scale.setScalar(1.6);
    this.sup.group.visible = zin < 0.3;
    this.notes.a.visible = t > 14.5 && t < 19;
    retag(this.notes.a, '上のフランジが波打つ(模式図)', C.mark, 0.45);
    this.notes.a.position.set(0, YM + 0.55, -0.1);
    this.info.phase = t < 4 ? 0 : t < 13 ? 1 : t < 19 ? 2 : t < 27 ? 3 : t < 35 ? 4 : 5;
    this.caption =
      t < 4
        ? '立体のまま、板の厚みの方向にも細かく切る'
        : t < 13
          ? '曲げを増やす。立体の各点の応力が出る。外側から降伏(ファイバー・シェルと同じ)'
          : t < 19
            ? 'さらに: 板そのものがあるので、シェルと同じく波打つ形(局部座屈)も表せる'
            : t < 27
              ? 'さらに: 板厚の中の応力まで出る(厚みの方向にも切っているから)'
              : t < 35
                ? 'さらに: ピンや孔のまわりのような立体的な所に向く(色は模式図)'
                : '注意: 重い。薄い板に少ない層で使うと、硬すぎる答えになることがある';
    // 波を見せるときは斜め上から(シェルと同じ)
    const up = ramp(t, 13, 15) * (1 - ramp(t, 18.5, 19.5));
    if (zin > 0.01) {
      const k = smooth(zin);
      const base = narrow ? { cx: 0.15, cy: 0.45, hw: 3.3, hh: 1.6 } : { cx: -0.4, cy: 0.3, hw: 3.8, hh: 1.3 };
      // 上のフランジの先(真ん中の少し右。押す力の矢印をよける)の、板厚 20 mm を2層に分けた所へ寄る(波の分も足す)
      const xe = 0.45;
      const ze = BB - 0.04;
      const ty = HH - this.df.at(xe) - TF / 2 + waveY(xe, ze, wv);
      this.look(base.cx + (xe - base.cx) * k, base.cy + (ty - base.cy) * k, base.hw + (0.16 - base.hw) * k, base.hh + (0.11 - base.hh) * k, 34 - 20 * k, 18 + 4 * k, ze * k);
    } else if (lug > 0.01) {
      if (narrow) this.look(0.6, 0.2, 2.6, 1.6, 25, 18, 0.6);
      else this.look(0.1, 0.15, 3.0, 1.4, 25, 18, 0.6);
    } else if (up > 0.01) {
      if (narrow) this.look(-0.1, 0.2, 2.2 - 0.3 * up, 1.4, 20 + 25 * up, 14 + 22 * up);
      else this.look(-0.9 + 0.5 * up, 0.15, 3.6 - 1.2 * up, 1.3, 20 + 25 * up, 14 + 22 * up);
    } else this.lookBeam(narrow);
  }

  // 5 4つを比べる
  private tickCompare(t: number, narrow: boolean) {
    // 1本目と同じ見せ方: 同じ荷重(真ん中の曲げ 1.11 My)で、要素ごとの断面と応力の色
    const P = 1.11;
    this.pose(P, true);
    // シェルとソリッドは、同じく上のフランジの波打ち(模式図)も
    this.shell.wave = this.solid.wave = 0.05 * ramp(t, 3, 5);
    this.shell.update(this.df);
    this.solid.update(this.df);
    const zs = [-2.4, -0.8, 0.8, 2.4];
    this.rows.forEach((g, k) => {
      g.visible = true;
      fade(g, 1);
      g.position.set(0, 0, zs[k]);
      const n = this.names[k];
      n.visible = true;
      n.position.set(X0 - 1.25, 0.05, zs[k]);
    });
    this.fiberSec.group.visible = false;
    this.elemSections(P, 1, 1);
    this.shell.colorize(P, 1);
    this.solid.colorize(P, 1);
    this.md.update(0, 0);
    this.info.phase = t < 12 ? 0 : 1;
    this.caption = t < 12 ? '同じ梁、同じ荷重。見えるものと計算の重さが違う' : '要素は形の表し方。弾性か弾塑性かは、別に選ぶ';
    if (narrow) this.look(-0.2, 0.1, 4.4, 2.8, 40, 30);
    else this.look(-0.35, 0.0, 4.6, 2.3, 40, 30);
  }

  // 6 全体と部分
  private tickSub(t: number, narrow: boolean) {
    const f = this.portal;
    f.group.visible = true;
    const joint = ramp(t, 7, 9.5) * (1 - ramp(t, 31, 33));
    const nearJ = (o: THREE.Object3D) => o.position.x < -2.0 && o.position.y > 2.6;
    f.joint.visible = joint > 0.01;
    fade(f.joint, joint);
    for (const n of f.nodes) fade(n, nearJ(n) ? 1 - joint : 1);
    f.rods.forEach((r) => fade(r, 1 - 0.0 * joint));
    // 境界に渡す変位の矢印
    const bArrow = ramp(t, 13, 14.5) * (1 - ramp(t, 20, 21));
    const pts: [number, number, number][] = [
      [-3, 2.75, 0],
      [-3 + YM + 1.35, 4, 1],
    ];
    f.arrowsB.forEach((a, i) => {
      const q = pts[i >> 1];
      const sg = i & 1 ? -1 : 1;
      if (!q) return;
      a.visible = bArrow > 0.01;
      fade(a, bArrow);
      const [x, y, dx] = q;
      if (dx === 0) placeArrow(a, x + sg * 0.22, y - 0.45, 0.25, 0, 0.42 * bArrow);
      else placeArrow(a, x + 0.45, y + sg * 0.22, 0.25, -0.42 * bArrow, 0);
    });
    this.notes.a.visible = bArrow > 0.6;
    retag(this.notes.a, '全体の変位を、切り口に渡す', C.mark, 0.3);
    this.notes.a.position.set(-1.75, 4.62, 0.3);
    const pin = ramp(t, 22, 24);
    this.notes.b.visible = pin > 0.6 && t < 31;
    retag(this.notes.b, 'ピンと孔はソリッドで', C.mark, 0.17);
    this.notes.b.position.set(2.62, 0.46, 0.2);
    this.info.phase = t < 7 ? 0 : t < 13 ? 1 : t < 21 ? 2 : t < 28 ? 3 : 4;
    this.caption =
      t < 7
        ? '骨組み全体は、ビームで解く'
        : t < 13
          ? '気になる接合部だけ、シェルで細かく'
          : t < 21
            ? '全体の答え(変位)を、切り口の境界に渡す'
            : t < 28
              ? 'ピンと孔は、さらにソリッドで'
              : '切り口は、応力が集まる所から離す';
    // カメラ: 全体 → 接合部 → 全体 → 柱脚 → 全体
    const zJ = ramp(t, 8, 10.5) * (1 - ramp(t, 19.5, 21.5));
    const zP = ramp(t, 22, 24.5) * (1 - ramp(t, 29.5, 31.5));
    const whole = narrow ? { cx: 0, cy: 2.0, hw: 3.8, hh: 2.7 } : { cx: -0.6, cy: 2.0, hw: 4.6, hh: 2.6 };
    let v = { ...whole, az: 18, el: 10 };
    if (zJ > 0.01) {
      const k = smooth(zJ);
      const tg = narrow ? { cx: -2.45, cy: 3.6, hw: 1.2, hh: 1.0 } : { cx: -2.7, cy: 3.6, hw: 1.6, hh: 0.95 };
      v = { cx: v.cx + (tg.cx - v.cx) * k, cy: v.cy + (tg.cy - v.cy) * k, hw: v.hw + (tg.hw - v.hw) * k, hh: v.hh + (tg.hh - v.hh) * k, az: 18 + 22 * k, el: 10 + 12 * k };
    } else if (zP > 0.01) {
      const k = smooth(zP);
      const tg = narrow ? { cx: 2.95, cy: 0.25, hw: 0.75, hh: 0.6 } : { cx: 2.55, cy: 0.25, hw: 1.0, hh: 0.55 };
      v = { cx: v.cx + (tg.cx - v.cx) * k, cy: v.cy + (tg.cy - v.cy) * k, hw: v.hw + (tg.hw - v.hw) * k, hh: v.hh + (tg.hh - v.hh) * k, az: 18 + 12 * k, el: 10 + 8 * k };
    }
    this.look(v.cx, v.cy, v.hw, v.hh, v.az, v.el);
  }

  // 7 実験室
  private tickLab(narrow: boolean) {
    const lab = this.lab;
    const k = ['beam', 'fiber', 'shell', 'solid'].indexOf(lab.type);
    this.solo(k);
    this.pose(lab.p, lab.type !== 'beam');
    this.sup.group.visible = true;
    if (lab.type === 'beam') this.md.update(0.65 * Math.min(1.2, lab.p), -HH - 0.35);
    if (lab.type === 'fiber') this.fiberSec.update(curvatureAt(lab.p), 1);
    this.info.phase = -1;
    this.caption = '';
    if (lab.type === 'fiber') {
      if (narrow) this.look(-0.2, 0.75, 3.5, 2.0, 16, 14);
      else this.look(-0.1, 0.7, 3.7, 1.75, 16, 14);
    } else if (narrow) this.look(0, 0.2, 3.6, 1.7, 22, 20);
    else this.look(0, 0.1, 3.6, 1.45, 22, 20);
  }
}

/** 曲げモーメント p(My を 1)の真ん中の断面の曲率 */
function curvatureAt(p: number) {
  return Math.min(40, Math.abs(curvatureOf(p)));
}
