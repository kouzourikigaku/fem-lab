import * as THREE from 'three';
import { beamBC, deflAt, endMoments, simpleDistDefl } from '../physics/support.ts';

/** 場面「荷重のかけ方」の分布: 一様 / 片側ほど大きい(右ほど大きい台形) */
const TRAP_Q = (u: number) => 0.15 + 0.75 * u;
const UNI = simpleDistDefl(() => 1);
const TRAP = simpleDistDefl(TRAP_Q);
import { ShowBase, arrow, placeArrow, ramp, setArrow, tube } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { Graph } from './ch07.ts';

/** 回転ばねの硬さ: 0〜1 の割合 f → α(対数で 0.05〜2000。f = 0 はピン、1 は固定) */
const alphaAt = (f: number) => (f <= 0 ? 0 : f >= 1 ? Infinity : 0.05 * Math.pow(2000 / 0.05, f));
/** 硬さ(対数の割合)と、真ん中のたわみ(両端ピンを 1)の線 */
const STIFF_CURVE: [number, number][] = Array.from({ length: 101 }, (_, i) => [i / 100, beamBC(alphaAt(i / 100), alphaAt(i / 100)).mid]);

/**
 * 映像8「境界条件」。
 * 長さ 6(絵)の梁の両端の支え方を変えて、真ん中を押す。たわみは計算値(誇張)。
 *  0 支え = 何を止めるか(固定・ピン・ローラー)→ 1 止め足りない・止めすぎ(棒ごと滑る / 温度で力がこもる)
 *  → 2 実物の支えはどれに近い?(回転ばね: ピンと固定の間)→ 3 対称条件(半分だけ解く。揺れの2次の形は半分では出ない)
 *  → 4 荷重のかけ方(点・分布・水圧)→ 5 確かめ方(反力の合計・変形図・反力の向き)→ 6 実験室
 */

const LB = 6; // 梁の長さ(絵)
const X0 = -LB / 2;
const HB = 0.34; // 梁の高さ
const DB = 0.32; // 梁の奥行き
const S = 0.45 * 48; // たわみの絵の倍率(両端ピンの真ん中のたわみを 0.45 に)

export type EndKind = 'fix' | 'pin' | 'roller' | 'spring';
export interface LabBC {
  left: EndKind;
  right: EndKind;
  /** 回転ばねの硬さ α = kL/EI(spring のとき) */
  a: number;
  temp: boolean;
}

/** 端の種類 → 回転ばねの硬さ α */
export const alphaOf = (k: EndKind, a: number) => (k === 'fix' ? Infinity : k === 'spring' ? a : 0);

