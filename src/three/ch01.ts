import * as THREE from 'three';
import { shareParallel } from '../physics/plastic.ts';
import { ShowBase, arrow, ramp, setArrow, placeArrow } from './kit.ts';
import { C, retag, tag } from './parts.ts';
import { Graph, path } from './ch07.ts';

/**
 * 01章の新しい場面。
 * 0: 力の流れ — 門形の骨組み。床の荷重 → 梁 → 柱 → 基礎(模式図)
 * 1: 部材の中の4つの力 — 軸力・曲げ・せん断・ねじり(模式図)
 * 2: 剛性と耐力は別 — 2本の柱の荷重と変位(模式図)
 * 3: 不静定と力の再配分 — 並んだ2本の完全弾塑性のばね(硬さ 2 : 1、降伏の力は同じ)。計算値
 * 4: 剛性の種類 — 1本の荷重-変位曲線に、初期・接線・割線の傾き(模式図)
 */

const STEEL = '#b4bfd0';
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
  // 2・4: グラフ
  private g = new Graph(2.4, 1.6);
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
    // ばね(柱で表す)と、力の棒
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(i === 0 ? 0.12 : 0.085, i === 0 ? 0.12 : 0.085, 1.4, 20), new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.4, roughness: 0.5 }));
      this.springs.push(s);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1, 0.22), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, toneMapped: false }));
      this.bars.push(bar);
    }
    this.scene.add(this.portal, this.member, ...this.fArrows, this.g.group, ...this.springs, ...this.bars, this.plate, this.ceiling, this.pull, ...this.tags);
    this.g.group.position.set(-0.6, 0.15, 0);
    this.setScene(0);
  }

  private hide() {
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
    this.member.visible = true;
    const k = Math.min(3, Math.floor(t / 6));
    const a = ramp(t - 6 * k, 0.8, 2.8);
    this.bend(k, a);
    const names = ['軸力: 引く・押す', '曲げ: 反る', 'せん断: ずれる', 'ねじり: ねじれる'];
    const [tg] = this.tags;
    tg.visible = true;
    retag(tg, names[k], C.mark, 0.45);
    tg.position.set(0, 2.1, 0);
    // 力の矢印
    this.fArrows.forEach((ar) => (ar.visible = false));
    const [l, r] = this.fArrows;
    l.visible = r.visible = true;
    if (k === 0) {
      placeArrow(l, -1.3 - 0.1, 1.2, 0, -0.6, 0);
      placeArrow(r, 1.3 + 0.1, 1.2, 0, 0.6, 0);
    } else if (k === 1) {
      placeArrow(l, -0.4, 2.0, 0, 0, -0.55);
      placeArrow(r, 0.4, 2.0, 0, 0, -0.55);
    } else if (k === 2) {
      placeArrow(l, -1.3, 0.55, 0, 0, 0.5);
      placeArrow(r, 1.3, 1.85, 0, 0, -0.5);
    } else {
      placeArrow(l, 1.3, 1.6, 0.35, 0, -0.5);
      placeArrow(r, 1.3, 0.8, -0.35, 0, 0.5);
    }
    this.info.phase = k;
    this.caption = ['軸力: 部材の向きに引く・押す力', '曲げ: 部材を反らせる力(梁の主な仕事)', 'せん断: 部材を横にずらす力(支点の近くで大きく、短い部材では曲げより効きやすい)', 'ねじり: 部材をねじる力(偏った荷重・曲がった梁)'][k];
    this.look(0, 1.2, 2.0, 1.2, 25, 18);
  }

  private tickStiff(t: number, narrow: boolean) {
    this.g.group.visible = true;
    // 同じ耐力で硬さが違う2本(模式図)
    const A = path([0, 0], [0.25, 0.7], [0.95, 0.75]);
    const B = path([0, 0], [0.6, 0.7], [0.95, 0.75]);
    const D = path([0, 0], [0.25, 0.7], [0.4, 0.95], [0.95, 0.98]);
    this.g.setCurves('stiff', [
      { pts: A, color: '#1f2a44' },
      { pts: B, color: '#0284c7' },
      { pts: D, color: '#e11d48' },
    ]);
    this.g.draw(0, ramp(t, 1, 5));
    this.g.draw(1, ramp(t, 1, 5));
    this.g.draw(2, ramp(t, 9, 13));
    this.g.at(A, ramp(t, 1, 5));
    retag(this.g.xl, '変位', '#55637b', 0.36);
    retag(this.g.yl, '荷重', '#55637b', 0.36);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, '黒と青: 強さは同じ、硬さが違う', '#1f2a44', 0.4);
    a.position.set(0.8, 2.15, 0);
    b.visible = t > 9;
    retag(b, '赤: 硬さは黒と同じ、強さが違う', C.red, 0.4);
    b.position.set(0.8, 1.85, 0);
    this.info.phase = t < 9 ? 0 : 1;
    this.caption = t < 9 ? '剛性(硬さ)は「どれだけ変形するか」、耐力(強さ)は「どこまで耐えるか」。別の性質' : '硬い部材が強いとは限らない。変形を見る照査と、壊れないかを見る照査は別に要る';
    if (narrow) this.look(0.6, 1.0, 1.9, 1.3, 0, 4);
    else this.look(0.6, 1.0, 2.2, 1.15, 0, 4);
  }

  private tickShare(t: number, narrow: boolean) {
    // 荷重 P を 0 → 2.0(耐力)まで上げる
    const P = 2.0 * ramp(t, 1, 17);
    const r = shareParallel(SHARE_K, SHARE_FY, Math.min(P, 1.999));
    this.ceiling.visible = this.plate.visible = this.pull.visible = true;
    const xs = [-0.45, 0.45];
    const stretch = Math.min(r.u, 2.2) * 0.12;
    this.ceiling.position.set(0, 2.2, 0);
    this.springs.forEach((s, i) => {
      s.visible = true;
      const len = 1.4 + stretch;
      s.scale.set(1, len / 1.4, 1);
      s.position.set(xs[i], 2.2 - 0.06 - len / 2, 0);
      (s.material as THREE.MeshStandardMaterial).color.set(r.yielded[i] ? C.red : STEEL);
    });
    const yb = 2.2 - 0.06 - (1.4 + stretch) - 0.05;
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
    c.position.set(0, 2.6, 0);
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
    if (narrow) this.look(0.4, 1.3, 1.8, 1.6, 10, 8);
    else this.look(0.5, 1.3, 2.1, 1.35, 10, 8);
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
    this.g.at(curve, 0.5);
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
