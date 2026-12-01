import * as THREE from 'three';
import { ShowBase, arrow, ramp, setArrow, placeArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 03章の新しい場面(どれも模式図。形と寸法は説明用)。
 * 0: 2D か 3D か — 実物はどれも立体。知りたい応答を断面や平面で表せるなら 2D にできる。
 *    その3つ目の向きの扱い方: 長い擁壁(奥行き方向のひずみ 0 = 平面ひずみ)、薄い板の面内(板厚の向きの応力 0 = 平面応力)、
 *    円筒のタンク(周方向に応答が変わらない = 軸対称)。立体での応答が重要なら 3D を検討
 * 1: 単位奥行き — 擁壁の 1 m の切り出しと、力・断面力の単位
 * 2: 対称で切ってよい条件 — 門形の骨組み。荷重も形も左右対称でも、座屈の形は横に揺れる非対称になりうる
 */

const STEEL = '#b4bfd0';
const CONC = '#c9c2b4';

function mat(color: string, opacity = 1) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.2, roughness: 0.7, transparent: true, opacity });
}

/** L 形の擁壁(押出し)。奥行き方向は z */
export function wallGeometry(depth: number) {
  const s = new THREE.Shape();
  // 底版 2.0 × 0.3、たて壁 0.3 × 1.8(左端から 0.6 の所)
  s.moveTo(0, 0);
  s.lineTo(2.0, 0);
  s.lineTo(2.0, 0.3);
  s.lineTo(0.9, 0.3);
  s.lineTo(0.9, 2.1);
  s.lineTo(0.6, 2.1);
  s.lineTo(0.6, 0.3);
  s.lineTo(0, 0.3);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  g.translate(-1.0, 0, -depth / 2);
  return { g, shape: s };
}

