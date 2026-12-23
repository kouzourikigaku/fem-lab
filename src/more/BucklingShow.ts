import * as THREE from 'three';
import { writeStressColor } from '../three/common.ts';
import { arrow, line, placeArrow, setArrow, setLine, smooth } from '../three/kit.ts';
import { C } from '../three/parts.ts';
import { TopicShow } from './kit3d.ts';
import { ALPHA, E0_MAX, I_WEAK, AREA, LEN, PREF, SIDE, SY, curve, real, sideDefl, sideShape, strainAt } from './buckling-model.ts';

/**
 * くわしく「座屈」の 3D。1本の鋼の柱(H-300×300×10×15、7 m)を、試験機に立てて上から押す。1 単位 = 1 m。
 * 曲がりは図ごとの倍率(EXAG)で、柱の太さは FAT 倍に描く。札・つかむ点は HTML で重ねる(位置だけを出す)。
 */
const L = LEN / 1000;
const FAT = 1.5;
const W = 0.3 * FAT;
const TF = 0.04;
const TW = 0.035;
const FLOOR = -0.75;
const POST = 1.75;
const STEEL = new THREE.Color('#93a3ba');
/** 曲がりの誇張(図1〜3) */
export const EXAG = [20, 25, 55];
/** 図1 で描く横のずれの限り(mm) */
export const SIDE_CAP = 75;
const arrowLen = (P: number) => 0.35 + P * 0.68;
/** 折れ曲がる動きの長さ(秒) */
const FALL = 1.3;

export interface Values {
  /** かけている荷重(倍) */
  P: number;
  /** 図2: 頂上を越えて折れ曲がった */
  broken: boolean;
  /** 図3: はじめの曲がり(mm) */
  e0: number;
  /** グラフ用: 触ったことのある、いちばん大きい値(図1 は荷重、図3 は曲がり) */
  top: number;
}
export const VALUES0: Values = { P: 0, broken: false, e0: 0, top: 0 };

const mat = (color: string, metal = 0.25, rough = 0.6) => new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: rough });
const box = (w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  b.position.set(x, y, z);
  return b;
};

/** 曲がりと応力の色を付けられる、立てた H形の柱 */
class Column {
  group = new THREE.Group();
  private static NY = 64;
  private parts: { geo: THREE.BufferGeometry; base: Float32Array; web: boolean }[] = [];
  private edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#22304c', transparent: true, opacity: 0.45 }));
  private edgeBase: number[] = [];
  constructor() {
    const ny = Column.NY;
    // 弱い向きに曲がるので、2枚の板(フランジ)は曲がる面(x–y)に平行
    const defs: [THREE.BoxGeometry, number, boolean][] = [
      [new THREE.BoxGeometry(W, L, TF, 10, ny, 1), W / 2 - TF / 2, false],
      [new THREE.BoxGeometry(W, L, TF, 10, ny, 1), -W / 2 + TF / 2, false],
      [new THREE.BoxGeometry(TW, L, W - 2 * TF, 1, ny, 4), 0, true],
    ];
    for (const [geo, z, web] of defs) {
      geo.translate(0, L / 2, z);
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.5 }));
      mesh.frustumCulled = false;
      this.parts.push({ geo, base: new Float32Array(geo.attributes.position.array as Float32Array), web });
      this.group.add(mesh);
    }
    const e = 0.004;
    for (const [x, z] of [[-W / 2 - e, W / 2 + e], [W / 2 + e, W / 2 + e], [W / 2 + e, W / 2 - TF - e], [W / 2 + e, -W / 2 + TF + e], [W / 2 + e, -W / 2 - e], [-W / 2 - e, -W / 2 - e]])
      for (let i = 0; i < ny; i++) this.edgeBase.push(x, (L * i) / ny, z, x, (L * (i + 1)) / ny, z);
    this.edge.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.edgeBase.length), 3));
    this.edge.frustumCulled = false;
    this.group.add(this.edge);
  }
  /**
   * amp: 真ん中の曲がり(絵の長さ)、shape(x): 形、top: 柱の上の端の高さ。
   * color(x) → (lever mm。へこむ側が正) => 色の値(圧縮を正、±1 = 赤)。無ければ鋼の色
   */
  update(amp: number, shape: (x: number) => number, top: number, color?: (x: number) => (lever: number, web: boolean) => number) {
    const n = Column.NY;
    const cx = new Float32Array(n + 1);
    const ang = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) cx[i] = amp * shape(i / n);
    for (let i = 0; i <= n; i++) {
      const a = Math.max(0, i - 1);
      const b = Math.min(n, i + 1);
      ang[i] = Math.atan2(cx[b] - cx[a], ((b - a) / n) * top);
    }
    const col = color && Array.from({ length: n / 2 + 1 }, (_, i) => color(i / n));
    const pose = (base: ArrayLike<number>, p: Float32Array, i: number) => {
      const k = Math.round((base[i + 1] / L) * n);
      p[i] = cx[k] + base[i] * Math.cos(ang[k]);
      p[i + 1] = (top * k) / n - base[i] * Math.sin(ang[k]);
      p[i + 2] = base[i + 2];
      return k;
    };
    for (const { geo, base, web } of this.parts) {
      const p = geo.attributes.position.array as Float32Array;
      const c = geo.attributes.color.array as Float32Array;
      for (let i = 0; i < p.length; i += 3) {
        const k = pose(base, p, i);
        writeStressColor(c, i, col ? col[Math.min(k, n - k)]((-base[i] / FAT) * 1000, web) : 0, col ? 1 : 0, STEEL);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    }
    const p = this.edge.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < p.length; i += 3) pose(this.edgeBase, p, i);
    this.edge.geometry.attributes.position.needsUpdate = true;
    return { x: (y: number) => cx[Math.round(y * n)], angle: (y: number) => ang[Math.round(y * n)] };
  }
}

