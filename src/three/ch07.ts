import * as THREE from 'three';
import { ShowBase, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 07章の新しい場面(どれも模式図。曲線の形は説明用で、特定の材料の値ではない)。
 * 0: 履歴 — 鋼の棒を引いて戻す(除荷で伸びが残る)、押し引きを繰り返すとループを描く
 * 1: コンクリート — 圧縮は頂上の後に下がる(軟化)。引張は小さな力でひび割れる
 * 2: 地盤 — まわりから押さえる力(拘束圧)が大きいほど硬く強い。ひずみが大きいほど硬さが下がる
 */

/** 3D の空間に置く 2D のグラフ(軸・曲線・動く点) */
export class Graph {
  group = new THREE.Group();
  private curves: THREE.Line[] = [];
  dot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), new THREE.MeshStandardMaterial({ color: '#0284c7', emissive: '#0284c7', emissiveIntensity: 0.5 }));
  xl = tag('', '#55637b', 0.36);
  yl = tag('', '#55637b', 0.36);
  constructor(
    public w: number,
    public h: number,
    yNeg = 0,
    xNeg = 0.1,
  ) {
    const m = new THREE.LineBasicMaterial({ color: '#94a3b8' });
    const ax = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-xNeg, 0, 0),
      new THREE.Vector3(w, 0, 0),
      new THREE.Vector3(0, -yNeg, 0),
      new THREE.Vector3(0, h, 0),
    ]);
    this.group.add(new THREE.LineSegments(ax, m), this.dot, this.xl, this.yl);
    this.xl.position.set(w - 0.1, -0.18, 0);
    this.yl.position.set(0.15, h + 0.12, 0);
  }
  /** 曲線を置き換える(pts は 0〜1 の範囲を w・h に広げる。y は負も可) */
  private key = '';
  setCurves(key: string, list: { pts: [number, number][]; color: string; dashed?: boolean }[]) {
    if (key === this.key) return;
    this.key = key;
    for (const c of this.curves) {
      this.group.remove(c);
      c.geometry.dispose();
    }
    this.curves = list.map((l) => {
      const g = new THREE.BufferGeometry().setFromPoints(l.pts.map(([x, y]) => new THREE.Vector3(x * this.w, y * this.h, 0.01)));
      const line = new THREE.Line(g, l.dashed ? new THREE.LineDashedMaterial({ color: l.color, dashSize: 0.05, gapSize: 0.035 }) : new THREE.LineBasicMaterial({ color: l.color }));
      if (l.dashed) line.computeLineDistances();
      this.group.add(line);
      return line;
    });
  }
  /** 曲線 k の、長さの割合 f まで描く */
  draw(k: number, f: number) {
    const c = this.curves[k];
    if (!c) return;
    const n = c.geometry.attributes.position.count;
    c.geometry.setDrawRange(0, Math.max(2, Math.ceil(n * f)));
  }
  at(pts: [number, number][], f: number) {
    const i = Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)));
    this.dot.position.set(pts[i][0] * this.w, pts[i][1] * this.h, 0.03);
  }
}

/** 点の列を細かくつなぐ */
export function path(...seg: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < seg.length; i++) for (let k = 0; k < 20; k++) out.push([seg[i][0] + ((seg[i + 1][0] - seg[i][0]) * k) / 20, seg[i][1] + ((seg[i + 1][1] - seg[i][1]) * k) / 20]);
  out.push(seg[seg.length - 1]);
  return out;
}

