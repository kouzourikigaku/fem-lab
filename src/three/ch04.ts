import * as THREE from 'three';
import { solveStrip } from '../physics/strip2d.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 04章の新しい場面。
 * 0: 剛域と多点拘束(MPC) — 模式図
 * 1: 地盤の切り出しの範囲 — 平面ひずみの層の計算(strip2d。計算値)。側面の境界の距離と種類を変える
 */

/** 地盤の場面の4つのケース: 側面の距離 L(m)と境界の種類 */
export const GROUND_CASES: { L: number; side: 'roller' | 'fixed' }[] = [
  { L: 4, side: 'roller' },
  { L: 8, side: 'roller' },
  { L: 16, side: 'roller' },
  { L: 32, side: 'roller' },
  { L: 4, side: 'fixed' },
];
/** 見る深さ(基礎の真ん中の下、m) */
export const GROUND_DEPTH = 4;
export const GROUND = { H: 10, b: 2, q: 100, E: 30000, nu: 0.3, ny: 20 };
/** 4つのケースの答え(基礎の真ん中の沈下 mm) */
export const GROUND_RES = GROUND_CASES.map((c) => solveStrip({ ...GROUND, ...c, nx: 4 * c.L }));

const SC = 0.17; // 絵の縮尺(1 m → 0.17)
const AMP = 30; // 沈下の誇張(倍)

