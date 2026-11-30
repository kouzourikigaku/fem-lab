import * as THREE from 'three';
import { shareParallel } from '../physics/plastic.ts';
import { ShowBase, arrow, ramp, setArrow, placeArrow } from './kit.ts';
import { C, retag, tag } from './parts.ts';
import { Graph, path } from './ch07.ts';

/**
 * 01章の新しい場面。
 * 0: 力の流れ — 門形の骨組み。床の荷重 → 梁 → 柱 → 基礎(模式図)
 * 1: 部材の中の4つの力 — 軸力・曲げ・せん断・ねじり(模式図)。荷重の矢印は変形した部材の面に付いていく。
 *    せん断は、部材を薄い切片に分けて、隣どうしが上下にずれる様子で見せる(切片は傾かない)
 * 2: 剛性と耐力は別 — 3本の荷重と変位の線(模式図)。点は、それぞれの線のいまの状態(線と同じ色)
 * 3: 不静定と力の再配分 — 並んだ2本の完全弾塑性のばね(硬さ 2 : 1、降伏の力は同じ)。計算値
 * 4: 剛性の種類 — 1本の荷重-変位曲線に、初期・接線・割線の傾き(模式図)
 */

const STEEL = '#b4bfd0';

/** 折れ線を、横(x = 0〜1)に等間隔の 201 点で作り直す(描く割合と変位をそろえる) */
function byX(...seg: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= 200; i++) {
    const x = i / 200;
    let k = 0;
    while (k + 2 < seg.length && x > seg[k + 1][0]) k++;
    const [x0, y0] = seg[k];
    const [x1, y1] = seg[k + 1];
    out.push([x, y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)]);
  }
  return out;
}
export const SHARE_K = [2, 1];
export const SHARE_FY = [1, 1];

