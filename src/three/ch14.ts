import * as THREE from 'three';
import { ShowBase, arrow, ramp, placeArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { PY, PlateView, T } from './stage1.ts';

/**
 * 14章の新しい場面。
 * 0: 出力の使い道 — 穴あき板の σx の色(計算値)と、出力の種類
 * 1: 表裏と座標 — 曲げた板の上の面は引張、下の面は圧縮。全体と局所の座標(模式図)
 * 2: 局所の応力か、断面力か — 穴を通る断面の σx(計算値)を足し合わせると、引いた力になる
 * 3: 色の図だけで判定しない — 同じ答えを、色の範囲だけ変えて並べる(計算値)
 */

export class Ch14Show extends ShowBase {
  info = { phase: -1, force: 0 };
  plate = new PlateView();
  plate2 = new PlateView();
  private bars: THREE.Mesh[] = [];
  private sum = arrow(C.red);
  private sheet: THREE.Mesh;
  private sheetBase: Float32Array;
  private axes = new THREE.Group();
  private local = new THREE.Group();
  private tags = [0, 1, 2, 3].map(() => tag('', C.mark, 0.4));
  /** 穴を通る断面(x = 0)の節点の y と σx(4分の1 の板。y は 0〜1) */
  section: [number, number][] = [];

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.plate.build(8, 0.2);
    this.plate2.build(8, 0.2);
    const me = this.plate.mesh;
    this.section = me.fixX.map((v) => [me.y[v], this.plate.rx.sx[v]] as [number, number]).sort((a, b) => a[0] - b[0]);
    for (const [y, s] of this.section) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1, 0.03), new THREE.MeshBasicMaterial({ color: '#ea580c', transparent: true, toneMapped: false }));
      b.userData = { y, s };
      this.bars.push(b);
    }
    // 曲げた板(上下の面の色を分ける)
    const g = new THREE.BoxGeometry(2.4, 0.08, 1.2, 40, 1, 1);
    this.sheetBase = Float32Array.from(g.attributes.position.array as Float32Array);
    const mats = [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial({ color: i === 2 ? '#60a5fa' : i === 3 ? '#fb923c' : '#cbd5e1', transparent: true }));
    this.sheet = new THREE.Mesh(g, mats);
    this.sheet.frustumCulled = false;
    const axis = (color: string, dir: THREE.Vector3, name: string) => {
      const grp = new THREE.Group();
      const a = new THREE.ArrowHelper(dir, new THREE.Vector3(), 0.7, color, 0.14, 0.08);
      const t = tag(name, color, 0.36);
      t.position.copy(dir.clone().multiplyScalar(0.85));
      grp.add(a, t);
      return grp;
    };
    this.axes.add(axis('#1f2a44', new THREE.Vector3(1, 0, 0), 'X(全体)'), axis('#1f2a44', new THREE.Vector3(0, 1, 0), 'Y(全体)'));
    this.axes.position.set(-1.9, 0.4, 0.8);
    this.local.add(axis(C.mark, new THREE.Vector3(Math.cos(0.5), Math.sin(0.5), 0), "x'(要素)"), axis(C.mark, new THREE.Vector3(-Math.sin(0.5), Math.cos(0.5), 0), "y'(要素)"));
    this.local.position.set(1.0, 0.9, 0.8);
    this.scene.add(this.plate.group, this.plate2.group, ...this.bars, this.sum, this.sheet, this.axes, this.local, ...this.tags);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.plate.group, this.plate2.group, ...this.bars, this.sum, this.sheet, this.axes, this.local, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickOut(this.cyc(16), narrow);
    else if (s === 1) this.tickFace(this.cyc(18), narrow);
    else if (s === 2) this.tickSection(this.cyc(20), narrow);
    else this.tickRange(this.cyc(18), narrow);
  }

  private showPlate(p: PlateView, lx: number, x = 0) {
    p.group.visible = true;
    p.group.position.x = x;
    p.st = { def: 0, lx, ly: 0, color: 1, lines: 0.3, linesReveal: 1, nodes: 0, nodesReveal: 1 };
    p.apply();
  }

  private tickOut(t: number, narrow: boolean) {
    this.showPlate(this.plate, 1);
    const [a] = this.tags;
    a.visible = true;
    retag(a, '色 = 引く向きの応力 σx(計算値)', C.mark, 0.42);
    a.position.set(0, PY + 0.75, -1.1);
    this.info.phase = t < 8 ? 0 : 1;
    this.caption = t < 8 ? '同じ解析から、変位・断面力・主応力・ミーゼス応力・ひずみ・反力など、たくさんの出力が出る' : 'どの出力を、どの照査に使うかは決まっている。出力が出ることと、それで判定してよいことは別';
    if (narrow) this.look(0, PY, 2.6, 1.6, 8, 40);
    else this.look(0, PY, 2.8, 1.4, 8, 40);
  }

  private tickFace(t: number, narrow: boolean) {
    this.sheet.visible = true;
    const b = 0.35 * ramp(t, 1, 3);
    const p = this.sheet.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = this.sheetBase[i * 3] / 1.2;
      p.setY(i, this.sheetBase[i * 3 + 1] + 0.9 - b * (1 - x * x));
    }
    p.needsUpdate = true;
    this.sheet.geometry.computeVertexNormals();
    const ax = ramp(t, 8, 10);
    this.axes.visible = this.local.visible = ax > 0.02;
    fade(this.axes, ax);
    fade(this.local, ax);
    const [a, bt] = this.tags;
    a.visible = t > 3;
    retag(a, '上の面: 圧縮(青) / 下の面: 引張(橙)', '#1f2a44', 0.4);
    a.position.set(0, 1.55, 0);
    bt.visible = ax > 0.6;
    retag(bt, '要素の向きの座標と、全体の座標で、同じ応力の数字が違う', C.mark, 0.38);
    bt.position.set(0, -0.15, 0.8);
    this.info.phase = t < 8 ? 0 : 1;
    this.caption =
      t < 8
        ? '板(シェル)の応力は、上の面・真ん中・下の面で違う。どの面の値かを確かめる'
        : '応力の向きは、全体の座標か要素の座標か。符号(引張が + か)と単位(N/mm² か、幅 1 m あたりか)も確かめる';
    if (narrow) this.look(0, 0.7, 2.2, 1.3, 20, 22);
    else this.look(0, 0.7, 2.5, 1.1, 20, 22);
  }

  private tickSection(t: number, narrow: boolean) {
    this.showPlate(this.plate, 1);
    const show = ramp(t, 2, 5);
    const yTop = PY + T / 2 + 0.01;
    // 断面の棒: x = 0 の線の上、高さ = σx(4分の1 → 上下に映す)
    let force = 0;
    for (let k = 0; k + 1 < this.section.length; k++) force += ((this.section[k][1] + this.section[k + 1][1]) / 2) * (this.section[k + 1][0] - this.section[k][0]);
    this.bars.forEach((b) => {
      const { y, s } = b.userData as { y: number; s: number };
      b.visible = show > 0.02;
      const h = 0.28 * s * show;
      b.scale.set(1, Math.max(0.001, h), 1);
      b.position.set(0, yTop + h / 2, -y);
    });
    const sm = ramp(t, 10, 12);
    this.sum.visible = sm > 0.05;
    placeArrow(this.sum, 0.15, yTop + 0.25, -0.5, 0.9 * sm, 0);
    const [a, b] = this.tags;
    a.visible = show > 0.6;
    retag(a, `断面の σx: 穴の縁で ${this.plate.rx.peak.toFixed(2)} 倍`, '#ea580c', 0.4);
    a.position.set(0, yTop + 1.15, -0.45);
    b.visible = sm > 0.6;
    retag(b, `足し合わせると、引いた力にもどる(${force.toFixed(2)})`, C.red, 0.4);
    b.position.set(1.0, yTop + 0.55, -0.5);
    this.info.phase = t < 10 ? 0 : 1;
    this.info.force = force;
    this.caption =
      t < 10
        ? '局所の応力は、穴の縁のような所で大きく尖る'
        : '断面の応力を足すと断面力(ここでは引く力)。局所のピークで比べるか、断面力で比べるかは、壊れ方と基準で決める';
    if (narrow) this.look(0, PY + 0.4, 1.7, 1.2, 60, 18, -0.4);
    else this.look(0, PY + 0.4, 2.0, 1.0, 60, 18, -0.4);
  }

  private tickRange(t: number, narrow: boolean) {
    // 左: 色の範囲の最大 = 3.6(既定)/ 右: 範囲の最大を半分にした(同じ答えが2倍に見える)
    this.showPlate(this.plate, 1, -2.7);
    this.showPlate(this.plate2, 2, 2.7);
    const [a, b] = this.tags;
    a.visible = b.visible = true;
    retag(a, '色の範囲: 0〜3.6', '#1f2a44', 0.4);
    a.position.set(-2.7, PY + 0.6, -1.3);
    retag(b, '色の範囲: 0〜1.8(同じ答え)', C.red, 0.4);
    b.position.set(2.7, PY + 0.6, -1.3);
    this.info.phase = t < 9 ? 0 : 1;
    this.caption =
      t < 9
        ? '左右は同じ答え。色の範囲(凡例の最大)を変えただけで、右は真っ赤に見える'
        : '色の図は場所を探す道具。判定は、評価する所の数値・断面力・変形・荷重の履歴・壊れ方と照査の根拠で';
    if (narrow) this.look(0, PY, 5.4, 2.2, 8, 50);
    else this.look(0, PY, 5.6, 1.6, 8, 50);
  }
}