// 履歴(模式図): 弾性の傾き 4、降伏 0.5、硬化の傾き 0.25
// 除荷: (0.5, 0.594) から弾性の傾き 4 で応力 0 まで → ひずみ 0.5 − 0.594/4 = 0.3515 が残る
const MONO = path([0, 0], [0.125, 0.5], [0.5, 0.594], [0.3515, 0]);
const LOOP = path([0, 0], [0.125, 0.5], [0.45, 0.58], [0.2, -0.42], [-0.15, -0.5], [0.1, 0.5], [0.45, 0.58]);
// コンクリート(模式図): 圧縮(正)は頂上 0.8 の後に下がる。引張は 0.08 でひび割れ
const CONC_C = (() => {
  const p: [number, number][] = [];
  for (let i = 0; i <= 60; i++) {
    const e = i / 60;
    const x = e / 0.35;
    const s = x <= 1 ? 0.85 * (2 * x - x * x) : Math.max(0.15, 0.85 * (1 - 0.6 * (x - 1)));
    p.push([e * 0.95, s]);
  }
  return p;
})();
// 引張(負の応力・負のひずみ): 小さな力でひび割れ、その後は力が下がる
const CONC_T = path([0, 0], [-0.04, -0.09], [-0.09, -0.02], [-0.2, 0]);
// 地盤(模式図): 拘束圧が大きいほど硬く強い
const soil = (k: number): [number, number][] => {
  const p: [number, number][] = [];
  for (let i = 0; i <= 50; i++) {
    const e = i / 50;
    p.push([e * 0.95, (k * e) / (0.12 + e)]);
  }
  return p;
};

