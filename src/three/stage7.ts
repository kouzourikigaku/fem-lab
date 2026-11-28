import * as THREE from 'three';
import { beamMoment, beamShape, cornerPeak } from '../physics/check.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, retag, tag } from './parts.ts';
import { PY, PlateView, SectionBars } from './stage1.ts';

/**
 * 映像9「答えを疑う」。
 *  0 メッシュで値が変わる(穴の縁: 本物の FEM、細かくすると落ち着く)→ 1 特異点(入り隅の角: 細かくするほど増え続ける)
 *  → 2 支え方(両端ピンと両端固定でたわみ 4 倍)→ 3 荷重のかけ方(点で押すと特異点)→ 4 手計算で確かめる → 5 実験室
 * 穴の板の色と値は計算値。角の板・点の荷重の色と柱の高さは、理論の増え方に合わせた模式図。梁のたわみは誇張。
 */

const SEQ = [2, 3, 4, 6, 8, 12, 16];

/** L字の板(模式図)。角に近いほど細かい線と、角の応力の柱 */
class LPlate {
  group = new THREE.Group();
  private lines: THREE.LineSegments;
  private spike: THREE.Mesh;
  private glow: THREE.Mesh;
  peakTag = tag('', C.red, 0.6);
  constructor() {
    const sh = new THREE.Shape();
    sh.moveTo(-2, -1.4);
    sh.lineTo(2, -1.4);
    sh.lineTo(2, 0);
    sh.lineTo(0, 0);
    sh.lineTo(0, 1.4);
    sh.lineTo(-2, 1.4);
    sh.lineTo(-2, -1.4);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, PY - 0.05, 0);
    const plate = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#c4cede', metalness: 0.35, roughness: 0.5 }));
    this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.5 }));
    this.spike = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.4 }));
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.5, toneMapped: false }));
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.position.set(0, PY + 0.06, 0);
    this.group.add(plate, this.lines, this.spike, this.glow, this.peakTag);
  }
  /** m: 細かさ。角の近くほど細かく分けた線(模式図) */
  private m = 0;
  setMesh(m: number) {
    if (m === this.m) return;
    this.m = m;
    const pts: number[] = [];
    const y = PY + 0.06;
    const n = m * 2;
    const grid = (x0: number, x1: number, z0: number, z1: number) => {
      for (let i = 0; i <= n; i++) {
        const t = (i / n) ** 1.6;
        const x = x0 + (x1 - x0) * t;
        pts.push(x, y, z0, x, y, z1);
        const z = z0 + (z1 - z0) * t;
        pts.push(x0, y, z, x1, y, z);
      }
    };
    // 角 (0, 0) から外へ細かく → 粗く
    grid(0, 2, 0, 1.4);
    grid(0, -2, 0, 1.4);
    grid(0, -2, 0, -1.4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    this.lines.geometry.dispose();
    this.lines.geometry = geo;
    const h = 0.45 * cornerPeak(m);
    this.spike.scale.y = h;
    this.spike.position.set(0, PY + 0.05 + h / 2, 0);
    this.glow.scale.setScalar(0.12 + 0.3 / Math.sqrt(m));
    retag(this.peakTag, `角: ${cornerPeak(m).toFixed(2)}`, C.red, 0.6);
    this.peakTag.position.set(0.5, PY + 0.25 + h, 0);
  }
}