export class Ch01Show extends ShowBase {
  info = { phase: -1, P: 0, f0: 0, f1: 0 };
  // 0: 骨組み
  private portal = new THREE.Group();
  private flow: THREE.Mesh[] = [];
  private flowPts: THREE.Vector3[][] = [];
  // 1: 部材
  private member: THREE.Mesh;
  private memberBase: Float32Array;
  private fArrows = [arrow(C.load), arrow(C.load), arrow(C.load), arrow(C.load)];
  /** せん断を見せる切片(薄い板を並べたもの)と、曲げの支点 */
  private slices = new THREE.Group();
  private sliceN = 10;
  private shearMarks = [arrow(C.mark), arrow(C.mark)];
  private supports = new THREE.Group();
  // 2・4: グラフ
  private g = new Graph(2.4, 1.6);
  /** 2本目・3本目の線の点(1本目は Graph の点) */
  private dots = ['#0284c7', C.red].map((c) => new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5 })));
  // 3: 並んだばね
  private springs: THREE.Mesh[] = [];
  private plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 0.5), new THREE.MeshStandardMaterial({ color: '#94a3b8' }));
  private ceiling = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.6), new THREE.MeshStandardMaterial({ color: '#6f7d94' }));
  private pull = arrow(C.load);
  private bars: THREE.Mesh[] = [];
  private tags = [0, 1, 2, 3].map(() => tag('', C.mark, 0.4));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.05);
    const m = new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.3, roughness: 0.55 });
    // 門形: 柱 2・梁・床・基礎 2
    const parts: [number, number, number, number, number][] = [
      [-1.3, 1.1, 0.16, 2.2, 0.16],
      [1.3, 1.1, 0.16, 2.2, 0.16],
      [0, 2.25, 2.8, 0.2, 0.2],
    ];
    for (const [x, y, w, h, d] of parts) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(x, y, 0);
      this.portal.add(b);
    }
    for (const x of [-1.3, 1.3]) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.6), new THREE.MeshStandardMaterial({ color: '#c9c2b4' }));
      f.position.set(x, 0.05, 0);
      this.portal.add(f);
    }
    // 力の流れの道(床の真ん中 → 梁の両端 → 柱 → 基礎)
    const paths = [
      [new THREE.Vector3(0, 2.45, 0.2), new THREE.Vector3(-0.6, 2.3, 0.2), new THREE.Vector3(-1.3, 2.2, 0.2), new THREE.Vector3(-1.3, 1.1, 0.2), new THREE.Vector3(-1.3, 0.1, 0.2)],
      [new THREE.Vector3(0, 2.45, 0.2), new THREE.Vector3(0.6, 2.3, 0.2), new THREE.Vector3(1.3, 2.2, 0.2), new THREE.Vector3(1.3, 1.1, 0.2), new THREE.Vector3(1.3, 0.1, 0.2)],
    ];
    for (const p of paths) {
      const curve = new THREE.CatmullRomCurve3(p);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 80, 0.035, 10), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, toneMapped: false }));
      this.flow.push(tube);
      this.flowPts.push(p);
      this.portal.add(tube);
    }
    // 部材(ねじりと曲げを見せるため、細かく分けた角材)
    const mg = new THREE.BoxGeometry(2.6, 0.3, 0.3, 60, 4, 4);
    this.memberBase = Float32Array.from(mg.attributes.position.array as Float32Array);
    this.member = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.3, roughness: 0.55 }));
    this.member.position.set(0, 1.2, 0);
    this.member.frustumCulled = false;
    // せん断の切片: 長さ 2.6 を 10 枚に。さかい目は細い線で見せる
    const sw = 2.6 / this.sliceN;
    const sm = new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.3, roughness: 0.55 });
    const em = new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.7 });
    for (let i = 0; i < this.sliceN; i++) {
      const bg = new THREE.BoxGeometry(sw - 0.02, 0.3, 0.3);
      const b = new THREE.Mesh(bg, sm);
      b.add(new THREE.LineSegments(new THREE.EdgesGeometry(bg), em));
      b.position.set(-1.3 + sw * (i + 0.5), 1.2, 0);
      this.slices.add(b);
    }
    // 曲げの支点(両端の下の三角)
    for (const x of [-1.2, 1.2]) {
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.2, 3), new THREE.MeshStandardMaterial({ color: '#6f7d94' }));
      c.position.set(x, 1.05 - 0.1, 0);
      this.supports.add(c);
    }
    // せん断の左端を押さえる壁
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.6), new THREE.MeshStandardMaterial({ color: '#6f7d94' }));
    wall.position.set(-1.3 - 0.06, 1.2, 0);
    wall.name = 'shearWall';
    this.slices.add(wall);
    // ばね(柱で表す)と、力の棒
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(i === 0 ? 0.12 : 0.085, i === 0 ? 0.12 : 0.085, 1.4, 20), new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.4, roughness: 0.5 }));
      this.springs.push(s);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1, 0.22), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, toneMapped: false }));
      this.bars.push(bar);
    }
    for (const d of this.dots) this.g.group.add(d);
    this.scene.add(this.slices, this.supports, ...this.shearMarks);
    this.scene.add(this.portal, this.member, ...this.fArrows, this.g.group, ...this.springs, ...this.bars, this.plate, this.ceiling, this.pull, ...this.tags);
    this.g.group.position.set(-0.6, 0.15, 0);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.slices, this.supports, ...this.shearMarks, ...this.dots]) o.visible = false;
    for (const o of [this.portal, this.member, ...this.fArrows, this.g.group, ...this.springs, ...this.bars, this.plate, this.ceiling, this.pull, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickFlow(this.cyc(16), narrow);
    else if (s === 1) this.tickForces(this.cyc(24));
    else if (s === 2) this.tickStiff(this.cyc(18), narrow);
    else if (s === 3) this.tickShare(this.cyc(22), narrow);
    else this.tickKinds(this.cyc(22), narrow);
  }

  private tickFlow(t: number, narrow: boolean) {
    this.portal.visible = true;
    const f = ramp(t, 2, 9);
    for (const tube of this.flow) {
      const g = tube.geometry as THREE.TubeGeometry;
      g.setDrawRange(0, Math.floor(g.index!.count * f));
    }
    this.pull.visible = true;
    setArrow(this.pull, 0, 3.2, -0.6);
    const [a, b] = this.tags;
    a.visible = f > 0.3;
    retag(a, '床の荷重 → 梁 → 柱 → 基礎', C.red, 0.42);
    a.position.set(0, 3.45, 0);
    b.visible = t > 10;
    retag(b, 'どの部材が、どの力で、どこから壊れそうか', C.mark, 0.4);
    b.position.set(0, -0.35, 0.4);
    this.info.phase = t < 10 ? 0 : 1;
    this.caption = t < 10 ? '解析の前に、荷重がどの部材を通って地面まで流れるかを描く' : 'その道で、どこに大きな力が集まり、どこから壊れそうかを予想しておく。答えと比べる物差しになる';
    if (narrow) this.look(0, 1.6, 2.2, 2.1, 12, 10);
    else this.look(0, 1.6, 2.6, 1.85, 12, 10);
  }

  /** 部材の変形(模式図): kind 0 軸力 1 曲げ 2 せん断 3 ねじり */
  private bend(kind: number, a: number) {
    const p = this.member.geometry.attributes.position as THREE.BufferAttribute;
    const B = this.memberBase;
    for (let i = 0; i < p.count; i++) {
      let x = B[i * 3];
      let y = B[i * 3 + 1];
      let z = B[i * 3 + 2];
      const u = (x + 1.3) / 2.6; // 0〜1
      if (kind === 0) x *= 1 + 0.12 * a;
      else if (kind === 1) {
        y -= a * 0.45 * Math.sin(Math.PI * u);
        x += -a * 0.45 * Math.PI * Math.cos(Math.PI * u) * (y / 2.6) * 0.5;
      } else if (kind === 2) y -= a * 0.35 * u;
      else {
        const th = a * 1.2 * u;
        const c = Math.cos(th);
        const s = Math.sin(th);
        [y, z] = [y * c - z * s, y * s + z * c];
      }
      p.setXYZ(i, x, y, z);
    }
    p.needsUpdate = true;
    this.member.geometry.computeVertexNormals();
  }

  private tickForces(t: number) {
    const k = Math.min(3, Math.floor(t / 6));
    const a = ramp(t - 6 * k, 0.8, 2.8);
    const names = ['軸力: 引く・押す', '曲げ: 反る', 'せん断: ずれる', 'ねじり: ねじれる'];
    const [tg, tb] = this.tags;
    tg.visible = true;
    retag(tg, names[k], C.mark, 0.45);
    tg.position.set(0, 2.1, 0);
    // 力の矢印は、変形した部材の面に先が付くように置く
    this.fArrows.forEach((ar) => (ar.visible = false));
    const [l, r] = this.fArrows;
    l.visible = r.visible = true;
    if (k === 2) {
      // せん断: 左端を壁で押さえ、右端を下へ押す。切片は傾かずに上下へずれ、隣どうしに段差ができる
      this.slices.visible = true;
      const drop = 0.4 * a;
      this.slices.children.forEach((b, i) => {
        if (b.name === 'shearWall') return;
        b.position.y = 1.2 - drop * ((i + 1) / this.sliceN);
      });
      l.visible = false;
      placeArrow(r, 1.3 - 0.13, 1.35 - drop + 0.62, 0, 0, -0.55);
      // 切片のさかい目の1か所に、ずれの向きの小さな矢印(左の切片は上へ、右の切片は下へ)
      const sw = 2.6 / this.sliceN;
      const xi = -1.3 + sw * 5;
      const show = a > 0.3;
      this.shearMarks.forEach((m, i) => {
        m.visible = show;
        m.scale.setScalar(0.6);
        const yc = 1.2 - drop * ((i ? 6 : 5) / this.sliceN);
        placeArrow(m, xi + (i ? 0.1 : -0.1), yc + (i ? 0.2 : -0.2), 0.2, 0, i ? -0.4 : 0.4);
      });
      tb.visible = show;
      retag(tb, '隣どうしの断面が、上下にずれる', C.mark, 0.4);
      tb.position.set(0, 0.5, 0.3);
    } else {
      this.member.visible = true;
      this.bend(k, a);
      if (k === 0) {
        const e = 1.3 * (1 + 0.12 * a);
        placeArrow(l, -e - 0.05, 1.2, 0, -0.6, 0);
        placeArrow(r, e + 0.05, 1.2, 0, 0.6, 0);
      } else if (k === 1) {
        // 曲げ: 両端を支え、上から2か所を押す。押す所の上面の下がりに矢印の先を合わせる
        this.supports.visible = true;
        for (const [ar, x] of [
          [l, -0.4],
          [r, 0.4],
        ] as const) {
          const u = (x + 1.3) / 2.6;
          const top = 1.35 - a * 0.45 * Math.sin(Math.PI * u);
          placeArrow(ar, x, top + 0.62, 0, 0, -0.55);
        }
      } else {
        placeArrow(l, 1.3, 1.6, 0.35, 0, -0.5);
        placeArrow(r, 1.3, 0.8, -0.35, 0, 0.5);
      }
    }
    this.info.phase = k;
    this.caption = [
      '軸力: 部材の向きに引く・押す力',
      '曲げ: 部材を反らせる力(梁の主な仕事)。断面が傾き、上は縮み下は伸びる',
      'せん断: 隣どうしの断面を上下にずらす力。断面は傾かず、段差のようにずれる(支点の近くや短い部材で効きやすい)',
      'ねじり: 部材をねじる力(偏った荷重・曲がった梁)',
    ][k];
    this.look(0, 1.2, 2.0, 1.2, 25, 18);
  }

  private tickStiff(t: number, narrow: boolean) {
    this.g.group.visible = true;
    // 同じ耐力で硬さが違う2本と、硬さが同じで耐力が違う1本(模式図)。線はグラフの右端まで(破断は描いていない)
    // 横(変位)に等間隔の点で作る: 描く割合 = 変位。3本とも「同じ変位まで」押した所を描く
    const A = byX([0, 0], [0.25, 0.7], [1.0, 0.75]);
    const B = byX([0, 0], [0.6, 0.7], [1.0, 0.75]);
    const D = byX([0, 0], [0.25, 0.7], [0.4, 0.95], [1.0, 0.98]);
    this.g.setCurves('stiff', [
      { pts: A, color: '#1f2a44' },
      { pts: B, color: '#0284c7' },
      { pts: D, color: '#e11d48' },
    ]);
    const fa = ramp(t, 1, 5);
    const fd = ramp(t, 9, 13);
    this.g.draw(0, fa);
    this.g.draw(1, fa);
    this.g.draw(2, fd);
    // 点 = それぞれの線の、いまの変位での荷重(線と同じ色)。黒と青が横ばいで重なっても両方見えるよう、黒を大きく、青を手前に
    this.dotColor('#1f2a44');
    this.g.at(A, fa);
    this.g.dot.scale.setScalar(1.45);
    this.g.dot.visible = fa < 1;
    const [dB, dD] = this.dots;
    dB.visible = fa < 1;
    dB.position.copy(this.ptAt(B, fa));
    dB.position.z = 0.08;
    dD.visible = fd > 0 && fd < 1;
    dD.position.copy(this.ptAt(D, fd));
    retag(this.g.xl, '変位', '#55637b', 0.36);
    retag(this.g.yl, '荷重', '#55637b', 0.36);
    const [a, b, c] = this.tags;
    a.visible = true;
    retag(a, '黒と青: 強さは同じ、硬さが違う', '#1f2a44', 0.4);
    a.position.set(0.8, 2.15, 0);
    b.visible = t > 9;
    retag(b, '赤: 硬さは黒と同じ、強さが違う', C.red, 0.4);
    b.position.set(0.8, 1.85, 0);
    c.visible = t > 5 && t < 9;
    retag(c, '横ばい = 耐力に届いた(荷重はもう増えない)', '#1f2a44', 0.36);
    c.position.set(1.1, 1.58, 0);
    this.info.phase = t < 9 ? 0 : t < 14 ? 1 : 2;
    this.caption =
      t < 9
        ? '剛性(硬さ)は「どれだけ変形するか」= 立ち上がりの傾き。耐力(強さ)は「どこまで耐えるか」= 横ばいの高さ'
        : t < 14
          ? '硬い部材が強いとは限らない。変形を見る照査と、壊れないかを見る照査は別に要る'
          : '線の右端はグラフの端で、破断ではない。壊れるまでにどれだけ変形できるか(粘り)は、また別の性質';
    if (narrow) this.look(0.6, 1.0, 1.9, 1.3, 0, 4);
    else this.look(0.6, 1.0, 2.2, 1.15, 0, 4);
  }

  /** グラフの点の色(1本目の線の点 = Graph の点) */
  private dotColor(c: string) {
    const m = this.g.dot.material as THREE.MeshStandardMaterial;
    m.color.set(c);
    m.emissive.set(c);
  }
  /** 線の長さの割合 f の所の点(グラフの中の座標) */
  private ptAt(pts: [number, number][], f: number) {
    const i = Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)));
    return new THREE.Vector3(pts[i][0] * this.g.w, pts[i][1] * this.g.h, 0.03);
  }

  private tickShare(t: number, narrow: boolean) {
    // 荷重 P を 0 → 2.0(耐力)まで上げる
    const P = 2.0 * ramp(t, 1, 17);
    const r = shareParallel(SHARE_K, SHARE_FY, Math.min(P, 1.999));
    this.ceiling.visible = this.plate.visible = this.pull.visible = true;
    const xs = [-0.45, 0.45];
    const stretch = Math.min(r.u, 2.2) * 0.12;
    // 引く矢印が床を突き抜けないよう、天井を高めに(2.9)
    const Y = 2.9;
    this.ceiling.position.set(0, Y, 0);
    this.springs.forEach((s, i) => {
      s.visible = true;
      const len = 1.4 + stretch;
      s.scale.set(1, len / 1.4, 1);
      s.position.set(xs[i], Y - 0.06 - len / 2, 0);
      (s.material as THREE.MeshStandardMaterial).color.set(r.yielded[i] ? C.red : STEEL);
    });
    const yb = Y - 0.06 - (1.4 + stretch) - 0.05;
    this.plate.position.set(0, yb, 0);
    setArrow(this.pull, 0, yb - 0.1, -0.5 - 0.25 * P);
    this.bars.forEach((b, i) => {
      b.visible = true;
      const h = 0.8 * r.f[i];
      b.scale.set(1, Math.max(0.001, h), 1);
      b.position.set(1.4 + 0.35 * i, 0.3 + h / 2, 0);
      (b.material as THREE.MeshBasicMaterial).color.set(r.yielded[i] ? C.red : C.mark);
    });
    const [a, b, c] = this.tags;
    a.visible = true;
    retag(a, `合計の荷重 ${P.toFixed(2)}`, '#1f2a44', 0.4);
    a.position.set(0, yb - 0.95, 0);
    b.visible = true;
    retag(b, `ばねの力 ${r.f[0].toFixed(2)} / ${r.f[1].toFixed(2)}`, C.mark, 0.4);
    b.position.set(1.57, 1.35, 0);
    c.visible = r.yielded[0];
    retag(c, '硬いばねが先に降伏 → 残りをもう1本が受ける', C.red, 0.4);
    c.position.set(0, Y + 0.4, 0);
    this.info.phase = !r.yielded[0] ? 0 : P < 1.99 ? 1 : 2;
    this.info.P = P;
    this.info.f0 = r.f[0];
    this.info.f1 = r.f[1];
    this.caption =
      this.info.phase === 0
        ? '並んだ2本のばね(硬さ 2 : 1)。荷重は硬さに比例して分かれる'
        : this.info.phase === 1
          ? '硬いばねが先に降伏すると、それ以上は力を受けず、増えた分はもう1本が受ける(力の再配分)'
          : '2本とも降伏すると、それ以上は持てない(耐力 = 2本の降伏の力の和)';
    if (narrow) this.look(0.4, 1.65, 1.9, 1.85, 10, 8);
    else this.look(0.5, 1.65, 2.2, 1.65, 10, 8);
  }

  private tickKinds(t: number, narrow: boolean) {
    this.g.group.visible = true;
    // 荷重-変位の曲線(模式図)
    const curve: [number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const x = i / 60;
      curve.push([x * 0.95, 0.9 * (1 - Math.exp(-3.2 * x))]);
    }
    const P = curve[30];
    const slope0 = 0.9 * 3.2;
    const slopeT = 0.9 * 3.2 * Math.exp(-3.2 * (P[0] / 0.95)) / 0.95;
    const init = path([0, 0], [0.32, 0.32 * slope0]);
    const tan = path([P[0] - 0.3, P[1] - 0.3 * slopeT], [P[0] + 0.3, P[1] + 0.3 * slopeT]);
    const sec = path([0, 0], [P[0], P[1]]);
    this.g.setCurves('kinds', [
      { pts: curve, color: '#1f2a44' },
      { pts: init, color: '#0284c7', dashed: true },
      { pts: tan, color: '#e11d48', dashed: true },
      { pts: sec, color: '#16a34a', dashed: true },
    ]);
    this.g.draw(0, 1);
    this.g.draw(1, ramp(t, 2, 4));
    this.g.draw(2, ramp(t, 7, 9));
    this.g.draw(3, ramp(t, 12, 14));
    this.dotColor('#1f2a44');
    this.g.at(curve, 0.5);
    this.g.dot.visible = true;
    this.g.dot.scale.setScalar(1);
    retag(this.g.xl, '変位', '#55637b', 0.36);
    retag(this.g.yl, '荷重', '#55637b', 0.36);
    const [a] = this.tags;
    a.visible = true;
    retag(a, t < 7 ? '初期: 原点での傾き' : t < 12 ? '接線: いまの点での傾き(荷重を刻む計算に使う)' : '割線: 原点といまの点を結ぶ傾き(平均の硬さ)', t < 7 ? '#0284c7' : t < 12 ? C.red : '#16a34a', 0.4);
    a.position.set(0.8, 2.15, 0);
    this.info.phase = t < 7 ? 0 : t < 12 ? 1 : t < 17 ? 2 : 3;
    this.caption =
      t < 17
        ? '曲がった荷重-変位の線では、「硬さ」の値が読み方で変わる'
        : 'ひび割れた鉄筋コンクリートなどは、目的に合う等価な硬さを決めて使う。どの硬さで解いたかを確かめる';
    if (narrow) this.look(0.6, 1.0, 1.9, 1.3, 0, 4);
    else this.look(0.6, 1.0, 2.2, 1.15, 0, 4);
  }
}