export class Ch03Show extends ShowBase {
  info = { phase: -1 };
  // 0・1: 擁壁
  private wall = new THREE.Mesh(wallGeometry(4.0).g, mat(CONC, 0.55));
  private slice = new THREE.Mesh(wallGeometry(0.5).g, new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.25, transparent: true, opacity: 0.85 }));
  private soil: THREE.Group = new THREE.Group();
  // 0: 板とタンク
  private plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.0, 0.04), mat(STEEL));
  private plateArrows = [arrow(C.load), arrow(C.load)];
  private tank = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.4, 48, 1, true), new THREE.MeshStandardMaterial({ color: STEEL, metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide, transparent: true, opacity: 0.5 }));
  private tankCut = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.4), new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.3, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }));
  private tankAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.8, 8), new THREE.MeshBasicMaterial({ color: '#1f2a44' }));
  private side = arrow(C.red);
  private tags = [0, 1, 2, 3, 4, 5, 6, 7].map(() => tag('', C.mark, 0.42));
  /** 省く3つ目の向きの印: 擁壁の奥行き・板の厚さの矢印、タンクのまわりの輪 */
  private depthArrow = arrow(C.mark);
  private thickArrow = arrow(C.mark);
  private ring = new THREE.Group();
  private plateOut = arrow(C.red);
  // 2: 門形の骨組み
  private portal = new THREE.Group();
  private cols: THREE.Mesh[] = [];
  private beam: THREE.Mesh;
  private loads = [arrow(C.load), arrow(C.load)];
  private symPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 3.2), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.8 }));
  private ghost = new THREE.Group();

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.01);
    // 擁壁の背面の土(左側。模式図)
    // 面が擁壁の面とぴったり重なるとちらつくので、少しだけ離す(右は壁の背面 x = −0.4、下は底版の上 y = 0.3)
    const soil = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.695, 3.96), mat('#d8c9a8', 0.35));
    soil.position.set(-0.405 - 0.69, 0.305 + 1.695 / 2, 0);
    this.soil.add(soil);
    this.slice.position.z = 0;
    // 透ける物どうしは中心が同じだと描く順番がコマごとに入れ替わり、色がちらつく。
    // 透ける覆い(擁壁・土・タンク)は奥行きを書かず先に描き、紫の切り出しをいつも後から重ねる
    for (const o of [this.wall, soil, this.tank]) {
      (o.material as THREE.Material).depthWrite = false;
      o.renderOrder = 1;
    }
    this.slice.renderOrder = this.tankCut.renderOrder = 2;
    this.scene.add(this.wall, this.slice, this.soil, this.plate, ...this.plateArrows, this.tank, this.tankCut, this.tankAxis, this.side, ...this.tags);
    // 3つ目の向きの印。矢印は +y 向きに作られているので、奥行き(+z)へ倒す
    for (const a of [this.depthArrow, this.thickArrow, this.plateOut]) a.rotation.x = Math.PI / 2;
    const rm = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.5, transparent: true });
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.03, 8, 64, Math.PI * 1.55), rm);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 16), rm);
    // 輪の終わり(角度 1.55π)に、まわる向きの矢じり
    const th = Math.PI * 1.55;
    head.position.set(0.95 * Math.cos(th), 0.95 * Math.sin(th), 0);
    head.rotation.z = th;
    this.ring.add(arc, head);
    this.ring.rotation.x = -Math.PI / 2;
    this.scene.add(this.depthArrow, this.thickArrow, this.ring, this.plateOut);
    // 骨組み: 柱 2 本(高さ 2.6)、梁(幅 3.0)
    const cm = mat(STEEL);
    for (const x of [-1.5, 1.5]) {
      // 右の柱は、半分で解く場面で薄くするので、材料を分ける
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.6, 0.12, 1, 24, 1), x > 0 ? mat(STEEL) : cm);
      c.position.set(x, 1.3, 0);
      this.cols.push(c);
      this.portal.add(c);
    }
    this.beam = new THREE.Mesh(new THREE.BoxGeometry(3.12, 0.14, 0.12), cm);
    this.beam.position.set(0, 2.6, 0);
    this.portal.add(this.beam);
    this.symPlane.position.set(0, 1.5, 0.08);
    // 元の形(点線)
    const gm = new THREE.LineDashedMaterial({ color: '#64748b', dashSize: 0.06, gapSize: 0.04 });
    const gl = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.5, 0, 0), new THREE.Vector3(-1.5, 2.6, 0), new THREE.Vector3(1.5, 2.6, 0), new THREE.Vector3(1.5, 0, 0)]);
    const ln = new THREE.Line(gl, gm);
    ln.computeLineDistances();
    this.ghost.add(ln);
    this.scene.add(this.portal, ...this.loads, this.symPlane, this.ghost);
    this.setScene(0);
  }

  private hideAll() {
    for (const o of [this.wall, this.slice, this.soil, this.plate, ...this.plateArrows, this.tank, this.tankCut, this.tankAxis, this.side, ...this.tags, this.portal, ...this.loads, this.symPlane, this.ghost]) o.visible = false;
    for (const o of [this.depthArrow, this.thickArrow, this.ring, this.plateOut]) o.visible = false;
  }

  protected tick() {
    this.hideAll();
    const s = this.sceneIndex;
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickDims(this.cyc(40), narrow);
    else if (s === 1) this.tickDepth(this.cyc(16), narrow);
    else this.tickSym(this.cyc(24), narrow);
  }

  /**
   * 3つの例を横に並べる(擁壁・板・タンク)。40 秒:
   * 0〜9 実物はどれも立体 → 9〜17 擁壁(奥行き)→ 17〜24 板(厚さ)→ 24〜31 タンク(まわり)→ 31〜40 成り立たない例
   */
  private tickDims(t: number, narrow: boolean) {
    const gap = narrow ? 1.95 : 2.55;
    const xs = [-gap, 0, gap];
    // いま話している例(0 擁壁・1 板・2 タンク)。それ以外は薄くする
    const focus = t < 9 ? -1 : t < 17 ? 0 : t < 24 ? 1 : t < 31 ? 2 : 3;
    const lit = (i: number) => (focus < 0 || focus === 3 || focus === i ? 1 : 0.3);
    // 擁壁(縮めて置く)
    const k = 0.75;
    for (const o of [this.wall, this.slice]) {
      o.visible = true;
      o.scale.setScalar(k);
      o.position.set(xs[0], 0, 0);
    }
    this.soil.visible = true;
    this.soil.scale.setScalar(k);
    this.soil.position.set(xs[0], 0, 0);
    fade(this.wall, 0.55 * lit(0));
    fade(this.soil, 0.35 * lit(0));
    // 断面(紫)は、擁壁の話から出す
    fade(this.slice, 0.85 * ramp(t, 10, 12) * lit(0));
    const dIn = ramp(t, 11, 13) * (focus === 0 ? 1 : 0);
    this.depthArrow.visible = dIn > 0.05;
    this.depthArrow.position.set(xs[0] - 0.19, 1.75, -1.45);
    this.setLen(this.depthArrow, 4.1 * dIn);
    // 板(立てて置く): 面内に引く
    this.plate.visible = true;
    this.plate.position.set(xs[1], 0.75, 0);
    fade(this.plate, lit(1));
    const pin = ramp(t, 18, 20) * (focus === 1 || focus === 3 ? 1 : 0);
    this.plateArrows.forEach((a, i) => {
      a.visible = pin > 0.05;
      placeArrow(a, xs[1] + (i ? 0.8 : -0.8), 0.75, 0, (i ? 0.5 : -0.5) * pin, 0);
    });
    const tIn = ramp(t, 19.5, 21) * (focus === 1 ? 1 : 0);
    this.thickArrow.visible = tIn > 0.05;
    this.thickArrow.position.set(xs[1] + 0.45, 1.05, 0.03);
    this.setLen(this.thickArrow, 0.55 * tIn);
    // タンク: 回転の軸と、軸を含む断面
    this.tank.visible = this.tankAxis.visible = true;
    this.tank.position.set(xs[2], 0.72, 0);
    fade(this.tank, 0.5 * lit(2));
    this.tankAxis.position.set(xs[2], 0.9, 0);
    const cut = ramp(t, 25, 27) * (focus === 2 || focus === 3 ? 1 : 0);
    this.tankCut.visible = cut > 0.02;
    fade(this.tankCut, 0.8 * cut);
    this.tankCut.position.set(xs[2] + 0.375, 0.72, 0);
    const rIn = ramp(t, 26, 27.5) * (focus === 2 ? 1 : 0);
    this.ring.visible = rIn > 0.05;
    fade(this.ring, rIn);
    this.ring.position.set(xs[2], 1.55, 0);
    // 成り立たない例: タンクに横からの力、板に面の外への力
    const out = ramp(t, 32, 33) * (1 - ramp(t, 39, 40));
    this.side.visible = out > 0.05;
    placeArrow(this.side, xs[2] - 1.45, 0.9, 0, 0.55 * out, 0);
    this.plateOut.visible = out > 0.05;
    this.plateOut.position.set(xs[1], 0.75, 0.75);
    this.plateOut.rotation.x = -Math.PI / 2;
    this.setLen(this.plateOut, 0.6 * out);
    // 札: 名前は各例の上、説明は印のそば
    const T = this.tags;
    const show = (i: number, on: boolean, txt: string, x: number, y: number, z: number, c: string = C.mark, sz = 0.42) => {
      T[i].visible = on;
      retag(T[i], txt, c, sz);
      T[i].position.set(x, y, z);
    };
    show(0, t < 9, '実物はどれも「立体」(3D)', 0, 2.35, 0, '#1f2a44', 0.46);
    show(1, t >= 4.5 && t < 9, '2D にできる条件は、モデルごとに違う', 0, 2.0, 0, C.mark, 0.4);
    show(2, focus === 0, '平面ひずみ(断面だけを解く)', xs[0], 2.5, 0, C.mark, 0.36);
    show(3, dIn > 0.6, '奥行き: 伸び縮みを 0 とみなす', xs[0] - 0.19, 2.15, 1.6, C.mark, 0.3);
    show(4, focus === 1, '平面応力(面だけを解く)', xs[1], 1.5, 0, C.mark, 0.3);
    show(5, tIn > 0.6, '板厚の向き: 応力を 0 とみなす', xs[1] + 0.5, 1.22, 0.45, C.mark, 0.26);
    show(6, focus === 2, '軸対称(軸を含む断面だけ)', xs[2], 2.2, 0, C.mark, 0.34);
    show(7, rIn > 0.6 || out > 0.5, out > 0.5 ? 'この 2D の仮定では表せない' : '周方向: 応答が同じ', out > 0.5 ? 0 : xs[2], out > 0.5 ? 2.3 : 1.85, out > 0.5 ? 0 : 1.0, out > 0.5 ? C.red : C.mark, out > 0.5 ? 0.38 : 0.32);
    this.info.phase = focus < 0 ? 0 : focus + 1;
    this.caption =
      t < 4.5
        ? '実物はどれも立体。全部を立体のまま細かく切ると、未知数(節点の動き)が多く、計算も確かめも重くなる'
        : t < 9
          ? '知りたい応答を断面や平面で表せるなら、2D で解ける。使える仮定を3つの例で見比べる'
          : t < 17
            ? '長い擁壁の端から離れた所では、奥行き方向の伸び縮みを 0 とみなし、断面だけを解く(平面ひずみ)'
            : t < 24
              ? '薄い板を面の中の向きに引く: 板厚の向きの応力を 0 として、面だけを解く(平面応力)'
              : t < 31
                ? '形・材料・荷重・支えが周方向に同じ円筒で、変形も周方向に同じとみなせるなら、軸を含む断面だけを解く(軸対称)'
                : '円筒を横から押すと軸対称、板を面の外から押すと平面応力の仮定が崩れる。立体での応答が重要なら 3D を検討する';
    // いま話している例へ寄る(擁壁は奥行きが見えるよう斜めから)。はじめと終わりは3つを並べて
    const n = narrow ? 1.3 : 1;
    if (focus === 0) this.look(xs[0] + 0.1, narrow ? 1.3 : 1.05, 1.75 * n, 1.2 * n, 40, 18);
    else if (focus === 1) this.look(xs[1] + 0.1, 0.85, 1.25 * n, 0.85 * n, 58, 12);
    else if (focus === 2) this.look(xs[2], 0.95, 1.5 * n, 1.05 * n, 22, 20);
    else if (narrow) this.look(0, 0.95, 3.0, 1.4, 14, 16);
    else this.look(0, 0.95, 3.75, 1.15, 14, 14);
  }

  /** 奥行きの向きに倒した矢印の長さ(根元は position) */
  private setLen(g: THREE.Group, len: number) {
    const a = Math.abs(len);
    const shaft = g.getObjectByName('shaft')!;
    const head = g.getObjectByName('head')!;
    const sl = Math.max(0.01, a - 0.26);
    shaft.scale.y = sl;
    shaft.position.y = sl / 2;
    head.position.y = sl + 0.13;
    g.scale.setScalar(0.7);
  }

  /** 単位奥行き */
  private tickDepth(t: number, narrow: boolean) {
    this.wall.visible = this.slice.visible = this.soil.visible = true;
    for (const o of [this.wall, this.slice, this.soil]) {
      o.scale.setScalar(1);
      o.position.set(0, 0, 0);
    }
    fade(this.soil, 0.35);
    fade(this.slice, 0.85);
    const s = ramp(t, 2, 5);
    this.slice.position.z = 2.5 * s;
    fade(this.wall, 0.55 - 0.3 * s);
    const tg = this.tags[0];
    tg.visible = s > 0.6;
    retag(tg, '奥行き 1 m を取り出す', C.mark, 0.45);
    tg.position.set(0.4, 2.45, 2.5 * s);
    const u = this.tags[1];
    u.visible = t > 7;
    retag(u, '軸力・せん断力は kN/m、曲げは kN·m/m', C.red, 0.42);
    u.position.set(0.0, 2.9, 2.5 * s);
    this.info.phase = t < 7 ? 0 : 1;
    this.caption = t < 7 ? '平面ひずみの断面では、力の答えは奥行き 1 m あたりの値' : '全体の力にするには奥行きを掛ける(応力と変位は掛けない)。単位の「/m」を見落とさない';
    if (narrow) this.look(0.1, 1.4, 3.0, 2.0, 40, 18, 1.0);
    else this.look(0.1, 1.4, 3.6, 1.7, 40, 16, 1.0);
  }

  /** 対称で切ってよい条件(門形の骨組みの座屈) */
  private tickSym(t: number, narrow: boolean) {
    this.portal.visible = true;
    this.ghost.visible = true;
    // 0〜8: 対称な荷重で、半分で解く / 8〜: 本当の座屈は横に揺れる形
    const half = ramp(t, 2, 4) * (1 - ramp(t, 9, 10));
    const sway = ramp(t, 11, 15);
    this.symPlane.visible = half > 0.05;
    fade(this.symPlane, 0.8 * half);
    // 右半分を薄く(半分で解く)
    (this.cols[1].material as THREE.MeshStandardMaterial).opacity = 1;
    for (const c of this.cols) c.visible = true;
    this.cols[1].visible = true;
    fade(this.cols[1], 1 - 0.75 * half);
    // 横に揺れる座屈の形(模式図): 柱の上が横へ dx、柱は S 字でなく片持ちに近い形
    const dx = 0.45 * sway;
    for (const [i, c] of this.cols.entries()) {
      const g = c.geometry as THREE.BufferGeometry;
      const base = (c.userData.base ??= Float32Array.from(g.attributes.position.array as Float32Array)) as Float32Array;
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) {
        const y = base[k * 3 + 1] + 1.3; // 0〜2.6
        const f = y / 2.6;
        p.setX(k, base[k * 3] + dx * (3 * f * f - 2 * f * f * f));
      }
      p.needsUpdate = true;
      void i;
    }
    this.beam.position.x = dx;
    this.loads.forEach((a, i) => {
      a.visible = true;
      setArrow(a, (i ? 1.5 : -1.5) + dx, 3.35, -0.6);
    });
    const tg = this.tags[0];
    tg.visible = half > 0.5;
    retag(tg, '対称の線(ここで切って半分を解く)', C.mark, 0.42);
    tg.position.set(0, 3.25, 0);
    const tb = this.tags[1];
    tb.visible = sway > 0.5;
    retag(tb, '横に揺れる座屈: 左右で同じ形ではない', C.red, 0.42);
    tb.position.set(dx + 0.2, 3.0, 0);
    this.info.phase = t < 9 ? 0 : t < 16 ? 1 : 2;
    this.caption =
      t < 9
        ? '形・支え・材料・荷重が左右対称なら、半分だけ解ける(切り口に対称の条件)'
        : t < 16
          ? 'でも、押された骨組みの座屈は、横に揺れる左右非対称の形が先に来ることがある'
          : '半分のモデルは対称の形しか許さない。座屈・揺れ・ひび割れの集中を見るときは全体で';
    if (narrow) this.look(0.1, 1.6, 2.4, 2.1, 10, 10);
    else this.look(0.2, 1.6, 3.0, 1.9, 10, 10);
  }
}
