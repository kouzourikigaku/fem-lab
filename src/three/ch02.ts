import * as THREE from 'three';
import { gaussPoints, type PlateMesh } from '../physics/plate2d.ts';
import { LABEL_K, ShowBase, ramp } from './kit.ts';
import { C, autoWide, fade, retag, tag } from './parts.ts';

/** 札の文と大きさ(retag は同じ文なら大きさを変えないので、寄る広さに合わせて毎回置き直す) */
function sizedTag(s: THREE.Sprite, text: string, color: string, size: number) {
  retag(s, text, color, size);
  const w = autoWide(text);
  s.scale.set(1.5 * w * size * LABEL_K, 0.375 * size * LABEL_K, 1);
}
import { PY, PlateView, T } from './stage1.ts';

/**
 * 02章の新しい場面: 応力は「積分点」で計算し、節点の値は外挿して平均したもの。
 * 粗い分割(細かさ 4)の穴あき板で、穴の縁の要素1つに寄り、角の節点と中の積分点を見せてから、
 * 積分点の値と、穴の縁の節点の値を並べる(値はどれも計算値)。
 * 0〜3 秒 板 → 3〜9 秒 要素1つに寄り、角の節点 → 9〜15 秒 中の4つの積分点(硬さを計算する点)
 * → 15〜22 秒 同じ要素の中でも、4つの積分点の応力は違う(角は別々に動き、中の動きは補間するため。値は計算値)
 * → 22〜27 秒 硬さは4点の値を足し合わせて作る・材料の状態も点ごと → 27〜34 秒 節点の値 = 積分点から角へ延ばして平均
 * → 34〜42 秒 引いて比べる
 */
export const CH02_M = 4;
const DUR = 42;
const LOW = new THREE.Color('#fed7aa');
const HIGH = new THREE.Color('#c2410c');