/** 梁(長さ方向に細かく分けた箱。縦のたわみで動かす) */
class Beam {
  mesh: THREE.Mesh;
  private base: Float32Array;
  constructor() {
    const g = new THREE.BoxGeometry(LB, HB, DB, 80, 1, 1);
    this.base = new Float32Array(g.attributes.position.array as Float32Array);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.45, roughness: 0.45, transparent: true }));
    this.mesh.frustumCulled = false;
  }
  /** v(x): 下向きのたわみ(絵)。x0: 横のずれ、stretch: 長さの伸び(絵) */
  update(v: (x: number) => number, x0 = 0, stretch = 0) {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const bx = this.base[i * 3];
      const u = (bx - X0) / LB;
      pa[i * 3] = bx + x0 + stretch * u;
      pa[i * 3 + 1] = this.base[i * 3 + 1] - v(u);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** 支えの絵(固定・ピン・ローラー・回転ばね)。side: −1 = 左、+1 = 右 */
class Support {
  group = new THREE.Group();
  private parts: Record<EndKind, THREE.Object3D>;
  constructor(side: number) {
    const m = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 });
    const tri = () => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.2, 0.28, 3), m);
      t.rotation.y = Math.PI / 6;
      t.position.y = -HB / 2 - 0.14;
      return t;
    };
    const pin = new THREE.Group();
    pin.add(tri());
    const roller = new THREE.Group();
    roller.add(tri());
    for (const dx of [-0.1, 0.1]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), m);
      c.position.set(dx, -HB / 2 - 0.34, 0);
      roller.add(c);
    }
    const fix = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.9), m);
    wall.position.set(side * 0.15, 0, 0);
    fix.add(wall);
    const spring = new THREE.Group();
    spring.add(tri());
    this.springG = spring;
    this.setTurns(1.6);
    this.parts = { pin, roller, fix, spring };
    for (const p of Object.values(this.parts)) this.group.add(p);
  }
  set(kind: EndKind | null) {
    for (const [k, p] of Object.entries(this.parts)) p.visible = k === kind;
  }
  private springG!: THREE.Group;
  private coil: THREE.Mesh | null = null;
  private turns = 0;
  /** 回転ばねのうず巻きの巻き数(硬いほど多く巻く)。0.25 巻きごとに作り直す */
  setTurns(n: number) {
    const q = Math.round(n * 4) / 4;
    if (q === this.turns) return;
    this.turns = q;
    if (this.coil) {
      this.springG.remove(this.coil);
      this.coil.geometry.dispose();
    }
    const pts: THREE.Vector3[] = [];
    const N = Math.ceil(40 * q);
    const R = 0.3; // 外の半径は同じまま、巻くほど詰まる
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2 * q;
      const r = 0.05 + ((R - 0.05) * i) / N;
      pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), DB / 2 + 0.03));
    }
    this.coil = tube(pts, 0.012, C.mark, 0.6);
    this.springG.add(this.coil);
  }
}

