import * as THREE from 'three';
import { writeStressColor } from '../three/common.ts';
import { ShowBase, arrow, line, ramp, setArrow, setLine, smooth, tintArrow } from '../three/kit.ts';
import { C, fade } from '../three/parts.ts';
import { ALLOW, FY, LOAD, WEB_N, balance, deflAt, firstNode, maxStress, plasticShape, plateStep, pushBack, stressAt } from './model.ts';

/**
 * 「はじめて」の 3D。1本の桁(H-600×300×12×20、6 m)を、8つの場面とトップの絵で使い回す。
 * 1 単位 = 750 mm(桁の長さ 8)。たわみは場面ごとの倍率(EXAG)で誇張する。桁の形は実際の比(板の厚さだけ少し厚い)。
 * 画面の札・つかむ点は HTML で重ねるので、ここでは位置(anchors・handle)だけを出す。
 */
const MM = 1 / 750;
const L = 6000 * MM;
const HH = 600 * MM;
const B = 300 * MM;
const TF = 0.05;
const TW = 0.035;
const FLOOR = -3;
/** 場面6 の穴: 下の板の手前側(ウェブ〜縁)を1枚の板と見て、真ん中にあける。SC = 板の幅の半分(計算の長さ 1 の大きさ)、ZC = 板の幅の真ん中 */
const SC = (B / 2 - TW / 2) / 2;
const ZC = (B / 2 + TW / 2) / 2;
/** 色が赤になる、まわりとの比 */
const RED = 3.4;
const STEEL = new THREE.Color('#93a3ba');
const GAP = 0.24;

/** たわみの誇張(場面ごと。0 = トップ) */
export const EXAG = [60, 60, 60, 300, 120, 120, 120, 30, 60];
/** 場面3でつかんで動かせる範囲(mm) */
export const V_MAX = 4;
export const P_MIN = 200;
export const P_MAX = 1000;
const arrowLen = (P: number) => 0.35 + (P / 1000) * 1.75;

/** つかんで動かす値。画面(React)とこの舞台で共有する */
export interface Values {
  /** 場面1の予想(0 = 支えのそば、1 = 4分の1、2 = 真ん中) */
  pick: number | null;
  /** 場面2: 長さの向きの分割 */
  nx: number;
  /** 場面3: 真ん中を押し下げた量(mm) */
  v: number;
  /** 場面4: なぞっている場所 u と、なぞった範囲 */
  u: number;
  seen: [number, number] | null;
  /** 場面5: 端の回りやすさ(0 = 固定、1 = ピン) */
  r: number;
  /** 場面6: 細かさの段と、穴に近づいたか */
  m: number;
  zoom: boolean;
  /** 場面7: 荷重(kN) */
  P: number;
  /** 場面8: いま開いている問い(0〜3) */
  q: number | null;
}
export const VALUES0: Values = { pick: null, nx: 2, v: 0, u: 0.12, seen: null, r: 0, m: 0, zoom: false, P: LOAD, q: null };

export interface Handle {
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** a〜b のどこか(0〜1) */
  t: number;
  /** 点を描く所(a〜b の線から少し外れるとき) */
  p?: THREE.Vector3;
}

type Shape = { d: (u: number) => number; s: (u: number) => number; stress: (u: number) => number };

/** 色の濃さ。小さい応力も見分けられるように少し持ち上げる(0 と ±1 は変わらない) */
const tone = (x: number, k = 0.75) => Math.sign(x) * Math.abs(x) ** k;