export class Ch02Show extends ShowBase {
  plate = new PlateView();
  private gp: THREE.InstancedMesh;
  private gpMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.7, transparent: true });
  private nodeDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.6, transparent: true }));
  /** 寄る要素: 輪郭・角の節点・中の積分点(大きめ) */
  private outline: THREE.LineLoop;
  private corners = new THREE.Group();
  private fgp = new THREE.Group();
  /** 積分点から節点へ延ばす線(節点を共有する要素の積分点から) */
  private extra: THREE.LineSegments;
  /** 節点を共有する要素の積分点(節点のまわりへ引いたときだけ) */
  private nbr = new THREE.Group();
  private gTag = tag('', C.mark, 0.42);
  private nTag = tag('', C.red, 0.42);
  private cTag = tag('', '#1f2a44', 0.4);
  private qTag = tag('', C.mark, 0.4);
  /** 寄る要素の4つの積分点の応力(引く応力に対する倍率)と、その札 */
  private gv: number[] = [];
  private vTags = [0, 1, 2, 3].map(() => tag('', C.tens, 0.4));
  private qMats: THREE.MeshStandardMaterial[] = [];
  /** 穴の縁の節点の値、それにいちばん近い積分点の値(引く応力に対する倍率) */
  nodeV = 0;
  gaussV = 0;
  private gPos = new THREE.Vector3();
  /** 寄る要素の中心と大きさ(画面の座標) */
  private eC = new THREE.Vector3();
  private eSize = 0.2;
  info = { phase: -1, nodeV: 0, gaussV: 0 };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.plate.build(CH02_M, 0.2);
    const me: PlateMesh = this.plate.mesh;
    const g = gaussPoints(me, this.plate.rx);
    const yTop = PY + T / 2 + 0.012;
    const W = (x: number, y: number) => new THREE.Vector3(x, yTop, -y);
    // 4分の1 の積分点を、板の全体に映す
    const pts: [number, number][] = [];
    for (let i = 0; i < g.x.length; i++) for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) pts.push([sx * g.x[i], sy * g.y[i]]);
    this.gp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 10, 8), this.gpMat, pts.length);
    const m4 = new THREE.Matrix4();
    pts.forEach(([x, y], i) => this.gp.setMatrixAt(i, m4.makeTranslation(x, yTop, -y)));
    this.gp.frustumCulled = false;
    // 穴の縁の、引く向きと直角の点 (0, a) と、いちばん近い積分点
    const pk = me.peakNode;
    this.nodeV = this.plate.rx.peak;
    let best = 0;
    let d0 = Infinity;
    for (let i = 0; i < g.x.length; i++) {
      const d = Math.hypot(g.x[i] - me.x[pk], g.y[i] - me.y[pk]);
      if (d < d0) {
        d0 = d;
        best = i;
      }
    }
    this.gaussV = g.sx[best];
    this.gPos.copy(W(g.x[best], g.y[best]));
    this.nodeDot.position.copy(W(me.x[pk], me.y[pk]));
    // 寄る要素 = いちばん近い積分点を持つ要素
    const e = Math.floor(best / 4);
    const nd = [0, 1, 2, 3].map((k) => me.quads[e * 4 + k]);
    const cp = nd.map((v) => W(me.x[v], me.y[v]));
    this.outline = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(cp), new THREE.LineBasicMaterial({ color: '#f59e0b', transparent: true }));
    this.eC.set(0, 0, 0);
    for (const p of cp) this.eC.add(p);
    this.eC.multiplyScalar(0.25);
    this.eSize = Math.max(...cp.map((p) => Math.max(Math.abs(p.x - this.eC.x), Math.abs(p.z - this.eC.z)))) * 2;
    // 玉の大きさは要素の大きさに合わせる(寄った画面で大きくなりすぎない)
    const cm = new THREE.MeshStandardMaterial({ color: '#1f2a44', emissive: '#1f2a44', emissiveIntensity: 0.4, transparent: true });
    for (const p of cp) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(this.eSize * 0.06, 16, 12), cm);
      s.position.copy(p);
      this.corners.add(s);
    }
    for (let k = 0; k < 4; k++) {
      // 点ごとに色を変えるので、材質は1つずつ
      const qm = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.8, transparent: true });
      this.qMats.push(qm);
      const s = new THREE.Mesh(new THREE.SphereGeometry(this.eSize * 0.055, 16, 12), qm);
      s.position.copy(W(g.x[e * 4 + k], g.y[e * 4 + k]));
      this.fgp.add(s);
      this.gv.push(g.sx[e * 4 + k]);
    }
    // 節点を共有する要素(4分の1 の中)の積分点 → 節点。左右に映した分も
    const seg: THREE.Vector3[] = [];
    for (let q = 0; q < me.nElems; q++) {
      const qs = [0, 1, 2, 3].map((k) => me.quads[q * 4 + k]);
      if (!qs.includes(pk)) continue;
      for (let k = 0; k < 4; k++) {
        const i = q * 4 + k;
        for (const sx of [1, -1]) seg.push(W(sx * g.x[i], g.y[i]), this.nodeDot.position.clone());
      }
    }
    this.extra = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(seg), new THREE.LineDashedMaterial({ color: C.red, dashSize: 0.02, gapSize: 0.014, transparent: true }));
    this.extra.computeLineDistances();
    const nm = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.8, transparent: true });
    for (let i = 0; i < seg.length; i += 2) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(this.eSize * 0.05, 14, 10), nm);
      b.position.copy(seg[i]);
      this.nbr.add(b);
    }
    this.scene.add(this.plate.group, this.gp, this.nodeDot, this.outline, this.corners, this.fgp, this.extra, this.nbr, this.gTag, this.nTag, this.cTag, this.qTag, ...this.vTags);
    this.setScene(0);
  }

  protected tick() {
    const t = this.cyc(DUR);
    const narrow = this.aspect < 1.2;
    this.plate.st = { def: 0, lx: 1, ly: 0, color: 1, lines: 1, linesReveal: 1, nodes: 0, nodesReveal: 1 };
    this.plate.apply();
    const show = (o: THREE.Object3D, f: number) => {
      o.visible = f > 0.01;
      fade(o, f);
    };
    // 寄っている間(3〜34 秒)だけ、要素の輪郭と角の節点
    const zoom = t >= 3 && t < 34;
    // 寄る広さ(画面の半分の幅): 要素1つ = Z1、節点のまわり = Z2。全体は 0.95。札の大きさも広さに比例させる
    const Z1 = this.eSize * 1.6 * (narrow ? 1.25 : 1);
    const Z2 = this.eSize * 1.4 * (narrow ? 1.25 : 1);
    const zk = t >= 3 && t < 27 ? Z1 / 0.95 : t >= 27 && t < 34 ? Z2 / 0.95 : 1;
    const off = this.eSize * 0.9;
    const oIn = ramp(t, 4, 5.5) * (1 - ramp(t, 27, 28));
    show(this.outline, oIn);
    show(this.corners, oIn);
    const qIn = ramp(t, 9, 11) * (1 - ramp(t, 27, 28));
    show(this.fgp, qIn);
    // 15 秒〜: 4つの積分点を、それぞれの応力の色(薄いオレンジ → 濃いオレンジ)と値の札で
    const vIn = ramp(t, 15, 16.5) * (1 - ramp(t, 27, 28));
    const lo = Math.min(...this.gv);
    const hi = Math.max(...this.gv);
    this.qMats.forEach((m, k) => {
      const c = LOW.clone().lerp(HIGH, (this.gv[k] - lo) / Math.max(1e-9, hi - lo));
      const base = new THREE.Color('#ffffff');
      m.color.copy(base.lerp(c, vIn));
      m.emissive.copy(new THREE.Color(C.mark).lerp(c, vIn));
    });
    this.vTags.forEach((tg, k) => {
      tg.visible = vIn > 0.6 && t < 22;
      const sp = (this.fgp.children[k] as THREE.Mesh).position;
      // 札は積分点のすぐ横(要素の外側の向き)に。角(節点)の値と取り違えないよう、角までは離さない
      const sx = Math.sign(sp.x - this.eC.x) || 1;
      sizedTag(tg, this.gv[k].toFixed(2), '#9a3412', 0.3 * zk);
      tg.position.set(sp.x + sx * off * 0.2, sp.y + 0.02, sp.z);
    });
    // 板全体の積分点は、最後に引いてから。節点のまわりでは、その節点を共有する要素の積分点だけ
    show(this.gp, ramp(t, 34, 35.5));
    show(this.nbr, ramp(t, 27, 28.5) * (1 - ramp(t, 33, 34)));
    const nIn = ramp(t, 27, 28.5);
    show(this.nodeDot, nIn);
    this.nodeDot.scale.setScalar(zoom ? Math.min(1, (this.eSize * 0.07) / 0.03) : 1);
    show(this.extra, ramp(t, 28, 30) * (1 - ramp(t, 33, 34)));
    this.cTag.visible = oIn > 0.6 && t < 15;
    sizedTag(this.cTag, '節点(要素の角): FEM が動きを解く点', '#1f2a44', 0.4 * zk);
    this.cTag.position.set(this.eC.x, this.eC.y + 0.01, this.eC.z - off);
    this.qTag.visible = qIn > 0.6 && t < 15;
    sizedTag(this.qTag, '積分点(要素の中の4点): 硬さを計算する点', C.mark, 0.34 * zk);
    this.qTag.position.set(this.eC.x, this.eC.y + 0.01, this.eC.z + off);
    this.gTag.visible = (t >= 22 && t < 27) || t >= 34;
    sizedTag(this.gTag, `積分点: ${this.gaussV.toFixed(2)}倍`, C.mark, 0.42 * zk);
    this.gTag.position.set(this.gPos.x + (zoom ? off * 0.9 : 0.32), this.gPos.y + 0.01, this.gPos.z + (zoom ? off * 0.25 : -0.04));
    this.nTag.visible = nIn > 0.6;
    sizedTag(this.nTag, `節点(平均): ${this.nodeV.toFixed(2)}倍`, C.red, 0.42 * zk);
    this.nTag.position.set(this.nodeDot.position.x - (zoom ? 0 : 0.05), this.nodeDot.position.y + 0.01, this.nodeDot.position.z - (zoom ? off * 0.8 : 0.28));
    this.info.phase = t < 15 ? 0 : t < 27 ? 1 : t < 34 ? 2 : 3;
    this.info.nodeV = this.nodeV;
    this.info.gaussV = this.gaussV;
    this.caption =
      t < 3
        ? '粗く切った穴あき板。色は応力(計算値)'
        : t < 9
          ? '穴の縁の要素1つに寄る。角の点が節点で、FEM が直接解くのは節点の動き'
          : t < 15
            ? '要素の中の決まった4点が「積分点」。要素の硬さや応力を計算する点'
            : t < 22
              ? '角は4つとも別々に動き、中の動きは角から補間する。だから同じ要素の中でも、伸び縮み(ひずみ)と応力は場所ごとに違う'
              : t < 27
                ? '要素の硬さは、4点それぞれの値に重みをつけて足し合わせて作る(数値積分)。降伏などの材料の状態も、点ごとに持つ'
                : t < 34
                ? '節点の値は、積分点の値を角まで延ばし、その節点を共有する要素どうしで平均した値'
                : 'どちらも細かい分割の値(約 3.18 倍)より小さい。どの値を、どの細かさで出したかを確かめる';
    if (t >= 3 && t < 27) {
      // 要素1つ
      this.look(this.eC.x, PY, Z1, Z1 * 0.75, 12, 62, this.eC.z);
    } else if (t >= 27 && t < 34) {
      // 節点と、それを共有するまわりの要素
      this.look(this.nodeDot.position.x, PY, Z2, Z2 * 0.7, 12, 62, this.nodeDot.position.z);
    } else if (narrow) this.look(0, PY, 0.75, 0.75, 12, 62, -0.32);
    else this.look(0.05, PY, 0.95, 0.5, 12, 58, -0.3);
  }
}