export class StageBCShow extends ShowBase {
  private beam = new Beam();
  private sup = [new Support(-1), new Support(1)];
  private load = arrow(C.load);
  private loadTag = tag('荷重 P', C.load, 0.7);
  private dist: THREE.Group[] = [];
  private react = [arrow(C.react), arrow(C.react)];
  private reactTag = [tag('', C.react, 0.65), tag('', C.react, 0.65)];
  private endTag = [tag('', C.mark, 0.65), tag('', C.mark, 0.65)];
  private slope = [tube([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)], 0.015, C.mark, 0.6), tube([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)], 0.015, C.mark, 0.6)];
  private push = [arrow(C.red), arrow(C.red)];
  private note = tag('', C.mark, 0.55);
  /** 対称の場面: 解かない半分を覆う */
  private halfCover = new THREE.Mesh(new THREE.BoxGeometry(LB / 2 + 0.3, 1.3, 1.0), new THREE.MeshBasicMaterial({ color: '#eef2f8', transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }));
  private halfTag = tag('この半分は解かない', '#64748b', 0.7);
  private cut = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.4), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.18, side: THREE.DoubleSide, toneMapped: false }));
  /** 実物の支えの場面: 硬さとたわみのグラフ、固定・ピンの目盛りの札 */
  private g = new Graph(2.7, 1.35);
  private gTags = [tag('', '#55637b', 0.5), tag('', '#55637b', 0.5)];
  private gRefs: THREE.Line[] = [];
  info = { phase: -1, mid: 1, mL: 0, mR: 0, a: 0, rL: 0.5, rR: 0.5 };
  lab: LabBC = { left: 'pin', right: 'roller', a: 2, temp: false };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // 確かめ方の場面の反力の矢印が床に潜らないよう
    this.addFloor(-1.35);
    this.scene.add(this.beam.mesh, this.load, this.loadTag, this.note, this.cut, this.halfCover, this.halfTag);
    // 解かない半分の覆いの縁(点線)。どこから先を解かないかを線で示す
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(this.halfCover.geometry), new THREE.LineDashedMaterial({ color: '#64748b', dashSize: 0.08, gapSize: 0.05, transparent: true }));
    edge.computeLineDistances();
    this.halfCover.add(edge);
    this.sup.forEach((s, i) => {
      s.group.position.x = i === 0 ? X0 : -X0;
      // この映像の主役なので、支えの記号は大きめに(縦は梁の下へ伸ばす)
      s.group.scale.setScalar(1.4);
      this.scene.add(s.group, this.react[i], this.reactTag[i], this.endTag[i], this.slope[i], this.push[i]);
    });
    this.load.scale.set(1.3, 1, 1.3);
    for (const r of this.react) r.scale.set(1.1, 1, 1.1);
    for (let i = 0; i < 9; i++) {
      const a = arrow(C.load);
      a.scale.set(0.8, 1, 0.8);
      this.dist.push(a);
      this.scene.add(a);
    }
    this.cut.rotation.y = Math.PI / 2;
    // グラフ: 横 = 回転ばねの硬さ(対数)、縦 = 真ん中のたわみ。ピン 1 と固定 0.25 の点線
    this.g.setCurves('stiff', [{ pts: STIFF_CURVE, color: C.mark }]);
    for (const y of [1, 0.25]) {
      const l = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y * this.g.h, 0.005), new THREE.Vector3(this.g.w, y * this.g.h, 0.005)]),
        new THREE.LineDashedMaterial({ color: y === 1 ? '#94a3b8' : '#1f2a44', dashSize: 0.06, gapSize: 0.04 }),
      );
      l.computeLineDistances();
      this.gRefs.push(l);
      this.g.group.add(l);
    }
    this.g.group.position.set(0.45, 0.85, 0);
    this.scene.add(this.g.group, ...this.gTags);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  private hide() {
    for (const o of [this.load, this.loadTag, this.note, this.cut, this.halfCover, this.halfTag, ...this.dist, ...this.react, ...this.reactTag, ...this.endTag, ...this.slope, ...this.push, this.g.group, ...this.gTags]) o.visible = false;
    for (const sp of this.sup) sp.setTurns(1.6);
    (this.beam.mesh.material as THREE.MeshStandardMaterial).opacity = 1;
  }

  /** 梁を支え方 aL・aR(α)と荷重の大きさ p で置く。返り値はたわみの関数(絵) */
  private pose(kL: EndKind | null, kR: EndKind | null, aL: number, aR: number, p: number, opt: { x0?: number; stretch?: number; slopes?: number; shape?: (u: number) => number } = {}) {
    const { mL, mR } = endMoments(aL, aR);
    // shape: 両端ピンの梁に分布荷重(合計 1)をかけたたわみ。無いときは真ん中の集中荷重
    const sh = opt.shape;
    const v = (u: number) => p * S * (sh ? sh(u) : deflAt(u, mL, mR));
    this.beam.update(v, opt.x0 ?? 0, opt.stretch ?? 0);
    this.sup[0].set(kL);
    this.sup[1].set(kR);
    this.sup[0].group.position.x = X0 + (opt.x0 ?? 0);
    this.sup[1].group.position.x = -X0 + (opt.x0 ?? 0) + (opt.stretch ?? 0);
    // 真ん中の荷重
    const top = HB / 2 - v(0.5) + 0.02;
    const xm = (opt.x0 ?? 0) + (opt.stretch ?? 0) / 2;
    setArrow(this.load, xm, top + 0.9 * Math.min(1, p), -0.9 * Math.min(1, p));
    this.load.visible = p > 0.02;
    this.loadTag.visible = p > 0.3;
    this.loadTag.position.set(xm + 0.55, top + 0.85, 0);
    // 端の傾き(回るか、回らないか)
    const sl = opt.slopes ?? 0;
    [0, 1].forEach((i) => {
      const u = i === 0 ? 0 : 1;
      const du = i === 0 ? 0.01 : -0.01;
      const dv = (v(u + du) - v(u)) / (Math.abs(du) * LB);
      const len = 0.9;
      const x = (i === 0 ? X0 : -X0) + (opt.x0 ?? 0);
      const dir = i === 0 ? 1 : -1;
      const g = this.slope[i];
      g.visible = sl > 0.02;
      fade(g, sl);
      g.position.set(x, 0, DB / 2 + 0.05);
      g.scale.set(len * dir, 1, 1);
      g.rotation.z = i === 0 ? -Math.atan(dv) : Math.atan(dv);
      const t = this.endTag[i];
      t.visible = sl > 0.6;
      const rot = Math.abs(dv) > 0.01;
      retag(t, rot ? '端は回る' : '端は回らない', C.mark, 0.65);
      t.position.set(x + dir * 0.7, 0.55, 0.2);
    });
    return v;
  }

  private lookBeam(narrow: boolean) {
    // スマホは左上のカードを避けて、梁を画面の下寄りに
    if (narrow) this.look(0, 0.85, 3.4, 2.6, 10, 14);
    else this.look(-0.2, 0.05, 3.7, 1.5, 10, 14);
  }

  protected tick() {
    const s = this.sceneIndex;
    const c = this.clock;
    this.hide();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickWhat(this.cyc(26, c), narrow);
    else if (s === 1) this.tickTooFew(this.cyc(28, c), narrow);
    else if (s === 2) this.tickReal(this.cyc(24, c), narrow);
    else if (s === 3) this.tickSym(this.cyc(28, c), narrow);
    else if (s === 4) this.tickLoad(this.cyc(22, c), narrow);
    else if (s === 5) this.tickCheck(this.cyc(22, c), narrow);
    else this.tickLab(narrow);
  }

  // 0 支え = 何を止めるか
  private tickWhat(t: number, narrow: boolean) {
    // 0〜13 秒: ピン + ローラー、13〜26 秒: 両端固定
    const fixed = t >= 13;
    const tt = fixed ? t - 13 : t;
    const p = ramp(tt, 1.5, 4.5);
    if (fixed) this.pose('fix', 'fix', Infinity, Infinity, p, { slopes: ramp(tt, 5, 6.5) });
    else this.pose('pin', 'roller', 0, 0, p, { slopes: ramp(tt, 5, 6.5) });
    const r = beamBC(fixed ? Infinity : 0, fixed ? Infinity : 0);
    this.info.mid = r.mid;
    this.info.phase = fixed ? 1 : 0;
    this.caption = fixed
      ? tt < 5
        ? '固定: 縦も横も回転も止める。梁の端は壁に埋まったまま'
        : '端は回らない。真ん中のたわみは 1/4 に'
      : tt < 5
        ? '支えとは「節点のどの動きを止めるか」。左はピン、右はローラー'
        : 'ピン・ローラーは回転を止めないので、端は回る';
    this.lookBeam(narrow);
  }

  // 1 止め足りない・止めすぎ
  private tickTooFew(t: number, narrow: boolean) {
    if (t < 11) {
      // ローラー2つ: 横に止める所がない → 棒ごと滑る
      const slide = 1.6 * ramp(t, 3, 9);
      this.pose('roller', 'roller', 0, 0, 0.6 * ramp(t, 1, 2.5), { x0: slide });
      this.info.phase = 0;
      this.caption = t < 3 ? '両端をローラーにすると…' : '横に止める所がないので、棒ごと滑ってしまう。ソフトは「解けない(特異)」と言う';
    } else {
      // 温度で伸びる: 両端ピン(横も止める)→ 力がこもる / 片方ローラー → 伸びて逃げる
      const tt = t - 11;
      const free = tt >= 9;
      const heat = ramp(tt, 1, 3);
      const stretch = free ? 0.18 * ramp(tt, 9.5, 11.5) : 0;
      this.pose('pin', free ? 'roller' : 'pin', 0, 0, 0, { stretch });
      const k = free ? 1 - ramp(tt, 9.5, 11) : heat;
      [0, 1].forEach((i) => {
        const a = this.push[i];
        // 支えが梁を押し返す力(梁の外から端へ向かう)。梁は縮められ、圧縮の応力がこもる
        const x = i === 0 ? X0 - 0.95 : -X0 + 0.95 + stretch;
        placeArrow(a, x, 0, DB / 2 + 0.2, (i === 0 ? 0.8 : -0.8) * k, 0);
        a.visible = k > 0.05;
      });
      (this.beam.mesh.material as THREE.MeshStandardMaterial).opacity = 1;
      this.note.visible = heat > 0.5;
      // スマホは短く(全文は下のカードにある)
      const hot = narrow ? '温度 +30℃ → 圧縮 約 74 N/mm²' : '温度 +30℃: 支えが押し返し、圧縮の応力 約 74 N/mm²';
      retag(this.note, free ? (narrow ? '片方ローラー: 伸びて逃げる' : '片方をローラーに: 伸びて逃げ、力はこもらない') : hot, free ? C.mark : C.red, 0.75);
      this.note.position.set(0.4, 1.0, 0);
      this.info.phase = free ? 2 : 1;
      this.caption = free ? '本当に動ける所(可動の支承など)は、ローラーにして逃がす' : '止めすぎ: 両端の横を止めて温度で伸ばすと、逃げ場がなく力がこもる';
    }
    this.lookBeam(narrow);
  }

  // 2 実物の支えはどれに近い?(回転ばね)
  private tickReal(t: number, narrow: boolean) {
    // 回転ばねの硬さ: 0(ピン)→ ∞(固定)を対数で
    const f = ramp(t, 3, 16);
    const a = alphaAt(f);
    // 硬いほど、うず巻きを多く巻く(1〜7 巻き)
    for (const sp of this.sup) sp.setTurns(1 + 6 * f);
    this.pose(f <= 0 ? 'pin' : f >= 1 ? 'fix' : 'spring', f <= 0 ? 'pin' : f >= 1 ? 'fix' : 'spring', a, a, 1, { slopes: 1 });
    // 荷重の札はグラフと重ならないよう左へ
    this.loadTag.position.x -= 1.15;
    const r = beamBC(a, a);
    // グラフ: いまの硬さまで線を描き、点を置く。固定に近づくと 0.25 の点線に寄っていく
    this.g.group.visible = true;
    this.g.draw(0, Math.max(0.01, f));
    this.g.at(STIFF_CURVE, f);
    retag(this.g.xl, '回転ばねの硬さ →(対数)', '#55637b', 0.42);
    this.g.xl.position.set(this.g.w - 0.55, -0.2, 0);
    retag(this.g.yl, '真ん中のたわみ', '#55637b', 0.42);
    this.g.yl.position.set(0.45, this.g.h + 0.16, 0);
    const [tp, tf] = this.gTags;
    tp.visible = tf.visible = true;
    retag(tp, 'ピン 1', '#64748b', 0.45);
    tp.position.set(this.g.group.position.x + this.g.w + 0.35, this.g.group.position.y + this.g.h, 0);
    retag(tf, '固定 0.25', '#1f2a44', 0.45);
    tf.position.set(this.g.group.position.x + this.g.w + 0.45, this.g.group.position.y + 0.25 * this.g.h, 0);
    this.info.mid = r.mid;
    this.info.a = a;
    this.info.phase = t < 3 ? 0 : t < 16 ? 1 : 2;
    this.caption =
      t < 3
        ? '実物の支えは、完全なピンでも完全な固定でもないことが多い'
        : t < 16
          ? '回すのをある硬さで止める「回転ばね」で表すと、答えはピンと固定の間を動く'
          : 'どれで表したかで、たわみは最大 4 倍違う。ばねなら硬さの根拠を確かめる';
    // グラフが入るよう、少し上まで映す
    if (narrow) this.look(0, 1.05, 3.6, 2.8, 10, 14);
    else this.look(0.1, 0.55, 3.9, 1.95, 10, 14);
  }

  // 3 対称条件: 半分だけ解ける → でも、揺れの2次の形のように左右で逆向きの形は、半分のモデル(切り口で回転を止める)では出ない
  private tickSym(t: number, narrow: boolean) {
    const half = ramp(t, 5, 7) * (1 - ramp(t, 12, 13));
    const vib1 = t >= 13 && t < 20;
    const vib2 = t >= 20;
    if (vib1 || vib2) {
      // 両端ピンの梁の揺れの形(模式図): 1次 = sin πx(左右対称)、2次 = sin 2πx(左右で逆向き、真ん中で回る)
      const n = vib1 ? 1 : 2;
      const a = 0.42 * Math.sin(this.time * (vib1 ? 5 : 8)) * ramp(t, vib1 ? 13 : 20, vib1 ? 14 : 21);
      this.pose('pin', 'pin', 0, 0, 0, { shape: (u) => Math.sin(n * Math.PI * u) / S });
      this.beam.update((u) => a * Math.sin(n * Math.PI * u));
      this.load.visible = this.loadTag.visible = false;
      // 真ん中の傾き(2次の形では回る)
      const g = this.slope[0];
      g.visible = vib2;
      fade(g, 1);
      const dv = (a * Math.PI * 2 * Math.cos(Math.PI)) / LB;
      const th = -Math.atan(dv);
      // 長さ 0.9 の線を、真ん中を中心に傾ける
      g.position.set(-0.45 * Math.cos(th), -0.45 * Math.sin(th), DB / 2 + 0.05);
      g.scale.set(0.9, 1, 1);
      g.rotation.z = th;
      this.note.visible = vib2 && t > 21;
      retag(this.note, '真ん中: 上下には動かず、回る', C.red, 0.75);
      this.note.position.set(0, 1.15, 0);
    } else {
      this.pose('pin', 'pin', 0, 0, 1);
      this.note.visible = half > 0.5;
      retag(this.note, '切り口: 横の動きと回転を止め、縦は自由', C.mark, 0.75);
      this.note.position.set(-1.2, 1.05, 0);
    }
    (this.beam.mesh.material as THREE.MeshStandardMaterial).opacity = 1;
    this.cut.visible = t > 4 && !vib1;
    this.cut.position.set(0, 0, 0);
    (this.cut.material as THREE.MeshBasicMaterial).opacity = (vib2 ? 0.45 : 0.35) * ramp(t, 4, 5);
    this.halfCover.visible = half > 0.02;
    (this.halfCover.material as THREE.MeshBasicMaterial).opacity = 0.88 * half;
    ((this.halfCover.children[0] as THREE.LineSegments).material as THREE.LineDashedMaterial).opacity = half;
    this.halfCover.position.set(LB / 4 + 0.15, -0.1, 0);
    this.halfTag.visible = half > 0.6;
    this.halfTag.position.set(LB / 4 + 0.2, 0.85, 0);
    this.info.phase = t < 5 ? 0 : t < 13 ? 1 : t < 20 ? 2 : 3;
    this.caption =
      t < 5
        ? '形・支え・材料・荷重が左右対称なら、答えも左右対称'
        : t < 13
          ? '半分だけ解いてよい。切り口には「対称の条件」(横の動きと回転を止める)を入れる'
          : t < 20
            ? '同じ梁の揺れ。1次の形は左右対称なので、半分のモデルでも出る'
            : '2次の形は左右で逆向き。真ん中は上下に動かず回る。回転を止めた半分のモデルでは出てこない(座屈の形も同じ)';
    this.lookBeam(narrow);
  }

  // 4 荷重のかけ方
  private tickLoad(t: number, narrow: boolean) {
    const phase = t < 7 ? 0 : t < 14 ? 1 : 2;
    const p = ramp(t, 1, 3);
    // 荷重の合計は 3 つとも同じ P。たわみは、その分布で解いた形(一様: 真ん中は集中荷重の 5/8)
    this.pose('pin', 'roller', 0, 0, p, { shape: phase === 0 ? undefined : phase === 1 ? UNI : TRAP });
    if (phase > 0) {
      this.load.visible = this.loadTag.visible = false;
      this.dist.forEach((a, i) => {
        const u = 0.06 + (0.88 * i) / 8;
        const x = X0 + u * LB;
        // 1: 一様な分布、2: 水圧のように片側ほど大きい(深さに比例)
        const w = 0.55 * (phase === 1 ? 1 : TRAP_Q(u) / 0.525);
        setArrow(a, x, HB / 2 + 0.05 + w, -w);
        a.visible = true;
      });
    }
    this.note.visible = phase > 0;
    retag(this.note, phase === 1 ? '面に広げてかける(分布荷重)' : '水圧: 深さに比例して大きくなる', C.load, 0.75);
    this.note.position.set(0.3, 1.35, 0);
    this.info.phase = phase;
    this.caption =
      phase === 0
        ? '荷重も境界条件の1つ。1点にかけると、そこに応力が集まる(答えを疑う 6章)'
        : phase === 1
          ? '実物の荷重は面に広がっていることが多い。面に分布させてかける'
          : '水圧は深さに比例。向き・大きさ・かける面を図で確かめる';
    this.lookBeam(narrow);
  }

  // 5 確かめ方
  private tickCheck(t: number, narrow: boolean) {
    this.pose('fix', 'pin', Infinity, 0, 1, { slopes: ramp(t, 13, 14) });
    const r = beamBC(Infinity, 0);
    this.info.rL = r.rL;
    this.info.rR = r.rR;
    const show = ramp(t, 2, 3);
    [0, 1].forEach((i) => {
      const a = this.react[i];
      const x = i === 0 ? X0 + 0.25 : -X0;
      const R = i === 0 ? r.rL : r.rR;
      setArrow(a, x, -HB / 2 - 1.0 * R - 0.32, 1.0 * R * show);
      a.visible = show > 0.05;
      const tg = this.reactTag[i];
      tg.visible = show > 0.6;
      retag(tg, `反力 ${R.toFixed(2)} P`, C.react, 0.65);
      // 札は矢印の下(梁や支えの記号に重ならないように)
      tg.position.set(x + (i === 0 ? 0.35 : -0.35), -HB / 2 - 1.0 * R - 0.6, 0);
    });
    this.info.phase = t < 7 ? 0 : t < 13 ? 1 : 2;
    this.caption =
      t < 7
        ? '確かめ方①: 反力の合計 = 荷重の合計(0.69 P + 0.31 P = P)'
        : t < 13
          ? '確かめ方②: 引っぱる向きの反力は、本当は離れる所かもしれない'
          : '確かめ方③: 変形図で、止めた所が止まり、回る所が回っているか';
    this.lookBeam(narrow);
  }

  // 6 実験室
  private tickLab(narrow: boolean) {
    const L = this.lab;
    const unstable = L.left === 'roller' && L.right === 'roller';
    const aL = alphaOf(L.left, L.a);
    const aR = alphaOf(L.right, L.a);
    const both = L.left !== 'roller' && L.right !== 'roller';
    // 温度で伸びるとき、横の動きを止めた端(ピン・固定)はその場に残り、ローラーの側が動く
    const grow = L.temp && !both && !unstable ? 0.18 : 0;
    const x0 = grow && L.left === 'roller' ? -grow : 0;
    this.pose(L.left, L.right, aL, aR, unstable ? 0 : 1, { slopes: 1, stretch: grow, x0 });
    [0, 1].forEach((i) => {
      const a = this.push[i];
      // 場面2 と同じ: 支えが梁を押し返す力(梁の外から端へ)
      placeArrow(a, i === 0 ? X0 - 0.95 : -X0 + 0.95, 0, DB / 2 + 0.2, i === 0 ? 0.8 : -0.8, 0);
      a.visible = L.temp && both;
    });
    const r = beamBC(aL, aR);
    this.info = { ...this.info, phase: -1, mid: r.mid, mL: r.mL, mR: r.mR, rL: r.rL, rR: r.rR };
    this.caption = '';
    this.lookBeam(narrow);
  }
}