export class Ch04Show extends ShowBase {
  info = { phase: -1, k: 0, settle: 0 };
  // 0: 剛域・MPC
  private joint = new THREE.Group();
  private rigid: THREE.Mesh;
  private mpc = new THREE.Group();
  private jTags = [tag('', C.mark, 0.42), tag('', C.red, 0.42), tag('', C.mark, 0.42)];
  // 1: 地盤
  private gLines: THREE.LineSegments;
  private gGeo = new THREE.BufferGeometry();
  private footing = new THREE.Mesh(new THREE.BoxGeometry(2 * GROUND.b * SC, 0.12, 0.6), new THREE.MeshStandardMaterial({ color: '#9aa8bd', metalness: 0.2, roughness: 0.6 }));
  private load = [arrow(C.load), arrow(C.load), arrow(C.load)];
  private sides = new THREE.Group();
  private sideMarks: THREE.Mesh[] = [];
  private gTag = tag('', C.mark, 0.45);
  private sTag = tag('', C.red, 0.45);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-2.2);
    // 柱と梁の交わり(模式図)
    const m = new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.3, roughness: 0.6, transparent: true, opacity: 0.55 });
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3.0, 0.5), m);
    col.position.set(-1.2, 0.5, 0);
    const bm = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.5, 0.4), m);
    bm.position.set(0.5, 1.3, 0);
    // 部材の中心線(要素)
    const lm = new THREE.LineBasicMaterial({ color: '#1f2a44' });
    const lc = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.2, -1.0, 0.3), new THREE.Vector3(-1.2, 2.0, 0.3)]), lm);
    const lb = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.2, 1.3, 0.3), new THREE.Vector3(1.9, 1.3, 0.3)]), lm);
    // 剛域: 柱の中心から柱の面まで(赤)
    this.rigid = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.08), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false, transparent: true }));
    this.rigid.position.set(-1.05, 1.3, 0.3);
    this.joint.add(col, bm, lc, lb, this.rigid);
    // MPC: 板の端の節点を、1つの点に硬くつなぐ
    const nodeM = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.5 });
    const ref = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshStandardMaterial({ color: C.red, emissive: C.red, emissiveIntensity: 0.5 }));
    // 板の端の節点(縦に 6 つ)と、それを硬くつなぐ1点(梁の節点)
    ref.position.set(0.9, -0.45, 0.3);
    this.mpc.add(ref);
    const pts: THREE.Vector3[] = [];
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 0.04), new THREE.MeshStandardMaterial({ color: '#b4bfd0', transparent: true, opacity: 0.6 }));
    plate.position.set(-0.45, -0.45, 0.3);
    this.mpc.add(plate);
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Vector3(0, 0.3 - 0.3 * i, 0.32);
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), nodeM);
      n.position.copy(p);
      this.mpc.add(n);
      pts.push(p.clone(), ref.position.clone());
    }
    this.mpc.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.red })));
    const beamLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.9, -0.45, 0.3), new THREE.Vector3(2.0, -0.45, 0.3)]), new THREE.LineBasicMaterial({ color: '#1f2a44' }));
    this.mpc.add(beamLine);
    this.mpc.position.set(1.2, 0.05, 0);
    // 地盤の網目(変形後)
    this.gLines = new THREE.LineSegments(this.gGeo, new THREE.LineBasicMaterial({ color: '#7c6a46', transparent: true, opacity: 0.7 }));
    this.gLines.frustumCulled = false;
    for (let k = 0; k < 40; k++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#1f2a44' }));
      this.sideMarks.push(s);
      this.sides.add(s);
    }
    this.scene.add(this.joint, this.mpc, ...this.jTags, this.gLines, this.footing, ...this.load, this.sides, this.gTag, this.sTag);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.joint, this.mpc, ...this.jTags, this.gLines, this.footing, ...this.load, this.sides, this.gTag, this.sTag]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    if (this.sceneIndex === 0) this.tickJoint(this.cyc(20), narrow);
    else this.tickGround(this.cyc(38), narrow);
  }

  private tickJoint(t: number, narrow: boolean) {
    this.joint.visible = true;
    const r = ramp(t, 2, 4);
    fade(this.rigid, r);
    const mp = ramp(t, 10, 12);
    this.mpc.visible = mp > 0.02;
    fade(this.mpc, mp);
    const [a, b, c] = this.jTags;
    a.visible = t > 0.5;
    retag(a, '要素は部材の中心線', C.mark, 0.42);
    a.position.set(0.6, 1.8, 0.3);
    b.visible = r > 0.6;
    retag(b, '剛域: 交わる所は硬い区間でつなぐ', C.red, 0.42);
    b.position.set(-0.6, 2.3, 0.3);
    c.visible = mp > 0.6;
    retag(c, 'MPC: いくつもの節点を1点に硬くつなぐ', C.mark, 0.42);
    c.position.set(2.0, -1.35, 0.3);
    this.info.phase = t < 10 ? 0 : t < 16 ? 1 : 2;
    this.caption =
      t < 10
        ? '柱と梁の交わる所は、中心線どうしをつなぐと長すぎる。硬い区間(剛域)で表すことがある'
        : t < 16
          ? '板と梁、要素の種類の違う所は、節点を1点に硬くつなぐ(多点拘束 MPC)'
          : '便利だが、つなぎすぎると接合を実物より硬くする。どこを、どの範囲で硬くしたかを確かめる';
    if (narrow) this.look(0.4, 0.2, 2.8, 2.3, 12, 10);
    else this.look(0.5, 0.2, 3.3, 1.9, 12, 10);
  }

  /** ケース k の網目を描く(左右に映して全体) */
  private drawGround(k: number) {
    const r = GROUND_RES[k];
    const c = GROUND_CASES[k];
    // 32 m は絵に収まらないので、16 m までを描く(側面の印は描かない)
    const nx = Math.min(r.nx, Math.round(16 / r.dx));
    const ny = r.ny;
    const pos: number[] = [];
    const P = (i: number, j: number, sx: number) => {
      const [ux, uy] = r.disp(i, j);
      const x = sx * (i * r.dx + ux * AMP);
      const y = r.yAt(j) + uy * AMP;
      return [x * SC, y * SC];
    };
    // 横と縦の線(表示は 2 本に 1 本)
    for (const sx of [1, -1]) {
      for (let j = 0; j <= ny; j += 2)
        for (let i = 0; i < nx; i++) {
          const a = P(i, j, sx);
          const b = P(i + 1, j, sx);
          pos.push(a[0], a[1], 0, b[0], b[1], 0);
        }
      const step = Math.max(1, Math.round(nx / (c.L * 1)));
      for (let i = 0; i <= nx; i += step)
        for (let j = 0; j < ny; j++) {
          const a = P(i, j, sx);
          const b = P(i, j + 1, sx);
          pos.push(a[0], a[1], 0, b[0], b[1], 0);
        }
    }
    this.gGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.gGeo.computeBoundingSphere();
    // 側面の境界の印(ローラー = 丸 / 固定 = 四角に近い大きな印)
    const m = this.sideMarks;
    let n = 0;
    for (const sx of [1, -1])
      for (let j = 0; j <= ny; j += 2) {
        if (n >= m.length) break;
        const s = m[n++];
        s.visible = true;
        s.visible = c.L <= 16;
        s.position.set(sx * (c.L * SC + 0.05), r.yAt(j) * SC, 0);
        s.scale.setScalar(c.side === 'fixed' ? 1.6 : 1);
        (s.material as THREE.MeshStandardMaterial).color.set(c.side === 'fixed' ? C.red : '#1f2a44');
      }
    for (; n < m.length; n++) m[n].visible = false;
    const top = -r.settleCenter * AMP * SC;
    this.footing.position.set(0, top + 0.06, 0);
    this.load.forEach((a, i) => {
      a.visible = true;
      setArrow(a, (i - 1) * GROUND.b * SC * 0.8, top + 0.75, -0.55);
    });
    return r;
  }

  private tickGround(t: number, narrow: boolean) {
    // 0〜7: L = 4 ローラー / 7〜14: 8 / 14〜21: 16 / 21〜28: 32 / 28〜38: 4 固定
    const k = t < 7 ? 0 : t < 14 ? 1 : t < 21 ? 2 : t < 28 ? 3 : 4;
    this.gLines.visible = this.footing.visible = this.sides.visible = true;
    const r = this.drawGround(k);
    const c = GROUND_CASES[k];
    this.gTag.visible = true;
    retag(this.gTag, `基礎の真ん中の沈下 ${(r.settleCenter * 1000).toFixed(1)} mm`, C.mark, 0.45);
    this.gTag.position.set(0, 1.25, 0);
    this.sTag.visible = true;
    retag(this.sTag, `側面: 基礎の中心から ${c.L} m・${c.side === 'roller' ? 'ローラー(横だけ止める)' : '固定(横も縦も止める)'}`, c.side === 'fixed' ? C.red : '#1f2a44', 0.4);
    this.sTag.position.set(0, -GROUND.H * SC - 0.35, 0);
    this.info.phase = k;
    this.info.k = k;
    this.info.settle = r.settleCenter * 1000;
    this.caption =
      k === 0
        ? '底は硬い層、側面は人工の境界。まず、側面を基礎の近く(中心から 4 m)に置く'
        : k === 1
          ? '側面を遠ざける(8 m)。答えが動いたら、範囲が足りていない'
          : k === 2
            ? '16 m。沈下・沈下の差・深い所の応力を、続けて比べる'
            : k === 3
              ? '32 m でも 16 m とほとんど同じ。この厚さの層では、16 m で落ち着いたと判断できる'
              : '側面が近いままだと、境界の種類(ローラーか固定か)でも答えが大きく変わる';
    if (narrow) this.look(0, -0.75, 2.9, 1.6, 0, 4);
    else this.look(0, -0.55, 3.0, 1.15, 0, 4);
  }
}