/** 変形と応力の色を付けられる H形の桁 */
class Girder {
  group = new THREE.Group();
  private parts: { geo: THREE.BufferGeometry; base: Float32Array }[] = [];
  mats: THREE.MeshStandardMaterial[] = [];
  /** 1 にすると、下の板の穴のまわり(網目の板を入れる所)を描かない */
  hole = { value: 0 };
  private static NX = 128;
  constructor(tint?: string) {
    const nx = Girder.NX;
    const defs: [THREE.BoxGeometry, number][] = [
      [new THREE.BoxGeometry(L, TF, B, nx, 1, 4), HH / 2 - TF / 2],
      [new THREE.BoxGeometry(L, TF, B, nx, 1, 4), -HH / 2 + TF / 2],
      [new THREE.BoxGeometry(L, HH - 2 * TF, TW, nx, 20, 1), 0],
    ];
    for (const [geo, y] of defs) {
      geo.translate(0, y, 0);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      const mat = new THREE.MeshStandardMaterial({ vertexColors: !tint, color: tint ?? '#ffffff', metalness: 0.25, roughness: 0.5 });
      // 同じ所に重なる桁(降伏も入れた方)は、いつも手前に描いてちらつきを防ぐ
      if (tint) Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      if (y < 0)
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uHole = this.hole;
          sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRest = position;');
          sh.fragmentShader =
            'uniform float uHole;\nvarying vec3 vRest;\n' +
            sh.fragmentShader.replace('void main() {', `void main() {\n if (uHole > 0.5 && abs(vRest.x) < ${(2.5 * SC).toFixed(5)} && vRest.z > ${(TW / 2).toFixed(5)}) discard;`);
        };
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      this.parts.push({ geo, base: new Float32Array(geo.attributes.position.array as Float32Array) });
      this.mats.push(mat);
      this.group.add(mesh);
    }
  }
  /** mix(u): 応力の色の濃さ(0〜1)。scale: 赤になる応力 */
  update(sh: Shape, mix: (u: number) => number, scale: number, colored = true, gamma = 0.75) {
    const n = Girder.NX;
    const at = (f: (u: number) => number) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    const [d, sl, st, mx] = [at(sh.d), at(sh.s), at(sh.stress), at(mix)];
    for (const { geo, base } of this.parts) {
      const p = geo.attributes.position.array as Float32Array;
      const c = geo.attributes.color.array as Float32Array;
      for (let i = 0; i < p.length; i += 3) {
        const k = Math.round((base[i] / L + 0.5) * n);
        p[i] = base[i] + (base[i + 1] * sl[k]) / L;
        p[i + 1] = base[i + 1] - d[k];
        if (colored) writeStressColor(c, i, tone(((st[k] / scale) * base[i + 1]) / (HH / 2), gamma), mx[k], STEEL);
      }
      geo.attributes.position.needsUpdate = true;
      if (colored) geo.attributes.color.needsUpdate = true;
    }
  }
  opacity(a: number) {
    this.group.visible = a > 0.01;
    for (const m of this.mats) {
      m.transparent = a < 0.99;
      m.opacity = a;
      m.depthWrite = a > 0.5;
    }
  }
}

const box = (w: number, h: number, d: number, color: string, metal = 0.2) =>
  new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: 0.6 }));

export class StartShow extends ShowBase {
  v: Values = { ...VALUES0 };
  /** 札・印を置く所(画面の側が HTML を重ねる) */
  anchors: Record<string, THREE.Vector3> = {};
  handle: Handle | null = null;
  /** 場面3: 指を離すと、つり合う所へ戻る */
  released = false;
  private vel = 0;
  private opened = false;

  private girder = new Girder();
  private ghost = new Girder('#e11d48');
  private grid = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#22304c', transparent: true }));
  /** 桁の角の線。板の形が分かるように、いつも薄く描く */
  private edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#22304c', transparent: true, opacity: 0.4 }));
  private edgeBase: number[] = [];
  private gridBase: number[] = [];
  private nodeBase: number[] = [];
  private nodes: THREE.InstancedMesh;
  private gridNx = -1;
  private columns = new THREE.Group();
  private weld = new THREE.Group();
  private tab = new THREE.Group();
  private machine = new THREE.Group();
  private person = new THREE.Group();
  private load = arrow(C.load);
  private back = arrow(C.back);
  private plate = new THREE.Group();
  private plateGeo = new THREE.BufferGeometry();
  private plateLines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#22304c', transparent: true, opacity: 0.55 }));
  private pullL = arrow(C.tens);
  private pullR = arrow(C.tens);
  /** 場面5: 桁の端の面と、それをまっすぐ伸ばした線(左右)、傾いた角の扇、傾く前の縦の線 */
  private ends = [new THREE.Group(), new THREE.Group()];
  private fan = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  private plumb = line(C.mark, true);
  private plateM = -1;
  private k = { ex: 60, grid: 0, col: 0, machine: 1, fall: 0, person: 1 };