export class Ch07Show extends ShowBase {
  info = { phase: -1 };
  private g = new Graph(2.4, 1.6, 0.9, 0.55);
  private bar: THREE.Mesh;
  private barBase: Float32Array;
  private block: THREE.Mesh;
  private cracks = new THREE.Group();
  private soilBox: THREE.Mesh;
  private press: THREE.Mesh[] = [];
  private tags = [tag('', C.mark, 0.4), tag('', C.red, 0.4), tag('', '#1f2a44', 0.4)];

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-1.2);
    this.g.group.position.set(0.2, -0.4, 0);
    const bg = new THREE.CylinderGeometry(0.13, 0.13, 1.6, 32, 20);
    this.barBase = Float32Array.from(bg.attributes.position.array as Float32Array);
    this.bar = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.5, roughness: 0.4 }));
    this.bar.position.set(-1.2, 0.35, 0);
    this.block = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.4, 0.7), new THREE.MeshStandardMaterial({ color: '#c9c2b4', roughness: 0.9 }));
    this.block.position.set(-1.2, 0.3, 0);
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.012, 0.02), new THREE.MeshBasicMaterial({ color: '#1f2a44', transparent: true }));
      c.position.set(-1.2, 0.0 + 0.3 * i, 0.36);
      this.cracks.add(c);
    }
    this.soilBox = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.8), new THREE.MeshStandardMaterial({ color: '#d8c9a8', roughness: 1 }));
    this.soilBox.position.set(-1.25, 0.2, 0);
    for (let i = 0; i < 4; i++) {
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 12), new THREE.MeshStandardMaterial({ color: C.load }));
      this.press.push(p);
    }
    this.scene.add(this.g.group, this.bar, this.block, this.cracks, this.soilBox, ...this.press, ...this.tags);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.bar, this.block, this.cracks, this.soilBox, ...this.press, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickHist(this.cyc(26));
    else if (s === 1) this.tickConc(this.cyc(22));
    else this.tickSoil(this.cyc(20));
    // 履歴のループは下(負の応力)まで描くので、絵を少し下まで入れる
    const cy = s === 0 ? 0.05 : 0.3;
    if (narrow) this.look(0.0, cy, 2.3, s === 0 ? 1.85 : 1.6, 6, 6);
    else this.look(-0.1, cy, 2.6, s === 0 ? 1.55 : 1.3, 6, 6);
  }

  /** 棒の伸び(絵) */
  private stretch(e: number) {
    const p = this.bar.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setY(i, this.barBase[i * 3 + 1] * (1 + 0.35 * e));
    p.needsUpdate = true;
  }

  private tickHist(t: number) {
    this.bar.visible = true;
    const mono = t < 12;
    this.g.setCurves(mono ? 'mono' : 'loop', mono ? [{ pts: MONO, color: '#1f2a44' }] : [{ pts: MONO, color: '#94a3b8', dashed: true }, { pts: LOOP, color: '#1f2a44' }]);
    const f = mono ? ramp(t, 1, 10) : ramp(t, 13, 24);
    const pts = mono ? MONO : LOOP;
    this.g.draw(mono ? 0 : 1, f);
    this.g.at(pts, f);
    this.stretch(pts[Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)))][0]);
    retag(this.g.xl, 'ひずみ', '#55637b', 0.36);
    retag(this.g.yl, '応力', '#55637b', 0.36);
    const [a] = this.tags;
    a.visible = true;
    retag(a, mono ? '引いて戻すと、伸びが残る' : '押し引きでループを描く', C.mark, 0.4);
    a.position.set(0.9, 1.6, 0);
    this.info.phase = mono ? 0 : 1;
    this.caption = mono
      ? '鋼を引いて降伏させ、戻すと、まっすぐ下がって伸びが残る(除荷)'
      : '地震のように押し引きを繰り返すと、同じ最大の伸びでも、残る変形や傷み方が履歴で変わる';
  }

  private tickConc(t: number) {
    this.block.visible = true;
    const comp = t < 13;
    this.g.setCurves('conc', [
      { pts: CONC_C, color: '#0284c7' },
      { pts: CONC_T, color: '#ea580c' },
    ]);
    const f = comp ? ramp(t, 1, 11) : 1;
    this.g.draw(0, f);
    this.g.draw(1, comp ? 0 : ramp(t, 14, 19));
    this.g.at(comp ? CONC_C : CONC_T, comp ? f : ramp(t, 14, 19));
    retag(this.g.xl, 'ひずみ(縮みが右・伸びが左)', '#55637b', 0.36);
    retag(this.g.yl, '応力(圧縮が上・引張が下)', '#55637b', 0.36);
    const cr = comp ? 0 : ramp(t, 15.5, 16.5);
    this.cracks.visible = cr > 0.02;
    fade(this.cracks, cr);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, comp ? '圧縮: 頂上の後、力が下がる(軟化)' : '引張: 小さな力でひび割れる', comp ? '#0284c7' : C.red, 0.4);
    a.position.set(1.1, 1.55, 0);
    b.visible = !comp && t > 17;
    retag(b, 'ひび割れの表し方で、再現できる現象が変わる', C.red, 0.38);
    b.position.set(1.1, -1.05, 0);
    this.info.phase = comp ? 0 : 1;
    this.caption = comp
      ? 'コンクリートは、押すと頂上の後に力が下がる(軟化)。鋼のように平らに粘らない'
      : '引張には弱く、圧縮の 1 割ほどでひび割れる。ひび割れの後に力がどう伝わるかの仮定が、結果に効く';
  }

  private tickSoil(t: number) {
    this.soilBox.visible = true;
    const k = t < 10 ? 0 : 1;
    this.g.setCurves('soil', [
      { pts: soil(0.55), color: '#a16207' },
      { pts: soil(1.0), color: '#1f2a44' },
    ]);
    this.g.draw(0, ramp(t, 1, 8));
    this.g.draw(1, k ? ramp(t, 10, 17) : 0);
    this.g.at(k ? soil(1.0) : soil(0.55), k ? ramp(t, 10, 17) : ramp(t, 1, 8));
    retag(this.g.xl, 'ひずみ', '#55637b', 0.36);
    retag(this.g.yl, 'せん断の応力', '#55637b', 0.36);
    // まわりから押す矢印(拘束圧): 大きいほど長い
    const L = k ? 0.45 : 0.25;
    const dirs: [number, number][] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    this.press.forEach((p, i) => {
      p.visible = true;
      const [dx, dz] = dirs[i];
      p.scale.set(1, L / 0.25, 1);
      p.position.set(-1.25 + dx * (0.4 + L / 2 + 0.05), 0.2, dz * (0.4 + L / 2 + 0.05));
      p.rotation.set(dz ? (dz > 0 ? -Math.PI / 2 : Math.PI / 2) : 0, 0, dx ? (dx > 0 ? Math.PI / 2 : -Math.PI / 2) : 0);
    });
    const [a] = this.tags;
    a.visible = true;
    retag(a, k ? 'まわりから強く押さえる → 硬く、強い' : 'まわりから弱く押さえる', '#1f2a44', 0.4);
    a.position.set(1.0, 1.6, 0);
    this.info.phase = k;
    this.caption = k
      ? '地盤は、まわりから押さえる力(拘束圧)で硬さも強さも変わる。深さで性質が変わる'
      : '地盤は、ひずみが大きくなるほど硬さが下がる(曲がっていく曲線)。小さな揺れと大きな揺れで同じ硬さは使えない';
  }
}