/** 梁(線)と支え・荷重・曲げモーメント図 */
class SimpleBeam {
  group = new THREE.Group();
  private tubeMesh: THREE.Mesh;
  private md: THREE.Mesh;
  private load = arrow(C.load);
  private reacts = [arrow(C.react), arrow(C.react)];
  label = tag('', C.mark, 0.6);
  deflTag = tag('', C.mark, 0.55);
  constructor(public support: 'pin' | 'fix') {
    this.tubeMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.45, roughness: 0.45 }));
    const m = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 });
    for (const x of [-2, 2]) {
      if (support === 'pin') {
        const tri = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.2, 0.28, 3), m);
        tri.position.set(x, -0.2, 0);
        this.group.add(tri);
      } else {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.9, 0.7), m);
        wall.position.set(x + Math.sign(x) * 0.1, 0, 0);
        this.group.add(wall);
      }
    }
    this.md = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#fdba74', transparent: true, opacity: 0.6, side: THREE.DoubleSide, toneMapped: false }));
    this.load.scale.set(1.2, 1, 1.2);
    this.group.add(this.tubeMesh, this.md, this.load, ...this.reacts, this.label, this.deflTag);
  }
  /** d: 両端ピンの真ん中のたわみ(絵)、md: 曲げモーメント図の深さ、P: 荷重の矢印、R: 反力の矢印 */
  update(d: number, md: number, P: number, R: number) {
    const pts = Array.from({ length: 41 }, (_, i) => new THREE.Vector3(-2 + (4 * i) / 40, -d * beamShape(this.support, i / 40), 0));
    this.tubeMesh.geometry.dispose();
    this.tubeMesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.06, 8);
    const v: number[] = [];
    for (let i = 0; i < 40; i++) {
      for (const k of [i, i + 1]) {
        const x = -2 + (4 * k) / 40;
        v.push(x, -1.15, 0, x, -1.15 - md * beamMoment(this.support, k / 40), 0);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v), 3));
    const ix: number[] = [];
    for (let i = 0; i < 40; i++) {
      const b = i * 4;
      ix.push(b, b + 1, b + 3, b, b + 3, b + 2);
    }
    geo.setIndex(ix);
    this.md.geometry.dispose();
    this.md.geometry = geo;
    this.md.visible = md > 0.01;
    setArrow(this.load, 0, 0.15 + 0.9 * P, -0.9 * P);
    this.load.visible = P > 0.02;
    this.reacts.forEach((r, i) => {
      setArrow(r, i === 0 ? -2 : 2, -1.15, 0.45 * R);
      r.visible = R > 0.02;
    });
    this.deflTag.position.set(0.6, -d * beamShape(this.support, 0.5) - 0.35, 0.3);
  }
}

export interface Lab7 {
  m: number;
  which: 'hole' | 'corner';
}

