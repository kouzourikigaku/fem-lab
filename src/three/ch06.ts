import * as THREE from 'three';
import { bendQ4 } from '../physics/locking.ts';
import { ShowBase, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 06章の新しい場面。
 * 0: ロッキング — 平面応力の連続体で表した片持ち梁を、4節点・完全積分の要素で面内に純曲げ(計算値)。
 *    長さ方向に粗い(要素が長い)と硬すぎる。正解の曲がり(点線)と比べる。
 * 1: アワーグラスと軟化の局所化 — 模式図
 */

const LEN = 10;
const HGT = 1;
export const LOCK_CASES = [10, 40].map((nx) => ({ nx, r: bendQ4({ L: LEN, h: HGT, t: 1, E: 1, nu: 0.3, nx, ny: 4 }) }));

const SC = 0.42; // 1 → 0.42
const AMP = 0.9 / LOCK_CASES[0].r.exact; // 正解の先端のたわみを 0.9(絵)に

export class Ch06Show extends ShowBase {
  info = { phase: -1, k: 0 };
  private lines: THREE.LineSegments;
  private geo = new THREE.BufferGeometry();
  private exact: THREE.Line;
  private shear: THREE.InstancedMesh;
  private tags = [tag('', C.mark, 0.42), tag('', C.red, 0.42), tag('', '#1f2a44', 0.42)];
  // 1: 模式図
  private hg = new THREE.Group();
  private hgLines: THREE.LineSegments;
  private hgGeo = new THREE.BufferGeometry();
  private band: THREE.Mesh;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-1.4);
    this.lines = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ color: '#1f2a44' }));
    this.lines.frustumCulled = false;
    // 正解の曲がり(純曲げの円弧に近い v = x²/(2R))を点線で
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = (LEN * i) / 60;
      const v = (LOCK_CASES[0].r.exact * (x / LEN) ** 2) * AMP;
      pts.push(new THREE.Vector3(this.X(x), v * SC, 0.02));
    }
    this.exact = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: C.red, dashSize: 0.08, gapSize: 0.05 }));
    this.exact.computeLineDistances();
    this.shear = new THREE.InstancedMesh(new THREE.CircleGeometry(0.035, 16), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, toneMapped: false }), 40 * 4 * 4);
    this.shear.frustumCulled = false;
    this.scene.add(this.lines, this.exact, this.shear, ...this.tags);
    // アワーグラス: 4×2 の格子が、互い違いの砂時計の形に動く
    this.hgLines = new THREE.LineSegments(this.hgGeo, new THREE.LineBasicMaterial({ color: '#1f2a44' }));
    this.hgLines.frustumCulled = false;
    this.band = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 1.8), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.6, toneMapped: false }));
    this.hg.add(this.hgLines, this.band);
    this.scene.add(this.hg);
    this.setScene(0);
  }

  private X(x: number) {
    return (x - LEN / 2) * SC;
  }

  private drawLock(k: number, show: number) {
    const { r, nx } = LOCK_CASES[k];
    const pos: number[] = [];
    const P = (i: number, j: number) => {
      const [ux, uy] = r.disp(i, j);
      return [this.X(i * r.dx + ux * AMP), (r.yAt(j) + uy * AMP) * SC];
    };
    for (let j = 0; j <= r.ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = P(i, j);
        const b = P(i + 1, j);
        pos.push(a[0], a[1], 0, b[0], b[1], 0);
      }
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j < r.ny; j++) {
        const a = P(i, j);
        const b = P(i, j + 1);
        pos.push(a[0], a[1], 0, b[0], b[1], 0);
      }
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.geo.computeBoundingSphere();
    // 本来ないせん断ひずみ: 要素の真ん中に紫の点(大きさ ∝ 要素の長さ。粗いほど大きい)
    const m4 = new THREE.Matrix4();
    let n = 0;
    const s = (r.dx / (LEN / 10)) * show;
    const max = 40 * 4 * 4;
    for (let i = 0; i < nx && n < max; i++)
      for (let j = 0; j < r.ny; j++) {
        const a = P(i, j);
        const b = P(i + 1, j + 1);
        m4.makeScale(s, s, 1).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.03);
        this.shear.setMatrixAt(n++, m4);
      }
    this.shear.count = n;
    this.shear.instanceMatrix.needsUpdate = true;
  }

  protected tick() {
    const narrow = this.aspect < 1.2;
    for (const o of [this.lines, this.exact, this.shear, ...this.tags, this.hg]) o.visible = false;
    if (this.sceneIndex === 0) this.tickLock(this.cyc(24), narrow);
    else this.tickHour(this.cyc(22), narrow);
  }

  private tickLock(t: number, narrow: boolean) {
    const k = t < 13 ? 0 : 1;
    this.lines.visible = this.exact.visible = true;
    const sh = k === 0 ? ramp(t, 6, 8) : ramp(t, 14, 15);
    this.shear.visible = sh > 0.02;
    this.drawLock(k, sh);
    const r = LOCK_CASES[k].r;
    const [a, b, c] = this.tags;
    a.visible = true;
    retag(a, `長さの向きに ${LOCK_CASES[k].nx} 個: 先端のたわみは正解の ${Math.round(r.ratio * 100)}%`, C.mark, 0.42);
    a.position.set(0, 1.45, 0);
    b.visible = true;
    retag(b, '正解の曲がり(点線)', C.red, 0.4);
    b.position.set(this.X(LEN) - 0.3, LOCK_CASES[0].r.exact * AMP * SC + 0.25, 0);
    c.visible = sh > 0.6;
    retag(c, '紫の点: 本来ないせん断ひずみが出る所(大きさは模式)', C.mark, 0.4);
    c.position.set(this.X(2.5), -0.75, 0);
    this.info.phase = t < 6 ? 0 : t < 13 ? 1 : 2;
    this.info.k = k;
    this.caption =
      t < 6
        ? '細長い梁の、面の中の曲げ。端に曲げモーメントだけをかける(正解は円弧に近い曲がり)'
        : t < 13
          ? 'この要素は曲がる形を表せず、せん断でごまかす。そのぶん硬すぎて、たわみが小さい'
          : '長さの向きに細かくすると正解に近づく。高さの向きだけ細かくしても直らない';
    if (narrow) this.look(0, 0.35, 2.4, 1.3, 0, 6);
    else this.look(0, 0.35, 2.6, 1.1, 0, 6);
  }

  /** アワーグラスと局所化(模式図) */
  private tickHour(t: number, narrow: boolean) {
    this.hg.visible = true;
    const phase = t < 11 ? 0 : 1;
    const w = phase === 0 ? 0.18 * Math.sin(t * 2.2) * ramp(t, 1, 3) : 0;
    const nx = 6;
    const ny = 3;
    const pos: number[] = [];
    const P = (i: number, j: number) => {
      const sgn = (i + j) % 2 === 0 ? 1 : -1;
      return [(i - nx / 2) * 0.45 + sgn * w, (j - ny / 2) * 0.45];
    };
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = P(i, j);
        const b = P(i + 1, j);
        pos.push(a[0], a[1], 0, b[0], b[1], 0);
      }
    for (let i = 0; i <= nx; i++)
      for (let j = 0; j < ny; j++) {
        const a = P(i, j);
        const b = P(i, j + 1);
        pos.push(a[0], a[1], 0, b[0], b[1], 0);
      }
    this.hgGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.hgGeo.computeBoundingSphere();
    const bd = phase === 1 ? ramp(t, 12, 14) : 0;
    this.band.visible = bd > 0.02;
    fade(this.band, 0.6 * bd);
    this.band.position.set(0.225, 0, 0.01);
    this.band.scale.x = 1 - 0.5 * ramp(t, 16, 18);
    const [a] = this.tags;
    a.visible = true;
    retag(a, phase === 0 ? 'アワーグラス: 力のいらない、互い違いの変形' : '軟化: ひび割れが1列の要素に集まる', phase === 0 ? C.mark : C.red, 0.42);
    a.position.set(0, 1.15, 0);
    this.info.phase = phase;
    this.caption =
      phase === 0
        ? '低減積分の要素は、硬すぎない代わりに、力のいらない変形(砂時計の形)が出ることがある。抑える設定と、不自然な変形がないかを見る'
        : t < 16
          ? 'ひび割れて弱くなる材料では、壊れる所が1列の要素に集まる'
          : '要素を細かくすると、その幅も細くなり、耐力やエネルギーが要素の大きさで変わる。細かくするだけでは直らない';
    if (narrow) this.look(0, 0, 1.8, 1.3, 0, 4);
    else this.look(0, 0, 2.2, 1.1, 0, 4);
  }
}
