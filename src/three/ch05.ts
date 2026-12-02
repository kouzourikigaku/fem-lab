import * as THREE from 'three';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 05章の新しい場面(どれも模式図。変形は誇張)。
 * 0: 強制変位 — 2 径間の連続梁の真ん中の支点が沈む。不静定なので曲げが生じる(静定の単純梁なら生じない)
 * 1: 荷重の組合せと順序 — 自重 → 外力。線形なら順序によらない、非線形・施工の段階では順序で変わる
 * 2: 初期状態 — 柱の初期の曲がりと、溶接の残留応力(模式図)
 */

const STEEL = '#b4bfd0';
const SPAN = 2.2;

class Beam {
  mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(len: number, color = STEEL) {
    const g = new THREE.BoxGeometry(len, 0.14, 0.3, 80, 1, 1);
    this.base = Float32Array.from(g.attributes.position.array as Float32Array);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.55, transparent: true }));
    this.mesh.frustumCulled = false;
  }
  /** v(x): 下向きのたわみ(x は梁の中心からの位置) */
  set(v: (x: number) => number) {
    const p = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, this.base[i * 3 + 1] - v(this.base[i * 3]));
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

function support(color = '#6f7d94') {
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 3), new THREE.MeshStandardMaterial({ color, metalness: 0.3, roughness: 0.6 }));
  return m;
}

