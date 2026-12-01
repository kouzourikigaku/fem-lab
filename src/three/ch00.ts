import * as THREE from 'three';
import { deflAt, endMoments } from '../physics/support.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { Graph, path } from './ch07.ts';

/**
 * 00章「FEM 解析の全体像」。1本の桁(両端を支え、真ん中を押す)を章の最後まで使い回す。
 * たわみの形と曲げの分布は梁の式(support.ts: 端の回転の硬さ α で端の曲げを解く)で計算した値。色は曲げによる縁の応力の向きと大きさ。
 *  0 FEM で分かること: 実物 → 要素に区切る → 解く → 応力の色とたわみ
 *  1 答えは模型の答え: 形・支え・荷重・材料の仮定。支えをピン → 固定にすると、真ん中のたわみ 1 → 0.25(計算値)
 *  2 どこまで現実を入れるか: 線形と弾塑性で同じ桁を押す。荷重-たわみの線(弾塑性の線と座屈の線は模式図)
 *  3 解析1本の流れ: 同じ桁の上に、6つの分野の段階を順に重ねる
 *  4 レビューで聞く4つの問い: 桁の上に4つの旗
 */

export const LB = 5; // 桁の長さ(絵)
export const HB = 0.5;
export const DB = 0.42;
export const Y0 = 1.0; // 桁の芯の高さ
export const AMP = 0.34; // 両端ピン・荷重 1 の真ん中のたわみ(絵)
const NX = 20;
const NY = 4;

const STEEL = new THREE.Color('#c7d0dd');
const TENS = new THREE.Color('#ea580c');
const COMP = new THREE.Color('#0284c7');
const RED = new THREE.Color('#e11d48');

type Sup = 'pin' | 'fix' | 'none';
interface Pose {
  /** 荷重の大きさ(1 = 縁が降伏する荷重) */
  lam: number;
  sup: Sup;
  /** ピン → 固定の途中(0〜1)。sup が fix のとき使う回転の硬さの割合 */
  fixK?: number;
  /** 色: 0 = 地の色、1 = 応力の色 */
  color: number;
  /** 弾塑性(縁から降伏が広がり、耐力 1.12 で頭打ち)。δ は真ん中のたわみ(1 = 降伏のとき) */
  plastic?: { delta: number };
  mesh: number;
  nodes: number;
  load: boolean;
  react?: number;
  /** 縁の応力の比(1 で色が最も濃い)を、場所 u ごとに直接与える(与えると lam・sup の曲げより優先) */
  mom?: (u: number) => number;
  /** たわみ(絵)を直接与える */
  vfun?: (u: number) => number;
  /** 一様な荷重(既設の重さ)の矢印(0〜1 の見え方) */
  dist?: number;
  /** 集中荷重を台座の幅に分けてかける(0〜1) */
  pad?: number;
  /** 荷重点の真下の応力の集中(赤い点。0〜1) */
  hot?: number;
  /** 縁の応力の比が 1 を超えた所を赤く(許容値を超えた所) */
  over?: boolean;
}

/** ピン(0)→ 固定(1)の割合を、端の回転の硬さ α へ(対数で 0.05〜2000) */
const alphaF = (f: number) => (f <= 0 ? 0 : f >= 1 ? Infinity : 0.05 * Math.pow(2000 / 0.05, f));

/** 弾塑性の桁の、たわみ δ に対する荷重(1 で降伏が始まり、1.12 で頭打ち。模式図) */
const epLoad = (d: number) => (d <= 1 ? d : 1 + 0.12 * (1 - Math.exp(-(d - 1) * 2.6)));