export class Stage7Show extends ShowBase {
  plate = new PlateView();
  bars = new SectionBars();
  private lp = new LPlate();
  private beams = [new SimpleBeam('pin'), new SimpleBeam('fix')];
  private pointG = new THREE.Group();
  private pointSpike: THREE.Mesh;
  private patchSpike: THREE.Mesh;
  private pointArrows: THREE.Group[] = [];
  private pointTags = [tag('点で押す', C.load, 0.55), tag('幅で押す', C.load, 0.55)];
  private builtM = 0;
  info = { phase: -1, m: 0, step: 0 };
  lab: Lab7 = { m: 8, which: 'hole' };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-2.6);
    this.scene.add(this.plate.group, this.bars.group, this.lp.group);
    this.beams.forEach((b, i) => {
      b.group.position.set(0, i === 0 ? 2.6 : -0.6, 0);
      this.scene.add(b.group);
    });
    // 荷重のかけ方(模式図): 板の上に、点の荷重と幅の荷重
    const pm = new THREE.Mesh(new THREE.BoxGeometry(5, 0.12, 2.2), new THREE.MeshStandardMaterial({ color: '#c4cede', metalness: 0.35, roughness: 0.5 }));
    this.pointSpike = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.4 }));
    this.patchSpike = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1, 0.5), new THREE.MeshStandardMaterial({ color: C.tens, emissive: C.tens, emissiveIntensity: 0.35, transparent: true, opacity: 0.85 }));
    this.pointG.add(pm, this.pointSpike, this.patchSpike, ...this.pointTags);
    for (let i = 0; i < 6; i++) {
      const a = arrow(C.load);
      a.scale.set(i === 0 ? 1.2 : 0.7, 1, i === 0 ? 1.2 : 0.7);
      this.pointArrows.push(a);
      this.pointG.add(a);
    }
    this.scene.add(this.pointG);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  private buildPlate(m: number) {
    if (m === this.builtM) return;
    this.builtM = m;
    this.plate.build(m, 0.2);
    this.bars.build(this.plate);
  }

  private hide() {
    for (const o of [this.plate.group, this.bars.group, this.lp.group, this.pointG, ...this.beams.map((b) => b.group)]) o.visible = false;
  }

  /** 見せる場面 → 中の場面(2「支え方」は映像8「境界条件」へ移した) */
  map = [0, 1, 3, 4, 5];

  protected tick() {
    const s = this.map[this.sceneIndex] ?? 5;
    const c = this.clock;
    this.hide();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickMesh(this.cyc(24, c), narrow);
    else if (s === 1) this.tickCorner(this.cyc(24, c), narrow);
    else if (s === 2) this.tickSupport(this.cyc(22, c), narrow);
    else if (s === 3) this.tickPoint(this.cyc(20, c), narrow);
    else if (s === 4) this.tickHand(this.cyc(22, c), narrow);
    else this.tickLab(narrow);
  }

  private lookPlate(narrow: boolean) {
    if (narrow) this.look(-0.3, 0.8, 3.2, 2.2, 44, 32);
    else this.look(-0.2, 0.8, 3.4, 1.9, 44, 32);
  }

  // 0 メッシュで値が変わる(穴の縁)
  private tickMesh(t: number, narrow: boolean) {
    const k = Math.min(SEQ.length - 1, Math.floor(ramp(t, 1, 19) * SEQ.length));
    const m = SEQ[k];
    this.buildPlate(m);
    this.plate.group.visible = this.bars.group.visible = true;
    Object.assign(this.plate.st, { def: 0, lx: 1, ly: 0, color: 1, lines: 1, linesReveal: 1, nodes: 0, nodesReveal: 1 });
    this.plate.apply();
    this.bars.update(1, 0, 1, this.plate, `穴の縁: ${this.plate.rx.peak.toFixed(2)}`);
    this.info.phase = t < 19 ? 0 : 1;
    this.info.m = m;
    this.caption = t < 19 ? `要素を細かくしていく(細かさ ${m})` : '穴の縁の値は、細かくすると落ち着く(収束)';
    this.lookPlate(narrow);
  }

  // 1 特異点(入り隅の角)
  private tickCorner(t: number, narrow: boolean) {
    const k = Math.min(SEQ.length - 1, Math.floor(ramp(t, 1, 19) * SEQ.length));
    const m = SEQ[k];
    this.lp.group.visible = true;
    this.lp.setMesh(m);
    this.info.phase = t < 19 ? 0 : 1;
    this.info.m = m;
    this.caption = t < 19 ? '内側に折れた角は、細かくするほど値が増える' : '落ち着かない(特異点)。この値は、そのまま許容値と比べない';
    this.lookCorner(narrow);
  }

  private lookCorner(narrow: boolean) {
    if (narrow) this.look(-0.3, 0.9, 2.6, 2.2, 24, 58);
    else this.look(-0.3, 0.9, 2.7, 1.8, 24, 58);
  }

  // 2 支え方
  private tickSupport(t: number, narrow: boolean) {
    const P = ramp(t, 1, 3);
    const d = 0.9 * ramp(t, 3, 6);
    const md = 0.6 * ramp(t, 9, 11);
    this.beams.forEach((b, i) => {
      b.group.visible = true;
      b.group.position.y = i === 0 ? 2.6 : -0.6;
      b.update(d, md, P, 0);
      retag(b.label, i === 0 ? '両端ピン' : '両端固定', C.mark, 0.6);
      b.label.position.set(2.6, 0.55, 0);
      retag(b.deflTag, i === 0 ? 'たわみ 1' : 'たわみ 1/4', C.mark, 0.55);
      b.deflTag.visible = d > 0.5;
    });
    this.info.phase = t < 9 ? 0 : 1;
    this.caption = t < 9 ? '同じ梁・同じ荷重。支え方だけを変えると、たわみは 4 倍違う' : '曲げの分布も変わる。支えの入れ方で、答えは大きく変わる';
    if (narrow) this.look(0.3, 0.55, 2.9, 3.4, 4, 8);
    else this.look(-0.3, 0.6, 3.6, 3.4, 4, 8);
  }

  // 3 荷重のかけ方
  private tickPoint(t: number, narrow: boolean) {
    this.pointG.visible = true;
    this.pointG.position.y = 0;
    const m = SEQ[Math.min(SEQ.length - 1, Math.floor(ramp(t, 2, 16) * SEQ.length))];
    const hp = 0.35 * cornerPeak(m) * 1.4;
    this.pointSpike.scale.y = hp;
    this.pointSpike.position.set(-1.2, 0.06 + hp / 2, 0);
    this.patchSpike.scale.y = 0.6;
    this.patchSpike.position.set(1.3, 0.06 + 0.3, 0);
    setArrow(this.pointArrows[0], -1.2, 1.9 + hp, -1.0, -0.5);
    for (let i = 1; i < 6; i++) setArrow(this.pointArrows[i], 1.0 + (i - 1) * 0.15, 1.6, -0.6, -0.5);
    this.pointTags[0].position.set(-0.3, 1.5 + hp, -0.5);
    this.pointTags[1].position.set(1.3, 2.0, -0.5);
    this.info.phase = t < 16 ? 0 : 1;
    this.info.m = m;
    this.caption = t < 16 ? '1点に集めた荷重の下も、細かくするほど値が増える' : '実際の当たる幅に広げてかける。読むのは少し離れた所の値';
    if (narrow) this.look(0, 0.8, 3.0, 1.9, 20, 22);
    else this.look(-0.15, 0.8, 3.2, 1.6, 20, 22);
  }

  // 4 手計算で確かめる
  private tickHand(t: number, narrow: boolean) {
    const b = this.beams[0];
    b.group.visible = true;
    b.group.position.y = 0;
    b.update(0.9, 0, 1, ramp(t, 3, 5));
    retag(b.label, '両端ピンの梁', C.mark, 0.6);
    retag(b.deflTag, 'たわみ = PL³/48EI と比べる', C.mark, 0.55);
    b.deflTag.visible = t > 10;
    this.info.phase = t < 10 ? 0 : t < 16 ? 1 : 2;
    this.caption = t < 10 ? '反力の合計は、荷重の合計と同じか' : t < 16 ? '単純な所は、梁の式などの手計算と桁が合うか' : '合わなければ、入力(単位・支え・荷重)から疑う';
    if (narrow) this.look(0, 0, 3.4, 2.0, 6, 8);
    else this.look(-0.2, 0, 3.5, 1.7, 6, 8);
  }

  // 5 実験室
  private tickLab(narrow: boolean) {
    this.info.phase = -1;
    this.caption = '';
    if (this.lab.which === 'corner') {
      this.lp.group.visible = true;
      this.lp.setMesh(this.lab.m);
      this.lookCorner(narrow);
      return;
    }
    this.buildPlate(this.lab.m);
    this.plate.group.visible = this.bars.group.visible = true;
    Object.assign(this.plate.st, { def: 0, lx: 1, ly: 0, color: 1, lines: 1, linesReveal: 1, nodes: 0, nodesReveal: 1 });
    this.plate.apply();
    this.bars.update(1, 0, 1, this.plate, `穴の縁: ${this.plate.rx.peak.toFixed(2)}`);
    this.lookPlate(narrow);
  }
}