export class BucklingShow extends TopicShow<Values> {
  /** 図2: 折れ曲がりの進み(0〜1) */
  fall = 0;
  private fallAt = 0;
  private column = new Column();
  private head = new THREE.Group();
  private ends = [new THREE.Group(), new THREE.Group()];
  private load = arrow(C.load);
  private push = arrow(C.back);
  private axis = line('#6d28d9', true);

  constructor(c: HTMLCanvasElement) {
    super(c, VALUES0);
    this.addFloor(FLOOR);
    this.scene.fog = new THREE.Fog('#eef2f8', 34, 90);
    const frame = mat('#8b99af');
    const dark = mat('#5f6e87');
    const pin = mat('#1f2a44', 0.4, 0.5);
    const sc = this.scene;
    // 試験機: 台・2本の柱・上から押す頭
    sc.add(box(2 * POST + 0.7, 0.3, 1.1, dark, 0, FLOOR + 0.15, 0));
    for (const s of [-1, 1]) sc.add(box(0.16, 8.1 - FLOOR, 0.16, frame, s * POST, (8.1 + FLOOR) / 2, 0));
    this.head.add(box(2 * POST + 0.42, 0.32, 0.5, dark, 0, 0.42, 0));
    // 上下の支え: 軸のまわりに自由に回る(ピン)。横には動かない
    const lug = (y: number, s: number) => {
      const g = new THREE.Group();
      for (const z of [-0.33, 0.33]) g.add(box(0.26, 0.36, 0.06, frame, 0, y + s * 0.1, z));
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.82, 18), pin);
      p.rotation.x = Math.PI / 2;
      p.position.set(0, y, 0);
      g.add(p);
      return g;
    };
    sc.add(lug(-0.17, -1), box(0.7, 0.14, 0.9, frame, 0, -0.38, 0));
    this.head.add(lug(0.17, 1));
    // 柱の両端の板(柱と一緒に傾く)
    for (const [i, g] of this.ends.entries()) {
      g.add(box(W + 0.08, 0.06, W + 0.08, dark), box(0.14, 0.14, 0.4, dark, 0, i ? 0.09 : -0.09, 0));
      sc.add(g);
    }
    // 大きさの目安の人(身長 1.7 m)
    const pm = mat('#a9b5c7', 0, 0.9);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 1.0, 6, 16), pm);
    body.position.y = 0.67;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 14), pm);
    skull.position.y = 1.55;
    const man = new THREE.Group();
    man.add(body, skull);
    man.position.set(-1.05, FLOOR, 1.1);
    sc.add(this.column.group, this.head, this.load, this.push, this.axis, man);
  }

  protected onScene() {
    this.fall = this.live = 0;
  }

  protected draw() {}
  protected tick() {
    const s = this.sceneIndex;
    const v = this.v;
    this.clearMarks();

    // 図2: 頂上を越えたら、実時間で折れ曲がる
    if (s === 2 && v.broken) {
      if (this.fall === 0) this.fallAt = performance.now();
      this.fall = Math.max(1e-4, Math.min(1, (performance.now() - this.fallAt) / 1000 / FALL));
    } else this.fall = 0;
    this.live = this.fall;
    const f = smooth(this.fall);

    const sine = (x: number) => Math.sin(Math.PI * x);
    let P = v.P;
    let amp: number;
    let top = L;
    let pose: ReturnType<Column['update']>;
    if (s === 1) {
      const d = Math.min(SIDE_CAP, sideDefl(P));
      amp = (d * EXAG[0]) / 1000;
      const ax = (P * PREF * 1000) / AREA / SY;
      // 曲げ = 横の力の分 + 押す力 × ずれ。降伏しない柱なので、赤にはしない
      const color = (x: number) => {
        const m = SIDE * 500 * Math.min(x, 1 - x) * LEN + P * PREF * 1000 * d * sideShape(x, P);
        return (lever: number) => Math.max(-0.7, Math.min(0.7, 0.75 * (ax + (m * lever) / I_WEAK / SY)));
      };
      pose = this.column.update(amp, (x) => sideShape(x, P), top, color);
    } else if (s === 2) {
      const now = real(P, f);
      P = now.P;
      amp = (now.bend * EXAG[1]) / 1000;
      top = L * (1 - 0.07 * f);
      const strain = strainAt(now.P, now.bend);
      const color = (x: number) => {
        const g = strain(x);
        return (lever: number, web: boolean) => {
          const { s: e, yielded } = g(lever, web);
          return yielded ? Math.sign(e) : Math.max(-0.7, Math.min(0.7, 0.75 * e));
        };
      };
      pose = this.column.update(amp, sine, top, color);
    } else {
      amp = (v.e0 * EXAG[2]) / 1000;
      P = curve(v.e0).peak; // 図3 の矢印は、支えられるいちばん大きい荷重
      pose = this.column.update(amp, sine, top);
    }

    this.ends[0].rotation.z = -pose.angle(0);
    this.ends[1].rotation.z = -pose.angle(1);
    this.ends[1].position.y = top;
    this.ends[0].position.y = 0;
    this.head.position.y = top;
    setLine(this.axis as THREE.Line, 0, 0, 0, top, W / 2 + 0.03);

    // 上から押す荷重
    const y0 = top + 0.6;
    const len = arrowLen(P);
    setArrow(this.load, 0, y0 + len, -len);
    this.at('load', 0, y0 + len);
    const ym = top / 2;
    if (s === 1) {
      const tip = pose.x(0.5) - W / 2 - 0.04;
      placeArrow(this.push, tip - 0.75, ym, 0, 0.75, 0);
      this.at('push', tip - 0.4, ym);
    } else this.push.visible = false;

    if (s !== 3) {
      const tail = (p: number) => new THREE.Vector3(0, L + 0.6 + arrowLen(p), 0.1);
      this.handle = { a: tail(0), b: tail(ALPHA), t: P / ALPHA, p: new THREE.Vector3(0, y0 + len, 0.1) };
    } else {
      const z = W / 2 + 0.03;
      this.handle = { a: new THREE.Vector3(0, ym, z), b: new THREE.Vector3((E0_MAX * EXAG[2]) / 1000, ym, z), t: v.e0 / E0_MAX };
      this.at('bow', amp, ym, z);
    }

    // 柱は左に寄せ、右はグラフのために空ける。hh は、いつも足す引き(1.15 倍)の分を引いた値
    const narrow = this.aspect < 1.2;
    const h = 5.95;
    const az = narrow ? -20 : -24;
    const half = h * (narrow ? 1.09 : 1) * this.aspect;
    this.look(((0.5 - (narrow ? 0.215 : 0.23)) * 2 * half) / Math.cos((az * Math.PI) / 180), narrow ? 4.35 : 4.4, 0.5, h / 1.15, az, 3);
  }
}