/** 桁1本(箱 + 前の面の網目 + 節点 + 支え + 荷重 + 反力) */
export class Girder {
  group = new THREE.Group();
  private beam: THREE.Mesh;
  private base: Float32Array;
  private lines: THREE.LineSegments;
  private lineBase: number[] = [];
  private nodes: THREE.InstancedMesh;
  private pins = new THREE.Group();
  private walls = new THREE.Group();
  load = arrow(C.load);
  react = [arrow(C.react), arrow(C.react)];
  private dists = Array.from({ length: 11 }, () => arrow('#64748b'));
  private pads = Array.from({ length: 5 }, () => arrow(C.load));
  private hotDot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: '#e11d48', transparent: true, toneMapped: false }));
  /** いまの形: u(0〜1)→ 下向きのたわみ(絵) */
  v: (u: number) => number = () => 0;
  constructor() {
    const g = new THREE.BoxGeometry(LB, HB, DB, 100, 10, 1);
    this.base = Float32Array.from(g.attributes.position.array as Float32Array);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    this.beam = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.55 }));
    this.beam.frustumCulled = false;
    // 前の面の網目(要素のさかい目)
    for (let j = 0; j <= NY; j++)
      for (let i = 0; i < NX; i++) this.lineBase.push(i / NX, j / NY, (i + 1) / NX, j / NY);
    for (let i = 0; i <= NX; i++)
      for (let j = 0; j < NY; j++) this.lineBase.push(i / NX, j / NY, i / NX, (j + 1) / NY);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array((this.lineBase.length / 2) * 3), 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true }));
    this.lines.frustumCulled = false;
    this.nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.5, transparent: true }), (NX + 1) * (NY + 1));
    this.nodes.frustumCulled = false;
    const sm = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55, transparent: true });
    for (const s of [-1, 1]) {
      const t = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 3), sm);
      t.position.set((s * LB) / 2 - s * 0.12, Y0 - HB / 2 - 0.15, 0);
      this.pins.add(t);
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.3, 0.8), sm);
      w.position.set(s * (LB / 2 + 0.15), Y0, 0);
      this.walls.add(w);
    }
    for (const a of [this.load, ...this.react]) a.scale.set(1.2, 1, 1.2);
    for (const a of this.dists) a.scale.set(0.55, 1, 0.55);
    for (const a of this.pads) a.scale.set(0.8, 1, 0.8);
    this.group.add(this.beam, this.lines, this.nodes, this.pins, this.walls, this.load, ...this.react, ...this.dists, ...this.pads, this.hotDot);
  }

  pose(p: Pose) {
    const ends = p.sup === 'fix' ? endMoments(alphaF(p.fixK ?? 1), alphaF(p.fixK ?? 1)) : { mL: 0, mR: 0 };
    const { mL, mR } = ends;
    // 形(両端ピンの真ん中を 1 に): deflAt × 48
    const shape = (u: number) => deflAt(u, mL, mR) * 48;
    // 曲げ(縁の応力。両端ピンの真ん中を 1)
    const mom = (u: number) => ((u <= 0.5 ? u / 2 : (1 - u) / 2) - (mL * (1 - u) + mR * u)) / 0.25;
    let lamShow = p.lam;
    let hinge = 0;
    if (p.plastic) {
      lamShow = epLoad(p.plastic.delta);
      hinge = Math.max(0, p.plastic.delta - lamShow);
    }
    const hingeShape = (u: number) => 1 - Math.abs(2 * u - 1);
    this.v = p.vfun ?? ((u) => AMP * (lamShow * shape(u) + hinge * hingeShape(u)));
    // 桁の形と色
    const pos = this.beam.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.beam.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = this.base[i * 3];
      const y = this.base[i * 3 + 1];
      const u = x / LB + 0.5;
      pos.setY(i, Y0 + y - this.v(u));
      // 縁の応力(引張が正)。上の縁は圧縮、下の縁は引張(曲げが正のとき)
      const yr = y / (HB / 2);
      const r = p.mom ? p.mom(u) : lamShow * mom(u); // その断面の曲げ ÷ 降伏の曲げ
      let s = -r * yr;
      c.copy(STEEL);
      if (p.color > 0) {
        const k = Math.min(1, Math.abs(s));
        c.lerp(s >= 0 ? TENS : COMP, k * p.color);
        if (p.plastic) {
          // 縁から降伏が広がる(長方形の断面の式: 弾性の芯の割合 ξ = √(3 − 2r))。たわみが進むと真ん中は全断面が降伏(塑性ヒンジ)
          const xi = Math.sqrt(Math.max(0, 3 - 2 * Math.abs(r)));
          const hingeHere = hinge > 0.25 && Math.abs(u - 0.5) < 0.035;
          if ((Math.abs(r) > 1 && Math.abs(yr) > xi) || hingeHere) c.copy(RED);
          s = 0;
        }
        if (p.over && Math.abs(r * yr) > 1) c.copy(RED);
      }
      col.setXYZ(i, c.r, c.g, c.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.beam.geometry.computeVertexNormals();
    // 網目
    this.lines.visible = p.mesh > 0.01;
    if (this.lines.visible) {
      fade(this.lines, p.mesh);
      const lp = this.lines.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < this.lineBase.length / 2; k++) {
        const u = this.lineBase[k * 2];
        const w = this.lineBase[k * 2 + 1];
        lp.setXYZ(k, (u - 0.5) * LB, Y0 - HB / 2 + w * HB - this.v(u), DB / 2 + 0.004);
      }
      lp.needsUpdate = true;
    }
    this.nodes.visible = p.nodes > 0.01;
    if (this.nodes.visible) {
      fade(this.nodes, p.nodes);
      const m4 = new THREE.Matrix4();
      let n = 0;
      for (let i = 0; i <= NX; i++)
        for (let j = 0; j <= NY; j++) {
          const u = i / NX;
          this.nodes.setMatrixAt(n++, m4.makeTranslation((u - 0.5) * LB, Y0 - HB / 2 + (j / NY) * HB - this.v(u), DB / 2 + 0.01));
        }
      this.nodes.instanceMatrix.needsUpdate = true;
    }
    this.pins.visible = p.sup === 'pin';
    this.walls.visible = p.sup === 'fix';
    // 固定の途中(回転ばね)は、壁を半透明にして硬さを見せる
    fade(this.walls, p.sup === 'fix' ? 0.25 + 0.75 * (p.fixK ?? 1) : 1);
    this.walls.visible = p.sup === 'fix';
    // 荷重(真ん中の上面に先を付ける)
    const pad = p.pad ?? 0;
    this.load.visible = p.load && pad < 0.5;
    const top = Y0 + HB / 2 - this.v(0.5) + 0.03;
    const len = 0.55 + 0.35 * Math.min(2, lamShow);
    if (this.load.visible) setArrow(this.load, 0, top + len, -len);
    // 台座の幅(絵で 0.6)に分けた荷重
    this.pads.forEach((a, i) => {
      a.visible = p.load && pad >= 0.5;
      if (!a.visible) return;
      const x = -0.3 + 0.15 * i;
      const tp = Y0 + HB / 2 - this.v(x / LB + 0.5) + 0.03;
      setArrow(a, x, tp + 0.55, -0.55);
    });
    // 既設の重さ(一様な荷重): 桁の上に細い灰色の矢印を並べる
    const dv = p.dist ?? 0;
    this.dists.forEach((a, i) => {
      a.visible = dv > 0.05;
      if (!a.visible) return;
      const u = 0.04 + (0.92 * i) / (this.dists.length - 1);
      const tp = Y0 + HB / 2 - this.v(u) + 0.03;
      setArrow(a, (u - 0.5) * LB, tp + 0.38 * dv, -0.38 * dv);
    });
    const hv = p.hot ?? 0;
    this.hotDot.visible = hv > 0.02;
    (this.hotDot.material as THREE.MeshBasicMaterial).opacity = hv;
    this.hotDot.position.set(0, Y0 + HB / 2 - this.v(0.5) - 0.02, DB / 2 + 0.03);
    // 反力(両端の下から上向き。ピンの下)
    const rv = p.react ?? 0;
    this.react.forEach((a, i) => {
      a.visible = rv > 0.02 && p.sup === 'pin';
      if (a.visible) setArrow(a, (i ? 1 : -1) * (LB / 2 - 0.12), Y0 - HB / 2 - 0.32 - 0.6 * rv, 0.55 * rv);
    });
  }
}

