import * as THREE from 'three';
import { gaussPoints, type PlateMesh } from '../physics/plate2d.ts';
import { ShowBase, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { PY, PlateView, T } from './stage1.ts';

/**
 * 02章の新しい場面: 応力は「積分点」で計算し、節点の値は外挿して平均したもの。
 * 粗い分割(細かさ 4)の穴あき板で、積分点の位置と値、穴の縁の節点の値を並べる(どれも計算値)。
 */
export const CH02_M = 4;

export class Ch02Show extends ShowBase {
  plate = new PlateView();
  private gp: THREE.InstancedMesh;
  private gpMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.7, transparent: true });
  private nodeDot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.6, transparent: true }));
  private gTag = tag('', C.mark, 0.42);
  private nTag = tag('', C.red, 0.42);
  /** 穴の縁の節点の値、それにいちばん近い積分点の値(引く応力に対する倍率) */
  nodeV = 0;
  gaussV = 0;
  private gPos = new THREE.Vector3();
  info = { phase: -1, nodeV: 0, gaussV: 0 };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.plate.build(CH02_M, 0.2);
    const me: PlateMesh = this.plate.mesh;
    const g = gaussPoints(me, this.plate.rx);
    // 4分の1 の積分点を、板の全体に映す
    const pts: [number, number][] = [];
    for (let i = 0; i < g.x.length; i++) for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) pts.push([sx * g.x[i], sy * g.y[i]]);
    this.gp = new THREE.InstancedMesh(new THREE.SphereGeometry(0.014, 10, 8), this.gpMat, pts.length);
    const m4 = new THREE.Matrix4();
    const yTop = PY + T / 2 + 0.012;
    pts.forEach(([x, y], i) => this.gp.setMatrixAt(i, m4.makeTranslation(x, yTop, -y)));
    this.gp.frustumCulled = false;
    // 穴の縁の、引く向きと直角の点 (0, a) と、いちばん近い積分点
    this.nodeV = this.plate.rx.peak;
    let best = 0;
    let d0 = Infinity;
    for (let i = 0; i < g.x.length; i++) {
      const d = Math.hypot(g.x[i] - me.x[me.peakNode], g.y[i] - me.y[me.peakNode]);
      if (d < d0) {
        d0 = d;
        best = i;
      }
    }
    this.gaussV = g.sx[best];
    this.gPos.set(g.x[best], yTop, -g.y[best]);
    this.nodeDot.position.set(me.x[me.peakNode], yTop, -me.y[me.peakNode]);
    this.scene.add(this.plate.group, this.gp, this.nodeDot, this.gTag, this.nTag);
    this.setScene(0);
  }

  protected tick() {
    const t = this.cyc(24);
    const narrow = this.aspect < 1.2;
    this.plate.st = { def: 0, lx: 1, ly: 0, color: 1, lines: 1, linesReveal: 1, nodes: 0, nodesReveal: 1 };
    this.plate.apply();
    const gIn = ramp(t, 3, 5);
    const nIn = ramp(t, 9, 11);
    fade(this.gp, gIn);
    this.gp.visible = gIn > 0.01;
    this.nodeDot.visible = nIn > 0.01;
    fade(this.nodeDot, nIn);
    this.gTag.visible = gIn > 0.6;
    retag(this.gTag, `積分点: ${this.gaussV.toFixed(2)}倍`, C.mark, 0.42);
    this.gTag.position.set(this.gPos.x + 0.32, this.gPos.y + 0.05, this.gPos.z - 0.06);
    this.nTag.visible = nIn > 0.6;
    retag(this.nTag, `節点(外挿して平均): ${this.nodeV.toFixed(2)}倍`, C.red, 0.42);
    this.nTag.position.set(this.nodeDot.position.x - 0.1, this.nodeDot.position.y + 0.05, this.nodeDot.position.z - 0.28);
    this.info.phase = t < 3 ? 0 : t < 9 ? 1 : t < 16 ? 2 : 3;
    this.info.nodeV = this.nodeV;
    this.info.gaussV = this.gaussV;
    this.caption =
      t < 3
        ? '粗く切った穴あき板。色は応力(計算値)'
        : t < 9
          ? 'FEM が応力を直接計算するのは、要素の中の点(積分点)'
          : t < 16
            ? '節点の値は、積分点から角へ延ばし、まわりの要素で平均した値'
            : 'どちらも細かい分割の値(約 3.18 倍)より小さい。どの値を、どの細かさで出したかを確かめる';
    if (narrow) this.look(0, PY, 0.75, 0.75, 12, 62, -0.32);
    else this.look(0.05, PY, 0.95, 0.5, 12, 58, -0.3);
  }
}