  constructor(c: HTMLCanvasElement) {
    super(c);
    this.addFloor(FLOOR);
    const sc = this.scene;
    sc.add(this.girder.group, this.ghost.group, this.grid, this.columns, this.weld, this.tab, this.machine, this.person, this.load, this.back, this.plate, ...this.ends, this.fan, this.plumb);
    this.ghost.opacity(0);
    const e = 0.003;
    for (const [y, z] of [[HH / 2 + e, B / 2 + e], [HH / 2 - TF - e, B / 2 + e], [HH / 2 - TF - e, TW / 2 + e], [-HH / 2 + TF + e, TW / 2 + e], [-HH / 2 + TF + e, B / 2 + e], [-HH / 2 - e, B / 2 + e], [HH / 2 + e, -B / 2 - e]])
      for (let i = 0; i < 64; i++) this.edgeBase.push(-L / 2 + (L * i) / 64, y, z, -L / 2 + (L * (i + 1)) / 64, y, z);
    this.edge.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.edgeBase.length), 3));
    this.edge.frustumCulled = false;
    sc.add(this.edge);

    for (const sgn of [-1, 1]) {
      // 柱(H形)。桁の端とのすき間は GAP
      const x = sgn * (L / 2 + GAP);
      const h = 1.25 - FLOOR;
      const cy = FLOOR + h / 2;
      const f1 = box(0.06, h, 0.52, '#7a8aa3', 0.3);
      f1.position.set(x + sgn * 0.03, cy, 0);
      const f2 = box(0.06, h, 0.52, '#7a8aa3', 0.3);
      f2.position.set(x + sgn * 0.5, cy, 0);
      const w = box(0.42, h, 0.05, '#8896ad', 0.3);
      w.position.set(x + sgn * 0.265, cy, 0);
      const base = box(0.9, 0.06, 0.8, '#5f6e87', 0.3);
      base.position.set(x + sgn * 0.265, FLOOR + 0.03, 0);
      this.columns.add(f1, f2, w, base);
      // 固定: 上下の板も柱につなぐ(大きさは毎コマ決める。weldAt)
      for (const y of [HH / 2 - TF / 2, -HH / 2 + TF / 2]) {
        const p = box(1, 1, B, '#1f2a44', 0.1);
        p.userData = { sgn, y };
        this.weld.add(p);
      }
      // どちらでも: ウェブ(縦の板)を、板とボルトでつなぐ
      const t = box(0.5, 0.36, 0.03, '#5f6e87', 0.3);
      t.position.set(sgn * (L / 2 + GAP - 0.25), 0, TW / 2 + 0.02);
      this.tab.add(t);
      for (const by of [-0.11, 0, 0.11]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 12), new THREE.MeshStandardMaterial({ color: '#1f2a44', metalness: 0.4, roughness: 0.5 }));
        b.rotation.x = Math.PI / 2;
        b.position.set(sgn * (L / 2 - 0.1), by, TW / 2 + 0.05);
        this.tab.add(b);
      }
    }

    // 機械(台・モーター・箱)
    const bed = box(1.3, 0.1, 0.62, '#475569');
    bed.position.y = 0.05;
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.66, 28), new THREE.MeshStandardMaterial({ color: '#3b82a0', metalness: 0.3, roughness: 0.45 }));
    drum.rotation.z = Math.PI / 2;
    drum.position.set(-0.24, 0.4, 0);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 14), new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.6, roughness: 0.3 }));
    shaft.rotation.z = Math.PI / 2;
    shaft.position.set(0.2, 0.4, 0);
    const gear = box(0.36, 0.56, 0.5, '#2f6f8a');
    gear.position.set(0.44, 0.38, 0);
    this.machine.add(bed, drum, shaft, gear);

    // 大きさの目安の人(身長 1.7 m)
    const pm = new THREE.MeshStandardMaterial({ color: '#a9b5c7', roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.35, 6, 16), pm);
    body.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), pm);
    head.position.y = 2.02;
    this.person.add(body, head);
    this.person.position.set(2.3, FLOOR, 0.35);

    this.nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 10, 8), new THREE.MeshBasicMaterial({ color: '#0b6fc2', toneMapped: false, transparent: true }), 400);
    this.nodes.frustumCulled = false;
    this.grid.frustumCulled = false;
    sc.add(this.nodes);

    for (const g of this.ends) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 10), new THREE.MeshBasicMaterial({ color: C.mark, toneMapped: false }));
      g.add(m);
    }
    this.fan.renderOrder = 2;

    const pmesh = new THREE.Mesh(this.plateGeo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, metalness: 0.25, roughness: 0.5 }));
    this.plate.add(pmesh, this.plateLines);
    sc.add(this.pullL, this.pullR);
  }

  protected onScene(i: number) {
    this.released = false;
    this.vel = 0;
    if (i !== 7) this.k.fall = 0;
  }

  /** 桁の表面の網目(断面の輪郭の切れ目と、長さの向きの線)と節点を作る。位置は変形の前 */
  private buildGrid(nx: number) {
    if (nx === this.gridNx) return;
    this.gridNx = nx;
    const seg: number[] = [];
    const node: number[] = [];
    const e = 0.006;
    const zf = TW / 2 + e;
    const yT = HH / 2 + e;
    const yB = -HH / 2 + TF + e;
    const webY = Array.from({ length: WEB_N + 1 }, (_, j) => -HH / 2 + TF + ((HH - 2 * TF) * j) / WEB_N);
    const xs = Array.from({ length: nx + 1 }, (_, i) => -L / 2 + (L * i) / nx);
    const push = (...p: number[]) => seg.push(...p);
    for (const x of xs) {
      push(x, yT, -B / 2, x, yT, B / 2);
      push(x, yB, TW / 2, x, yB, B / 2);
      push(x, HH / 2, B / 2 + e, x, HH / 2 - TF, B / 2 + e);
      push(x, -HH / 2, B / 2 + e, x, -HH / 2 + TF, B / 2 + e);
      push(x, webY[0], zf, x, webY[WEB_N], zf);
      for (const z of [-B / 2, 0, B / 2]) node.push(x, yT, z);
      for (const z of [-B / 2, B / 2]) node.push(x, yB, z);
      for (const y of webY.slice(0, WEB_N)) node.push(x, y, zf);
    }
    // 長さの向きの線は、変形に沿うように細かく刻む
    const n = 48;
    const rails: [number, number][] = [[yT, -B / 2], [yT, 0], [yT, B / 2], [yB, B / 2], ...webY.map((y) => [y, zf] as [number, number])];
    for (const [y, z] of rails) for (let i = 0; i < n; i++) push(-L / 2 + (L * i) / n, y, z, -L / 2 + (L * (i + 1)) / n, y, z);
    this.gridBase = seg;
    this.nodeBase = node;
    this.grid.geometry.dispose();
    this.grid.geometry = new THREE.BufferGeometry();
    this.grid.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg.length), 3));
  }

  /** 線を桁の変形に沿わせる */
  private bend(l: THREE.LineSegments, b: number[], sh: Shape) {
    const p = l.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < b.length; i += 3) {
      const u = b[i] / L + 0.5;
      p[i] = b[i] + (b[i + 1] * sh.s(u)) / L;
      p[i + 1] = b[i + 1] - sh.d(u);
      p[i + 2] = b[i + 2];
    }
    l.geometry.attributes.position.needsUpdate = true;
  }

  private static M4 = new THREE.Matrix4();
  private poseGrid(sh: Shape, a: number, nodes: number) {
    this.grid.visible = a > 0.02;
    this.nodes.visible = nodes > 0.02;
    (this.grid.material as THREE.LineBasicMaterial).opacity = a;
    (this.nodes.material as THREE.MeshBasicMaterial).opacity = nodes;
    if (this.grid.visible) {
      this.bend(this.grid, this.gridBase, sh);
    }
    this.bend(this.edge, this.edgeBase, sh);
    if (this.nodes.visible) {
      const b = this.nodeBase;
      this.nodes.count = b.length / 3;
      for (let i = 0; i < b.length; i += 3) {
        const u = b[i] / L + 0.5;
        this.nodes.setMatrixAt(i / 3, StartShow.M4.makeTranslation(b[i] + (b[i + 1] * sh.s(u)) / L, b[i + 1] - sh.d(u), b[i + 2]));
      }
      this.nodes.instanceMatrix.needsUpdate = true;
    }
  }

  /** 穴のまわりの板(4分の1 の答えを4枚に広げる)。桁の下の板の、描かなかった所にぴったり入れる。色は応力(まわりとの比) */
  private buildPlate(step: number) {
    if (step === this.plateM) return;
    this.plateM = step;
    const { mesh, res } = plateStep(step);
    const pos: number[] = [];
    const col: number[] = [];
    const lines: number[] = [];
    const c = new Float32Array(3);
    // 板は桁のたわみに沿わせる(この場面の誇張)
    const y0 = -HH / 2 - deflAt(0.5, 1).v * EXAG[6] * MM;
    const lift = (x: number) => (deflAt(0.5, 1).v - deflAt(0.5 + x / L, 1).v) * EXAG[6] * MM;
    for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const P = (n: number, top: boolean, e = 0) => {
        const x = mesh.x[n] * sx * SC;
        return [x, y0 + lift(x) + (top ? TF : 0) + e, ZC - mesh.y[n] * sy * SC];
      };
      const vert = (n: number, top: boolean) => {
        pos.push(...P(n, top));
        writeStressColor(c, 0, -res.sx[n] / RED, 1, STEEL);
        col.push(c[0], c[1], c[2]);
      };
      const inHole = (n: number) => Math.hypot(mesh.x[n], mesh.y[n]) < mesh.a * 1.001;
      for (let e = 0; e < mesh.quads.length; e += 4) {
        const q = [0, 1, 2, 3].map((j) => mesh.quads[e + j]);
        for (const top of [true, false]) for (const j of [0, 1, 2, 0, 2, 3]) vert(q[j], top);
        for (let j = 0; j < 4; j++) {
          const a = q[j];
          const b = q[(j + 1) % 4];
          lines.push(...P(a, true, 0.0006), ...P(b, true, 0.0006));
          // 厚さの面: 穴の内側と、手前の縁
          if ((inHole(a) && inHole(b)) || (sy < 0 && mesh.y[a] > 0.999 && mesh.y[b] > 0.999)) {
            for (const [n, t] of [[a, true], [b, true], [b, false], [a, true], [b, false], [a, false]] as const) vert(n, t);
            if (inHole(a)) lines.push(...P(a, true), ...P(a, false), ...P(a, false), ...P(b, false));
          }
        }
      }
    }
    this.plateGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.plateGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.plateGeo.computeVertexNormals();
    this.plateGeo.computeBoundingSphere();
    this.plateLines.geometry.dispose();
    this.plateLines.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  }

  /** 端の上下のつなぎの板。桁の角まで届き、回りやすくするほど細くなって、ピンではなくなる */
  private poseWeld(hold: number, slope: number) {
    this.weld.visible = hold > 0.01;
    for (const m of this.weld.children) {
      const { sgn, y } = m.userData as { sgn: number; y: number };
      const x0 = sgn * (L / 2 + GAP);
      const x1 = sgn * (L / 2) - sgn * y * slope;
      m.scale.set(Math.abs(x1 - x0) + 0.02, Math.max(0.004, TF * 1.7 * hold), 1);
      m.position.set((x0 + x1) / 2, y, 0);
    }
  }

  private static P3 = new THREE.Vector3();
  /** 3D の点が画面のどこに映るか(キャンバスの左上から px)。カメラの後ろなら null */
  toScreen(p: THREE.Vector3): { x: number; y: number } | null {
    const q = StartShow.P3.copy(p).project(this.camera);
    if (q.z > 1) return null;
    return { x: ((q.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - q.y) / 2) * this.canvas.clientHeight };
  }

  private at(id: string, x: number, y: number, z = 0) {
    (this.anchors[id] ??= new THREE.Vector3()).set(x, y, z);
  }

  protected tick(dt: number) {
    const s = this.sceneIndex;
    const v = this.v;
    const narrow = this.aspect < 1.1;
    this.anchors = {};
    this.handle = null;

    // 場面ごとの目標へ、なめらかに寄せる
    const to = (key: keyof StartShow['k'], goal: number, rate = 5) => {
      this.k[key] += (goal - this.k[key]) * (this.opened ? 1 - Math.exp(-dt * rate) : 1); // 開いた直後は、その場面の姿から
    };
    to('ex', EXAG[s]);
    to('grid', s === 2 ? 1 : s === 3 ? 0.55 : s === 8 ? 0.35 : 0);
    to('col', s === 0 || s >= 4 ? 1 : 0, 3);
    to('machine', s === 0 || s === 1 || s === 8 ? 1 : 0, 7);
    to('person', s === 0 || s === 1 ? 1 : 0, 7);
    this.opened = true;
    const ex = this.k.ex * MM;

    // 場面3: 指を離すと、押し返す力と荷重の差で動いて、つり合う所に止まる
    if (s === 3 && this.released) {
      const h = Math.min(dt, 0.1) / 5;
      for (let i = 0; i < 5; i++) {
        this.vel += ((LOAD - pushBack(v.v)) / LOAD) * 90 * h - this.vel * 7 * h;
        v.v = Math.max(0, Math.min(V_MAX, v.v + this.vel * h));
      }
      if (Math.abs(this.vel) < 0.05 && Math.abs(v.v - balance(0)) < 0.015) {
        v.v = balance(0);
        this.released = false;
      }
    }

    const r = s <= 4 ? 0 : s === 5 ? v.r : 1;
    const hero = s === 0;
    const beat = hero ? 0.5 + 0.5 * Math.sin(this.time * 0.9) : 1;
    const P = s === 7 ? v.P : LOAD * (hero ? 0.35 + 0.65 * beat : 1);
    const f3 = s === 3 ? v.v / balance(0) : s === 4 ? 1 : s === 1 || s === 2 ? 0 : 1;
    const shape: Shape = {
      d: (u) => deflAt(u, hero ? 1 : r, P).v * ex * f3,
      s: (u) => deflAt(u, hero ? 1 : r, P).dv * ex * f3,
      stress: (u) => stressAt(u, hero ? 1 : r, P),
    };
    const seen = v.seen;
    const mixAt = (u: number) => {
      if (s !== 4) return this.k.col;
      if (!seen) return 0;
      const a = Math.min(1, Math.max(0, (u - seen[0]) / 0.02 + 1));
      const b = Math.min(1, Math.max(0, (seen[1] - u) / 0.02 + 1));
      return Math.min(a, b);
    };
    this.girder.update(shape, mixAt, s === 6 ? maxStress(1) * RED : s === 7 || hero ? FY : ALLOW * 1.02, true, s === 6 ? 1 : 0.75);
    this.girder.hole.value = s === 6 ? 1 : 0;
    this.buildGrid(s === 2 ? v.nx : 24);
    this.poseGrid(shape, this.k.grid, s === 2 ? 1 : s === 3 ? 0.9 : 0);

    // 支えのつなぎ: 固定は上下の板まで、ピンはウェブだけ。slope = 誇張した端の傾き
    const slope = shape.s(0) / L;
    this.poseWeld(1 - (hero ? 1 : r), slope);

    const dMid = shape.d(0.5);
    const top = HH / 2 - dMid;
    fade(this.machine, this.k.machine);
    this.machine.position.set(0, top, 0);
    fade(this.person, this.k.person);

    // 荷重の矢印(先が桁の上に着く)
    const showLoad = s === 3 || s === 4 || s === 5 || s === 7;
    const la = arrowLen(P);
    if (showLoad) setArrow(this.load, 0, top + la + 0.02, -la);
    else this.load.visible = false;
    const F = s === 3 ? pushBack(v.v) : 0;
    if (s === 3 && F > 4) setArrow(this.back, 0, -HH / 2 - dMid - 0.06 - arrowLen(F), arrowLen(F));
    else this.back.visible = false;
    if (showLoad) this.at('load', 0, top + la + 0.02);

    const bot = (u: number) => -HH / 2 - shape.d(u);
    const xu = (u: number) => (u - 0.5) * L;

    // 降伏も入れた桁(場面7。赤く透ける)
    if (s === 7) {
      const { v: pv, failed } = plasticShape(v.P);
      this.k.fall = failed ? Math.min(1, this.k.fall + dt * 1.1) : Math.max(0, this.k.fall - dt * 3);
      const drop = smooth(this.k.fall) * 1.5;
      const n = pv.length - 1;
      const g: Shape = {
        d: (u) => {
          const x = Math.max(0, Math.min(n - 1e-6, u * n));
          const i = Math.floor(x);
          return (pv[i] + (pv[i + 1] - pv[i]) * (x - i)) * ex + drop * 2 * Math.min(u, 1 - u);
        },
        s: () => 0,
        stress: () => 0,
      };
      const a = ramp(v.P, 600, 660) * 0.42;
      this.ghost.opacity(a);
      if (a > 0.01) this.ghost.update(g, () => 0, FY, false);
      this.at('real', 0, -HH / 2 - g.d(0.5) - 0.12);
      this.at('linear', xu(0.24), HH / 2 - shape.d(0.24));
    } else this.ghost.opacity(0);

    // 穴のまわり(場面6): 桁の下の板に、網目の板を入れる
    const on6 = s === 6;
    this.plate.visible = on6;
    this.pullL.visible = this.pullR.visible = false;
    this.edge.visible = true;
    if (on6) {
      this.buildPlate(v.m);
      const yF = -HH / 2 - dMid + TF;
      const near = this.camera.position.distanceTo(StartShow.P3.set(0, yF, ZC));
      (this.plateLines.material as THREE.LineBasicMaterial).opacity = ramp(2.2 - near, 0, 1.2) * (v.m >= 4 ? 0.3 : 0.7);
      this.edge.visible = near > 1.4;
      if (!v.zoom) {
        // 下の板が、曲げで両側へ引っ張られる向き
        for (const [g, sgn] of [[this.pullR, 1], [this.pullL, -1]] as const) {
          setArrow(g, 0, 0, 0.8);
          g.position.set(sgn * 0.55, yF - TF / 2, B / 2 + 0.12);
          g.rotation.z = (-sgn * Math.PI) / 2;
        }
        this.at('hole', 0, yF, ZC);
        this.at('pull', 0.95, yF - TF / 2, B / 2 + 0.12);
      } else if (near < 0.7) {
        const a = plateStep(v.m).mesh.a;
        this.at('peak', 0, yF, ZC - a * SC);
        this.at('mean', (narrow ? 0.75 : -0.9) * SC, yF, ZC + (narrow ? 0.72 : 0.42) * SC);
        // つかむのは、穴のすぐ外の要素の角
        const x1 = firstNode(v.m);
        this.handle = { a: new THREE.Vector3(SC, yF, ZC), b: new THREE.Vector3(a * SC, yF, ZC), t: (1 - x1) / (1 - a) };
      }
    }

    const front = B / 2 + 0.02;
    if (s === 1) {
      this.at('p0', xu(0.03), bot(0.03) + 0.02, front);
      this.at('p1', xu(0.25), bot(0.25) + 0.02, front);
      this.at('p2', 0, bot(0.5) + 0.02, front);
      this.at('machine', 0, top + 0.95);
      this.at('span', xu(0.78), HH / 2 + 0.06, front);
    }
    if (s === 2) {
      this.handle = { a: new THREE.Vector3(-L / 2, HH / 2, front), b: new THREE.Vector3(L / 2, HH / 2, front), t: 1 / v.nx };
      this.at('node', -L / 2 + (L * Math.ceil(v.nx / 2)) / v.nx, -HH / 2 + 0.05, front);
      this.at('elem', -L / 2 + (L * (Math.ceil(v.nx / 2) + 0.5)) / v.nx, 0, 0.05);
    }
    if (s === 3) {
      const y0 = HH / 2 - 0.3;
      this.handle = { a: new THREE.Vector3(0, y0, front), b: new THREE.Vector3(0, y0 - V_MAX * ex, front), t: v.v / V_MAX };
      this.at('back', 0, -HH / 2 - dMid - 0.06 - arrowLen(F));
      this.at('v', 0.4, y0 - dMid, front);
    }
    if (s === 4) {
      this.handle = { a: new THREE.Vector3(-L / 2, -HH / 2 - 0.02, front), b: new THREE.Vector3(L / 2, -HH / 2 - 0.02, front), t: v.u };
      this.at('probe', xu(v.u), bot(v.u), front);
      this.at('pick', xu([0.03, 0.25, 0.5][v.pick ?? 2]), HH / 2 - shape.d([0.03, 0.25, 0.5][v.pick ?? 2]), 0);
    }
    // 場面5: 桁の端の面を伸ばした線。先をつかんで、端を傾ける
    this.fan.visible = this.plumb.visible = s === 5;
    for (const [i, g] of this.ends.entries()) {
      g.visible = s === 5;
      if (s !== 5) continue;
      const sgn = i ? 1 : -1;
      const R = i ? HH / 2 : narrow ? 1.9 : 1.55;
      const ph = Math.atan(slope) * -sgn;
      const mid = (R - HH / 2) / 2;
      g.position.set((sgn * L) / 2 + mid * Math.sin(ph), mid * Math.cos(ph), front);
      g.rotation.z = -ph;
      g.children[0].scale.set(0.022, R + HH / 2, 0.022);
      if (i) continue;
      const tip = (a: number) => new THREE.Vector3(-L / 2 + R * Math.sin(a), R * Math.cos(a), front);
      const phMax = Math.atan((deflAt(0, 1).dv * ex) / L);
      this.handle = { a: tip(0), b: tip(phMax), t: v.r, p: tip(ph) };
      this.at('fix', tip(0).x, tip(0).y, front);
      this.at('pin', tip(phMax).x, tip(phMax).y, front);
      setLine(this.plumb as THREE.Line, -L / 2, 0, -L / 2, R, front);
      const f: number[] = [];
      for (let q = 0; q < 12; q++) f.push(-L / 2, 0, front, ...tip((ph * q) / 12).toArray(), ...tip((ph * (q + 1)) / 12).toArray());
      this.fan.geometry.setAttribute('position', new THREE.Float32BufferAttribute(f, 3));
      this.fan.geometry.computeBoundingSphere();
    }
    if (s === 5) {
      this.at('mid', 0, bot(0.5), front);
      this.at('joint', -L / 2 + 0.2, -HH / 2 - 0.3, front);
    }
    if (s === 7) {
      const y1 = (p: number) => HH / 2 - deflAt(0.5, 1, p).v * ex + arrowLen(p) + 0.02;
      this.handle = { a: new THREE.Vector3(0, y1(P_MIN), 0.05), b: new THREE.Vector3(0, y1(P_MAX), 0.05), t: (v.P - P_MIN) / (P_MAX - P_MIN) };
      tintArrow(this.load, C.load);
    }
    if (s === 8) {
      this.at('q0', 0, top + 1.05);
      this.at('q1', -L / 2 - 0.1, HH / 2 + 0.25);
      this.at('q2', xu(0.77), HH / 2 - shape.d(0.77) + 0.1);
      this.at('q3', 0, bot(0.5) - 0.12, front);
    }

    // 画面に入れる範囲と向き。縦長の画面では、斜めから見て桁を大きく映す
    const [cy, hw, hh, az, el, nAz, nHw, nCy, nEl] = VIEWS[s];
    if (s === 6) {
      const yF = -HH / 2 - dMid + TF;
      if (v.zoom) this.look(narrow ? 0.36 * SC : 0, yF, (narrow ? 0.9 : 1.2) * SC, 0.6 * SC, -8, 52, ZC);
      else this.look(0, narrow ? -0.4 : -0.35, narrow ? 3.6 : 4.5, 2.1, narrow ? -40 : -26, 14);
    } else if (narrow) this.look(s === 5 ? -1.1 : 0, nCy, nHw, hh, nAz, nEl);
    else this.look(0, cy, hw, hh, az, el);
  }
}

/** 場面ごとの見る範囲: 横長の [中心の高さ, 半分の幅, 半分の高さ, 向き, 見下ろす角]、縦長の [向き, 半分の幅, 中心の高さ, 見下ろす角] */
const VIEWS: [number, number, number, number, number, number, number, number, number][] = [
  [-0.75, 5.3, 2.3, -20, 8, -20, 5.3, -0.75, 8],
  [-0.95, 4.9, 2.55, -18, 8, -42, 3.7, -0.9, 10],
  [-0.1, 4.6, 1.6, -12, 14, -42, 3.6, -0.3, 16],
  [-0.25, 4.5, 2.35, -8, 5, -32, 4.0, -0.4, 7],
  [0.1, 4.7, 1.9, -8, -4, -34, 3.9, -0.3, 5],
  [0.05, 4.5, 2.25, -30, 6, -46, 3.0, 0.1, 8],
  [0, 1, 1, 0, 0, 0, 1, 0, 0], // 場面6 は、穴に近づくので tick の中で決める
  [0.1, 4.6, 2.6, -8, 4, -32, 4.0, -0.2, 6],
  [0.1, 4.8, 2.0, -18, 9, -40, 3.8, -0.2, 12],
];