export class Ch00Show extends ShowBase {
  info = { phase: -1, step: -1, mid: 1 };
  private main = new Girder();
  private sub = new Girder();
  private g = new Graph(2.1, 1.35);
  private gDots = [C.load, C.red].map((c) => new THREE.Mesh(new THREE.SphereGeometry(0.05, 14, 10), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5 })));
  private tags = [0, 1, 2, 3, 4, 5].map(() => tag('', C.mark, 0.42));
  private flags = [0, 1, 2, 3].map(() => tag('', C.mark, 0.42));
  private pins = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.6 })));
  private dim: THREE.Line;
  private yTag: THREE.Sprite;
  private links: THREE.Line[] = [];

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.35);
    // 弾塑性の線(模式図)と、線形の線。横 = たわみ(0〜2.4)、縦 = 荷重(0〜2.4)
    const N = 60;
    const lin: [number, number][] = [];
    const ep: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const d = (2.4 * i) / N;
      lin.push([d / 2.4, d / 2.4]);
      ep.push([d / 2.4, epLoad(d) / 2.4]);
    }
    // 座屈がある場合(模式図): 降伏の手前で頂上を迎えて下がる
    const buck = path([0, 0], [0.27, 0.27], [0.32, 0.29], [0.5, 0.21], [0.8, 0.16]);
    this.g.setCurves('c0', [
      { pts: lin, color: C.load },
      { pts: ep, color: C.red },
      { pts: buck, color: '#7c3aed', dashed: true },
    ]);
    for (const d of this.gDots) this.g.group.add(d);
    // 縁が降伏する荷重(1)の点線
    const yl = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, this.g.h / 2.4, 0.01), new THREE.Vector3(this.g.w, this.g.h / 2.4, 0.01)]),
      new THREE.LineDashedMaterial({ color: '#94a3b8', dashSize: 0.05, gapSize: 0.035 }),
    );
    yl.computeLineDistances();
    this.g.group.add(yl);
    this.yTag = tag('縁が降伏', '#64748b', 0.3);
    this.g.group.add(this.yTag);
    // 旗と印をつなぐ線
    for (let i = 0; i < 4; i++) {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: '#f59e0b' }));
      l.frustumCulled = false;
      this.links.push(l);
      this.scene.add(l);
    }
    this.dim = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]), new THREE.LineBasicMaterial({ color: C.mark }));
    this.dim.frustumCulled = false;
    this.scene.add(this.main.group, this.sub.group, this.g.group, ...this.tags, ...this.flags, ...this.pins, this.dim);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
    this.info.step = -1;
  }

  private say(i: number, on: boolean, text: string, color: string, x: number, y: number, z = 0, size = 0.4) {
    const t = this.tags[i];
    t.visible = on;
    if (!on) return;
    retag(t, text, color, size);
    t.position.set(x, y, z);
  }

  protected tick() {
    for (const o of [this.sub.group, this.g.group, ...this.tags, ...this.flags, ...this.pins, this.dim, ...this.links]) o.visible = false;
    this.main.group.visible = true;
    this.main.group.position.set(0, 0, 0);
    this.main.group.scale.setScalar(1);
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickWhat(this.cyc(30), narrow);
    else if (s === 1) this.tickModel(this.cyc(32), narrow);
    else if (s === 2) this.tickReal(this.cyc(34), narrow);
    else if (s === 3) this.tickFlow(this.cyc(40), narrow);
    else this.tickReview(this.cyc(32), narrow);
  }

  private lookMain(narrow: boolean) {
    if (narrow) this.look(0, 1.0, 2.9, 2.3, 12, 12);
    else this.look(0, 1.05, 2.95, 1.5, 12, 12);
  }

  /** 0 FEM で分かること */
  private tickWhat(t: number, narrow: boolean) {
    const mesh = ramp(t, 8, 10);
    const solve = ramp(t, 13, 17);
    this.main.pose({ lam: solve, sup: 'pin', color: solve, mesh, nodes: mesh * (1 - solve), load: t > 4, react: 0 });
    this.say(0, t < 8, '実物: 両端で支えた桁(例)', '#1f2a44', 0, 1.95, 0, 0.42);
    this.say(1, t >= 8 && t < 13, '小さな要素に区切り、角(節点)でつなぐ', C.mark, 0, 1.95, 0, 0.4);
    this.say(2, t >= 17, narrow ? '色 = 応力(どこが、どれだけきついか)' : '色 = 応力: どこが、どれだけきついか', '#c2410c', 0.2, 0.15, 0.4, 0.38);
    this.say(3, t >= 19, 'たわみ: どれだけ動くか', C.mark, -1.25, Y0 - HB / 2 - this.main.v(0.5) - 0.35, 0.3, 0.38);
    this.say(4, t > 4 && t < 17, '荷重', C.load, 0.45, 2.4, 0, 0.42);
    this.info.phase = t < 8 ? 0 : t < 13 ? 1 : t < 22 ? 2 : 3;
    this.caption =
      t < 4
        ? '解析の相手は、実物の構造物。ここでは両端で支えた桁を例にする'
        : t < 8
          ? '知りたいのは、荷重がかかったとき「どこが・どれだけ」きつくなり、どれだけ動くか'
          : t < 13
            ? 'FEM は、形を小さな要素に区切り、角の節点でつなぐ。節点の動きを計算で求める'
            : t < 22
              ? '解くと、各所の応力(色)とたわみが出る。上は縮み(青)、下は伸びる(オレンジ)'
              : 'ソフトが出すのは数と色。限界の値と比べて「大丈夫か」を判断するのは人';
    this.lookMain(narrow);
  }

  /** 1 答えは模型の答え */
  private tickModel(t: number, narrow: boolean) {
    // 0〜14 仮定の札が順に出る → 14〜26 支えをピン → 固定 → 26〜 戻す
    const fk = ramp(t, 15, 21) * (1 - ramp(t, 29, 31));
    const fixed = fk > 0.001;
    this.main.pose({ lam: 1, sup: fixed ? 'fix' : 'pin', fixK: fk, color: 1, mesh: 0.6, nodes: 0, load: true });
    const em = fixed ? endMoments(alphaF(fk), alphaF(fk)) : { mL: 0, mR: 0 };
    const mid = deflAt(0.5, em.mL, em.mR) * 48;
    this.info.mid = mid;
    const lbl: [number, string, number, number][] = [
      [1.5, '形と要素: どこまで細かく、何で表すか', 0, 2.55],
      [4, '荷重: どこに、何を、どれだけ', 1.4, 2.0],
      [6.5, fixed ? '支え: 固定(回らない)' : '支え: ピン(回れる)', -1.9, 0.05],
      [9, '材料: 硬さ・強さ', 1.6, 0.05],
    ];
    lbl.forEach(([t0, txt, x, y], i) => this.say(i, t >= t0 && (i !== 0 || t < 14), txt, i === 2 ? C.red : C.mark, x, y, 0.3, 0.36));
    this.say(4, t >= 15, `真ん中のたわみ ${mid.toFixed(2)}(ピンを 1)`, '#1f2a44', 0, Y0 - HB / 2 - this.main.v(0.5) - 0.38, 0.3, 0.4);
    this.info.phase = t < 14 ? 0 : t < 26 ? 1 : 2;
    this.caption =
      t < 14
        ? 'FEM が解くのは実物ではなく「模型」。形と要素・荷重・支え・材料は、どれも人が決めた仮定'
        : t < 26
          ? '同じ桁で、支えの仮定だけを「ピン」から「固定」に変える。真ん中のたわみは 4 分の 1 に'
          : '答えの確からしさは、仮定の確からしさで決まる。どちらが実物に近いかは、図面と現地で確かめる';
    this.lookMain(narrow);
  }

  /** 2 どこまで現実を入れるか */
  private tickReal(t: number, narrow: boolean) {
    // 上 = 線形、下 = 弾塑性。どちらも桁を小さくして左に。右に荷重-たわみの線
    const d = 2.4 * ramp(t, 2, 18);
    const k = 0.5;
    const xL = -1.75;
    this.main.group.scale.setScalar(k);
    this.main.group.position.set(xL, 0.95, 0);
    this.sub.group.visible = true;
    this.sub.group.scale.setScalar(k);
    this.sub.group.position.set(xL, -0.15, 0);
    this.main.pose({ lam: d, sup: 'pin', color: 1, mesh: 0, nodes: 0, load: true });
    this.sub.pose({ lam: 0, sup: 'pin', color: 1, mesh: 0, nodes: 0, load: true, plastic: { delta: d } });
    this.g.group.visible = true;
    this.g.group.position.set(0.35, -0.15, 0);
    this.g.draw(0, d / 2.4);
    this.g.draw(1, d / 2.4);
    this.g.draw(2, ramp(t, 22, 26));
    this.g.dot.visible = false;
    this.gDots[0].position.set((d / 2.4) * this.g.w, (d / 2.4) * this.g.h, 0.03);
    this.gDots[1].position.set((d / 2.4) * this.g.w, (epLoad(d) / 2.4) * this.g.h, 0.03);
    this.yTag.position.set(this.g.w + 0.3, this.g.h / 2.4, 0);
    retag(this.g.xl, 'たわみ', '#55637b', 0.34);
    retag(this.g.yl, '荷重', '#55637b', 0.34);
    const lamL = d;
    this.say(0, true, `線形: 荷重 ${Math.round(lamL * 100)}%`, C.load, xL, 0.95 + 1.15 * k + 0.25, 0, 0.36);
    this.say(1, true, d > 1.2 && !narrow ? '弾塑性: 降伏が広がり、頭打ち' : '弾塑性', C.red, xL, -0.15 + 1.15 * k + 0.25, 0, 0.36);
    this.say(2, d > 1.6, narrow ? '線形: まだ持つ(現実にない)' : '線形は「まだ持つ」と答える(現実にはない値)', C.load, 1.4, 1.45, 0, 0.32);
    this.say(3, t > 23, narrow ? '座屈: もっと手前で下がる' : '座屈があると、もっと手前で下がる', '#7c3aed', 1.4, 0.05, 0, 0.32);
    this.info.phase = t < 10 ? 0 : t < 21 ? 1 : t < 27 ? 2 : 3;
    this.caption =
      t < 10
        ? '同じ桁を、上は線形(硬さ一定)、下は弾塑性(降伏する)の模型で押す。ここまでは同じ答え'
        : t < 21
          ? '降伏の後、線形はまっすぐ増え続け、弾塑性は頭打ちになる。線形の答えは、限界を超えた所では現実にない値'
          : t < 27
            ? '座屈・接触・揺れなど、入れなかった現象は答えに出てこない'
            : '解析の名前(「弾塑性大変形解析」など)は、どこまで現実を入れたかの記録。名前から入れた物・入れなかった物を読む';
    if (narrow) this.look(0, 0.45, 3.7, 2.0, 6, 6);
    else this.look(0, 0.5, 3.4, 1.65, 6, 6);
  }

  /** 3 解析1本の流れ: 同じ桁に、段階ごとの物を重ねる */
  private tickFlow(t: number, narrow: boolean) {
    const step = Math.min(5, Math.floor(Math.max(0, t - 1) / 6.3));
    const on = (k: number) => step >= k;
    // ④ 解く: 荷重を段々に上げる(0.25 刻み)
    const lam = step < 3 ? (on(2) ? 1.08 : on(1) ? 0.7 : 0) : step === 3 ? Math.min(1.08, 0.27 * (1 + Math.floor((t - 1 - 6.3 * 3) / 1.2))) : 1.08;
    this.main.pose({
      lam,
      sup: on(1) ? 'pin' : 'none',
      color: on(1) ? 1 : 0,
      mesh: 1,
      nodes: step === 0 ? 1 : 0,
      load: on(1),
      react: on(4) ? 1 : 0,
      plastic: on(2) ? { delta: lam } : undefined,
    });
    const T: [string, string][] = [
      ['① 仕組み: 要素に区切り、節点の動きを解く', C.mark],
      ['② 模型: 支え・荷重・要素の細かさを決める', C.mark],
      ['③ 現実: 降伏など、どこまで入れるか決める', C.red],
      ['④ 解く: 荷重を刻んで、釣り合いを求める', '#0369a1'],
      ['⑤ 読む・照らす: 反力の合計 = 荷重、限界と比べる', '#1f2a44'],
      ['⑥ 確かめる: 検証・妥当性確認・感度', '#15803d'],
    ];
    this.say(0, true, T[step][0], T[step][1], 0, 2.6, 0, narrow ? 0.34 : 0.4);
    this.say(1, step === 4, '反力 0.5P + 0.5P = P ✓', C.react, 0, -0.15, 0.3, 0.36);
    this.say(2, step === 5, '手計算と合う ✓  細かさで変わらない ✓  仮定を振っても結論が同じ ✓', '#15803d', 0, -0.15, 0.3, narrow ? 0.28 : 0.32);
    this.info.step = step;
    this.info.phase = step;
    this.caption = [
      '解析1本は、6つの段階でできている。まず FEM の仕組み(1・2章)',
      '実物を模型にする: 次元・要素・支え・荷重・メッシュ(3〜6章)',
      'どこまで現実を入れるか: 材料・形・接触の非線形、既設の状態(7〜9・12章)',
      'どう解くか: 荷重の刻み方と収束、静的か動的か(10・11章)',
      '答えを読み、壊れ方と限界に照らす(13・14章)',
      '正しく解いたか・目的に合うかを確かめ、発注と確認につなげる(15章)',
    ][step];
    this.lookMain(narrow);
  }

  /** 4 レビューで聞く4つの問い */
  private tickReview(t: number, narrow: boolean) {
    this.main.pose({ lam: 1, sup: 'pin', color: 1, mesh: 0.5, nodes: 0, load: true, react: 1 });
    const q = Math.min(3, Math.floor(Math.max(0, t - 1) / 6));
    // 旗の位置(x, y)と、印の位置(x, y, z)。旗と印は線でつなぐ
    const bot = Y0 - HB / 2 - this.main.v(0.5);
    const spots: [number, number, number, number, number][] = narrow
      ? [
          [0, 2.75, 0, 2.15, 0],
          [-1.6, -0.55, -2.38, 0.55, 0],
          [1.6, -0.55, 2.38, 0.0, 0],
          [0, -1.05, 0.35, bot + 0.05, DB / 2],
        ]
      : [
          [-1.5, 2.55, 0, 2.15, 0],
          [-2.4, -0.4, -2.38, 0.55, 0],
          [2.4, -0.4, 2.38, 0.0, 0],
          [1.7, 2.1, 0.35, bot + 0.05, DB / 2],
        ];
    const names = ['問1 目的: 何を確かめる解析か', '問2 模型: 実物を表しているか', '問3 確かめ: 正しく解けているか', '問4 使い方: どの値を何と比べたか'];
    spots.forEach(([fx, fy, px, py, pz], i) => {
      const lit = i <= q;
      const f = this.flags[i];
      f.visible = lit;
      const short = names[i].split(':')[0];
      retag(f, narrow && i !== q ? short : names[i], i === q ? C.red : C.mark, narrow ? 0.3 : 0.36);
      f.position.set(fx, fy, 0.35);
      const p = this.pins[i];
      p.visible = lit;
      p.position.set(px, py, pz + 0.05);
      const l = this.links[i];
      l.visible = lit;
      const lp = l.geometry.attributes.position as THREE.BufferAttribute;
      lp.setXYZ(0, fx, fy + (fy > py ? -0.12 : 0.12), 0.35);
      lp.setXYZ(1, px, py, pz + 0.05);
      lp.needsUpdate = true;
    });
    this.info.phase = q;
    this.caption = [
      '問1: 何を確かめる解析か。どの壊れ方を、どの限界で判断するのか(1・13章)',
      '問2: 模型は実物を表しているか。形・支え・荷重・材料、どこまで現実を入れたか(3〜9・11・12章)',
      '問3: 正しく解けているか。反力の合計・メッシュの細かさ・収束・手計算との比べ(6・10・15章)',
      '問4: 答えを正しく使っているか。どの値を、何と比べて判断したか(13・14章)',
    ][q];
    this.lookMain(narrow);
  }
}