export class Ch05Show extends ShowBase {
  info = { phase: -1 };
  private cont = new Beam(2 * SPAN);
  private sups = [support(), support(), support()];
  private momentTag = tag('', C.red, 0.42);
  private tags = [tag('', C.mark, 0.42), tag('', C.mark, 0.42), tag('', C.red, 0.42)];
  // 1: 組合せ
  private stackG = new THREE.Group();
  private blocks: THREE.Mesh[] = [];
  private stepTags = [tag('', '#1f2a44', 0.42), tag('', '#1f2a44', 0.42), tag('', '#1f2a44', 0.42)];
  // 2: 初期状態
  private col: THREE.Mesh;
  private colBase: Float32Array;
  private straight: THREE.Line;
  private resid = new THREE.Group();
  private arrows = [arrow(C.load)];

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.75);
    this.scene.add(this.cont.mesh, ...this.sups, this.momentTag, ...this.tags);
    // 組合せ: 荷重の箱を積む(模式図)
    const cols = ['#94a3b8', '#f59e0b', '#0ea5e9'];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.32, 0.6), new THREE.MeshStandardMaterial({ color: cols[i], transparent: true, opacity: 0.85 }));
      this.blocks.push(b);
      this.stackG.add(b);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.8), new THREE.MeshStandardMaterial({ color: STEEL }));
    floor.position.y = 0;
    this.stackG.add(floor);
    this.scene.add(this.stackG, ...this.stepTags);
    // 柱
    const g = new THREE.BoxGeometry(0.18, 2.6, 0.18, 1, 40, 1);
    g.translate(0, 1.3, 0);
    this.colBase = Float32Array.from(g.attributes.position.array as Float32Array);
    this.col = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.3, roughness: 0.55, transparent: true }));
    this.col.frustumCulled = false;
    const sm = new THREE.LineDashedMaterial({ color: '#64748b', dashSize: 0.06, gapSize: 0.04 });
    this.straight = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.12), new THREE.Vector3(0, 2.6, 0.12)]), sm);
    this.straight.computeLineDistances();
    // 残留応力(断面の帯: 縁は圧縮=青、真ん中は引張=赤。模式図)
    const parts: [number, string][] = [
      [-0.075, '#1d4ed8'],
      [0, '#ea580c'],
      [0.075, '#1d4ed8'],
    ];
    for (const [x, c] of parts) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.6, 0.2), new THREE.MeshBasicMaterial({ color: c, transparent: true, toneMapped: false }));
      m.position.set(x + 0.9, 1.3, 0);
      this.resid.add(m);
    }
    this.scene.add(this.col, this.straight, this.resid, ...this.arrows);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.cont.mesh, ...this.sups, this.momentTag, ...this.tags, this.stackG, ...this.stepTags, this.col, this.straight, this.resid, ...this.arrows]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickSettle(this.cyc(20), narrow);
    else if (s === 1) this.tickOrder(this.cyc(24), narrow);
    else this.tickInit(this.cyc(18), narrow);
  }

  /** 真ん中の支点が沈む(2 径間の連続梁) */
  private tickSettle(t: number, narrow: boolean) {
    const d = 0.28 * ramp(t, 2, 6);
    this.cont.mesh.visible = true;
    // 支点の沈下 d のときの変形: 両端は 0、真ん中が d。各径間は 3次曲線(端で曲げ 0、真ん中で傾き 0)
    this.cont.set((x) => {
      const u = 1 - Math.abs(x) / SPAN; // 端 0 → 真ん中 1
      return d * (1.5 * u - 0.5 * u * u * u);
    });
    this.sups.forEach((s, i) => {
      s.visible = true;
      s.position.set((i - 1) * SPAN, -0.2 - (i === 1 ? d : 0), 0);
    });
    const [a, b, c] = this.tags;
    a.visible = t > 6.5;
    retag(a, '真ん中の支点が沈む(強制変位)', C.mark, 0.42);
    a.position.set(0, -0.65 - d, 0.2);
    this.momentTag.visible = t > 9;
    retag(this.momentTag, '真ん中の支点の上に、曲げが生じる', C.red, 0.42);
    this.momentTag.position.set(0, 0.55, 0.2);
    b.visible = c.visible = false;
    this.info.phase = t < 9 ? 0 : t < 14 ? 1 : 2;
    this.caption =
      t < 9
        ? '支点の沈み・温度・乾燥による縮みは、力ではなく「変形」として入れる'
        : t < 14
          ? '支点が3つの連続梁(不静定)は、沈みを止められて曲げが生じる'
          : '支点が2つの単純梁(静定)なら、沈んでも傾くだけで力は生じない。一様な温度変化も、伸び縮みを止めたときだけ力になる(板厚の中で温度が違えば、止めなくても応力が出る)';
    if (narrow) this.look(0, 0.1, 2.6, 1.0, 10, 12);
    else this.look(0, 0.1, 2.9, 0.9, 10, 12);
  }

  /** 荷重の順序(模式図) */
  private tickOrder(t: number, narrow: boolean) {
    this.stackG.visible = true;
    const steps = [ramp(t, 1, 3), ramp(t, 6, 8), ramp(t, 11, 13)];
    this.blocks.forEach((b, i) => {
      b.visible = steps[i] > 0.01;
      fade(b, 0.85 * steps[i]);
      b.position.set(0, 0.22 + 0.34 * i + 0.6 * (1 - steps[i]), 0);
    });
    const names = ['① 自重(つくった時から)', '② 仕上げ・機器の重さ', '③ 地震・風(一時的)'];
    this.stepTags.forEach((tg, i) => {
      tg.visible = steps[i] > 0.6;
      retag(tg, names[i], '#1f2a44', 0.42);
      tg.position.set(1.65, 0.22 + 0.34 * i, 0.35);
    });
    this.info.phase = t < 16 ? 0 : 1;
    this.caption =
      t < 16
        ? '荷重は、かかる順に積む。組合せ(常時・地震時・施工時)ごとに、どれを・どの係数で足すかを決める'
        : '線形なら足す順は答えに効かない。降伏・接触・施工の段階があると、順序で答えが変わる';
    if (narrow) this.look(0.6, 0.6, 2.0, 1.3, 20, 16);
    else this.look(0.7, 0.6, 2.4, 1.1, 20, 16);
  }

  /** 初期状態: はじめの曲がりと残留応力 */
  private tickInit(t: number, narrow: boolean) {
    this.col.visible = this.straight.visible = true;
    const bow = 0.12 * ramp(t, 2, 5);
    const p = this.col.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const y = this.colBase[i * 3 + 1];
      p.setX(i, this.colBase[i * 3] + bow * Math.sin((Math.PI * y) / 2.6));
    }
    p.needsUpdate = true;
    const r = ramp(t, 8, 10);
    this.resid.visible = r > 0.02;
    fade(this.resid, r);
    this.arrows[0].visible = true;
    setArrow(this.arrows[0], 0, 3.4, -0.7);
    const [a, b] = this.tags;
    a.visible = bow > 0.06;
    retag(a, 'はじめの曲がり(初期不整)', C.mark, 0.42);
    a.position.set(0.7, 2.2, 0);
    b.visible = r > 0.6;
    retag(b, '溶接の残留応力(縁は圧縮・真ん中は引張)', C.mark, 0.4);
    b.position.set(1.1, 0.75, 0);
    this.info.phase = t < 8 ? 0 : t < 13 ? 1 : 2;
    this.caption =
      t < 8
        ? '荷重をかける前から、形は少し曲がっている(初期不整)'
        : t < 13
          ? '溶接した部材には、荷重がなくても応力が残っている(残留応力)'
          : '自重の応力・ひび割れ・残留応力・初期不整。解析の始めの状態を、どう入れたかを確かめる(8・10章)';
    if (narrow) this.look(0.5, 1.6, 1.7, 1.9, 10, 8);
    else this.look(0.6, 1.6, 2.2, 1.6, 10, 8);
  }
}
