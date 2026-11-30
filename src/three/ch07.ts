import * as THREE from 'three';
import { ShowBase, arrow, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { CrackSet, concreteTexture, crackTube, growCrack, ringCrack, soilTexture, surfaceCrack, vertCrack } from './crack.ts';

/**
 * 07章の新しい場面(どれも模式図。曲線の形は説明用で、特定の材料の値ではない)。
 * 0: 履歴 — 鋼の棒を引いて戻す(除荷で伸びが残る)、押し引きを繰り返すとループを描く
 * 1: コンクリート — 圧縮は頂上の後に下がる(軟化)。大きなひびは頂上のあたりでほぼ一度に現れ、頂上の後に開く。
 *    壊れ方は端の条件で変わる: 端が滑る(摩擦なし)なら押す向きに沿って縦に割れ、ふつうの試験(加圧板の摩擦で端が拘束)なら
 *    上下に円錐が残り斜めに割れる。引張は小さな力で、引く向きと直角にぐるりと割れる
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

const SX = -1.25; // 試験体を置く x
const SY = 0.25; // 試験体の中心の高さ
const UP = new THREE.Vector3(0, 1, 0);

/** 矢印を根元 base から向き dir(長さつき)へ置く(どの向きでも) */
function aimArrow(g: THREE.Group, base: THREE.Vector3, dir: THREE.Vector3) {
  const a = dir.length();
  g.visible = a > 0.04;
  if (!g.visible) return;
  g.position.copy(base);
  g.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
  const shaft = g.getObjectByName('shaft')!;
  const head = g.getObjectByName('head')!;
  const sl = Math.max(0.01, a - 0.26);
  shaft.scale.y = sl;
  shaft.position.y = sl / 2;
  head.position.y = sl + 0.13;
}

/** 試験体の上下の端に、引く(外向き)・押す(内向き)の矢印。s > 0 で引く。len は矢印の長さ */
function endArrows(top: THREE.Group, bot: THREE.Group, yTop: number, yBot: number, s: number, len: number, x = SX) {
  const g = 0.05;
  if (s >= 0) {
    aimArrow(top, new THREE.Vector3(x, yTop + g, 0), new THREE.Vector3(0, len, 0));
    aimArrow(bot, new THREE.Vector3(x, yBot - g, 0), new THREE.Vector3(0, -len, 0));
  } else {
    aimArrow(top, new THREE.Vector3(x, yTop + g + len, 0), new THREE.Vector3(0, -len, 0));
    aimArrow(bot, new THREE.Vector3(x, yBot - g - len, 0), new THREE.Vector3(0, len, 0));
  }
}
/** 押す場面で円柱を2本並べる x(左 = 端が滑る、右 = 端を拘束) */
const XA = -1.85;
const XB = -0.75;

const STEEL = new THREE.Color('#b4bfd0');
const TENS = new THREE.Color('#ea580c');
const COMP = new THREE.Color('#0284c7');

export class Ch07Show extends ShowBase {
  info = { phase: -1 };
  private g = new Graph(2.4, 1.6, 0.9, 0.55);
  // 0: 鋼の棒
  private bar: THREE.Mesh;
  private barBase: Float32Array;
  private barMat = new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.5, roughness: 0.4 });
  // 1: コンクリートの円柱の供試体と、ひび
  private conc = new THREE.Group();
  /** 右の円柱(端を拘束したふつうの試験) */
  private concB = new THREE.Group();
  private vSet: CrackSet;
  private coneSet: CrackSet;
  private rCracks: THREE.Mesh[] = [];
  /** 端が滑る円柱の、加圧板との間の滑る板(白) */
  private slip: THREE.Mesh[] = [];
  /** 残る円錐の輪郭(点線) */
  private coneLine!: THREE.Group;
  // 2: 土の試料(まわりを膜で包み、上下に台。まわりから押さえ、上から押す)
  private soil = new THREE.Group();
  private press: THREE.Group[] = [];
  private axial = arrow(C.load);
  // 上下の端の力の矢印(0・1 の場面)
  private ends = [arrow(C.load), arrow(C.load), arrow(C.load), arrow(C.load)];
  private tags = [tag('', C.mark, 0.4), tag('', C.red, 0.4), tag('', '#1f2a44', 0.4), tag('', '#1f2a44', 0.4)];

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // グラフの縦の軸(負の側)が床に潜らないよう、床を少し下げる
    this.addFloor(-1.45);
    this.g.group.position.set(0.2, -0.4, 0);
    const bg = new THREE.CylinderGeometry(0.13, 0.13, 1.3, 32, 20);
    this.barBase = Float32Array.from(bg.attributes.position.array as Float32Array);
    this.bar = new THREE.Mesh(bg, this.barMat);
    this.bar.position.set(SX, SY, 0);
    // コンクリート: 骨材の粒が見える円柱(半径 0.32、高さ 1.3)
    const R = 0.32;
    const H = 1.3;
    const tex = concreteTexture();
    tex.repeat.set(2, 1.5);
    const cm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 48), cm);
    this.conc.add(cyl);
    this.concB.add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 48), cm));
    // 上下の鋼の加圧板。左は板との間に滑る板(白)を挟む
    const pm = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.4 });
    for (const g of [this.conc, this.concB])
      for (const sy of [1, -1]) {
        const pl = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.07, R + 0.07, 0.06, 48), pm);
        pl.position.y = sy * (H / 2 + 0.03 + (g === this.conc ? 0.016 : 0));
        g.add(pl);
      }
    for (const sy of [1, -1]) {
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.016, 48), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 }));
      sl.position.y = sy * (H / 2 + 0.008);
      this.slip.push(sl);
      this.conc.add(sl);
    }
    // 押したとき、端が滑る: 押す向きに沿って縦に割れる(全高に4本)
    const radii = [0.004, 0.007, 0.011];
    this.vSet = new CrackSet([0, 1, 2, 3].map((i) => vertCrack(R, 0.4 + (i * Math.PI) / 2, H / 2 - 0.02, -H / 2 + 0.02, 0.04, 31 + i)), '#1f2a44', radii);
    this.conc.add(this.vSet.group);
    // 押したとき、端を拘束: 上下から斜めに走るひび(上と下で向きが逆)= 上下に円錐が残る壊れ方。真ん中に縦のひび
    const cone: THREE.Vector3[][] = [];
    // 斜めのひび: 端の近くから真ん中の高さへ、約 60° の傾き。上半分と下半分で向きが逆(砂時計の形)
    for (let k = 0; k < 6; k++) {
      const th = (k * Math.PI) / 3 + 0.3;
      cone.push(surfaceCrack(R, th, H / 2 - 0.03, th + 1.15, 0.0, 0.012, 61 + k));
      cone.push(surfaceCrack(R, th + 0.5, -H / 2 + 0.03, th + 1.65, 0.0, 0.012, 71 + k));
    }
    this.coneSet = new CrackSet(cone, '#1f2a44', radii);
    this.concB.add(this.coneSet.group);
    // 残る円錐の輪郭(手前の面に点線)。上と下の端から、真ん中の少し手前に頂点
    const ch = 0.55;
    const cl = new THREE.Group();
    for (const [x1, y1, x2, y2] of [
      [-R, H / 2, 0, H / 2 - ch],
      [0, H / 2 - ch, R, H / 2],
      [-R, -H / 2, 0, -H / 2 + ch],
      [0, -H / 2 + ch, R, -H / 2],
    ]) {
      const m = crackTube([new THREE.Vector3(x1, y1, R + 0.03), new THREE.Vector3(x2, y2, R + 0.03)], 0.009, C.red);
      (m.material as THREE.MeshStandardMaterial).transparent = true;
      cl.add(m);
    }
    this.coneLine = cl;
    this.concB.add(cl);
    // 引いたとき: 引く向きと直角に、ぐるりと一周割れる(2 本)
    for (const [y, sd] of [
      [0.12, 51],
      [-0.28, 57],
    ] as const) {
      const c = crackTube(ringCrack(R, y, 0.035, sd, 0.6), 0.009);
      this.rCracks.push(c);
      this.conc.add(c);
    }
    this.conc.position.set(SX, SY, 0);
    // 土: 粒の模様の円柱 + 薄い膜 + 上の載荷板・下の台
    const stex = soilTexture();
    stex.repeat.set(2, 1.5);
    const sH = 1.1;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, sH, 48), new THREE.MeshStandardMaterial({ map: stex, roughness: 1 }));
    const mem = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.012, R + 0.012, sH, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#1f2a44', transparent: true, opacity: 0.18, roughness: 0.3, depthWrite: false }));
    const plateM = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.4 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.04, R + 0.04, 0.08, 48), plateM);
    cap.position.y = sH / 2 + 0.04;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.1, 48), plateM);
    ped.position.y = -sH / 2 - 0.05;
    this.soil.add(body, mem, cap, ped);
    this.soil.position.set(SX, SY, 0);
    for (let i = 0; i < 8; i++) this.press.push(arrow(C.load));
    for (const a of [...this.press, this.axial, ...this.ends]) a.scale.set(0.75, 1, 0.75);
    this.scene.add(this.g.group, this.bar, this.conc, this.concB, this.soil, ...this.press, this.axial, ...this.ends, ...this.tags);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.bar, this.conc, this.concB, this.soil, ...this.press, this.axial, ...this.ends, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickHist(this.cyc(26));
    else if (s === 1) this.tickConc(this.cyc(27));
    else this.tickSoil(this.cyc(20));
    // スマホは狭いので、グラフのそばの補足の札は出さない(語りに同じことがある)
    if (narrow) this.tags[1].visible = false;
    // 履歴のループは下(負の応力)まで描くので、絵を少し下まで入れる
    const cy = s === 0 ? 0.05 : s === 1 ? 0.4 : 0.3;
    if (narrow) this.look(-0.1, cy, 2.4, s === 0 ? 1.85 : s === 1 ? 1.75 : 1.6, 6, 6);
    else this.look(-0.2, cy, 2.7, s === 0 ? 1.55 : s === 1 ? 1.45 : 1.3, 6, 6);
  }

  /** 棒の伸び(絵)。返り値は上の端・下の端の高さ */
  private stretch(e: number) {
    const p = this.bar.geometry.attributes.position as THREE.BufferAttribute;
    const k = 1 + 0.35 * e;
    for (let i = 0; i < p.count; i++) p.setY(i, this.barBase[i * 3 + 1] * k);
    p.needsUpdate = true;
    return [SY + 0.65 * k, SY - 0.65 * k];
  }

  private tickHist(t: number) {
    this.bar.visible = true;
    const mono = t < 12;
    this.g.setCurves(mono ? 'mono' : 'loop', mono ? [{ pts: MONO, color: '#1f2a44' }] : [{ pts: MONO, color: '#94a3b8', dashed: true }, { pts: LOOP, color: '#1f2a44' }]);
    const f = mono ? ramp(t, 1, 10) : ramp(t, 13, 24);
    const pts = mono ? MONO : LOOP;
    this.g.draw(mono ? 0 : 1, f);
    this.g.at(pts, f);
    const [e, sg] = pts[Math.min(pts.length - 1, Math.floor(f * (pts.length - 1)))];
    const [yT, yB] = this.stretch(e);
    // 力の矢印: 引くと外向き、押すと内向き。長さは応力に比例。棒の色も応力(引張はオレンジ、圧縮は青)
    endArrows(this.ends[0], this.ends[1], yT, yB, sg, 0.62 * (Math.abs(sg) / 0.6));
    this.barMat.color.copy(STEEL).lerp(sg >= 0 ? TENS : COMP, Math.min(1, Math.abs(sg) / 0.6));
    retag(this.g.xl, 'ひずみ', '#55637b', 0.36);
    retag(this.g.yl, '応力', '#55637b', 0.36);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, mono ? '引いて戻すと、伸びが残る' : '押し引きでループを描く', C.mark, 0.4);
    a.position.set(0.9, 1.6, 0);
    b.visible = Math.abs(sg) > 0.05;
    retag(b, sg >= 0 ? '引く(引張)' : '押す(圧縮)', sg >= 0 ? '#c2410c' : '#0369a1', 0.36);
    b.position.set(SX + 0.62, SY, 0);
    this.info.phase = mono ? 0 : 1;
    this.caption = mono
      ? '鋼を引いて降伏させ、戻すと、まっすぐ下がって伸びが残る(除荷)'
      : '地震のように押し引きを繰り返すと、同じ最大の伸びでも、残る変形や傷み方が履歴で変わる';
  }

  private tickConc(t: number) {
    this.conc.visible = true;
    const comp = t < 15;
    const nar = this.aspect < 1.2;
    this.g.setCurves('conc', [
      { pts: CONC_C, color: '#0284c7' },
      { pts: CONC_T, color: '#ea580c' },
    ]);
    const f = comp ? ramp(t, 1, 12) : 1;
    const ft = comp ? 0 : ramp(t, 16, 22);
    this.g.draw(0, f);
    this.g.draw(1, ft);
    const cur = comp ? CONC_C : CONC_T;
    const fc = comp ? f : ft;
    this.g.at(cur, fc);
    const sg = cur[Math.min(cur.length - 1, Math.floor(fc * (cur.length - 1)))][1];
    retag(this.g.xl, 'ひずみ(縮み →)', '#55637b', 0.36);
    retag(this.g.yl, '応力(圧縮 ↑)', '#55637b', 0.36);
    const yT = SY + 0.65 + 0.08;
    const yB = SY - 0.65 - 0.08;
    const [a, b, c, d] = this.tags;
    if (comp) {
      // 押す: 2本を並べる。左 = 端が滑る(縦に割れる)、右 = 端を拘束(円錐形・斜め)。同じ曲線で押す
      this.concB.visible = true;
      this.conc.position.set(XA, SY, 0);
      this.concB.position.set(XB, SY, 0);
      for (const sl of this.slip) sl.visible = true;
      endArrows(this.ends[0], this.ends[1], yT, yB, -1, 0.55 * (sg / 0.85), XA);
      endArrows(this.ends[2], this.ends[3], yT, yB, -1, 0.55 * (sg / 0.85), XB);
      // 大きなひびは、頂上(f ≒ 0.35)の手前から頂上のあたりで、全高にほぼ一度に現れ、頂上の後に開いていく
      const appear = ramp(f, 0.3, 0.36);
      const open = ramp(f, 0.36, 0.8);
      this.vSet.set(appear, open);
      this.coneSet.set(appear, open);
      // 頂上の後、ひびが開いてくると、残る円錐の形を点線で
      const cn = ramp(f, 0.55, 0.7);
      fade(this.coneLine, 0.85 * cn);
      c.visible = d.visible = true;
      retag(c, nar ? '滑る → 縦割れ' : '端が滑る → 縦に割れる', '#1f2a44', 0.3);
      c.position.set(XA, 1.72, 0);
      retag(d, nar ? '拘束 → 円錐形' : f > 0.55 ? '端を拘束 → 上下に円錐が残る' : '端を拘束 → 円錐形・斜め', '#1f2a44', 0.3);
      d.position.set(XB, nar ? 1.45 : 1.72, 0);
    } else {
      // 引く: 1本だけ(別の円柱)
      this.conc.position.set(SX, SY, 0);
      for (const sl of this.slip) sl.visible = false;
      endArrows(this.ends[0], this.ends[1], yT, yB, 1, 0.55 * Math.min(1, (4 * Math.abs(sg)) / 0.36));
      this.vSet.set(0, 0);
      c.visible = true;
      retag(c, ft > 0.25 ? (nar ? 'ぐるりと割れる' : '引く向きと直角に、ぐるりと割れる') : nar ? '引く' : '別の円柱を引く', '#1f2a44', 0.34);
      c.position.set(SX, SY + 1.15, 0);
    }
    // 引いたとき: 引張の頂上(ft ≒ 0.2)で、ぐるりと一周のひびがほぼ一度に回り込む
    this.rCracks.forEach((m, i) => growCrack(m, comp ? 0 : ramp(ft, 0.2 + 0.05 * i, 0.3 + 0.05 * i)));
    a.visible = true;
    retag(a, comp ? '圧縮: 頂上の後に下がる' : '引張: すぐ割れる', comp ? '#0284c7' : C.red, 0.4);
    a.position.set(1.1, 1.55, 0);
    b.visible = !comp && t > 20;
    retag(b, 'ひび割れの表し方が効く', C.red, 0.38);
    b.position.set(1.1, -1.05, 0);
    this.info.phase = comp ? (f < 0.3 ? 0 : 2) : 1;
    this.caption = comp
      ? f < 0.3
        ? '同じコンクリートの円柱を2本押す。左は端が滑る(加圧板との間に滑る板)、右はふつうの試験(加圧板の摩擦で端が広がれない)'
        : f < 0.5
          ? '頂上のあたりで、内部の細かいひびがつながり、大きなひびがほぼ一度に現れる'
          : '頂上の後、ひびが開いて力が下がる(軟化)。端が滑れば縦に割れ、端が拘束されれば上下に円錐が残る。壊れ方は端の条件で変わる'
      : '引張には弱く、圧縮の 1 割ほどで、引く向きと直角にぐるりと割れる。割れた後に力がどう伝わるかの仮定が、結果に効く';
  }

  private tickSoil(t: number) {
    this.soil.visible = true;
    const k = t < 10 ? 0 : 1;
    this.g.setCurves('soil', [
      { pts: soil(0.55), color: '#a16207' },
      { pts: soil(1.0), color: '#1f2a44' },
    ]);
    const f = k ? ramp(t, 10, 17) : ramp(t, 1, 8);
    this.g.draw(0, ramp(t, 1, 8));
    this.g.draw(1, k ? f : 0);
    this.g.at(k ? soil(1.0) : soil(0.55), f);
    retag(this.g.xl, 'ひずみ', '#55637b', 0.36);
    retag(this.g.yl, 'せん断の応力', '#55637b', 0.36);
    // まわりから押さえる矢印(拘束圧): 大きいほど長い。8 方向から中心へ
    const L = k ? 0.5 : 0.28;
    const R = 0.32;
    this.press.forEach((p, i) => {
      const th = (i / 8) * Math.PI * 2 + 0.2;
      const d = new THREE.Vector3(-Math.cos(th), 0, -Math.sin(th));
      const base = new THREE.Vector3(SX + Math.cos(th) * (R + 0.06 + L), SY, Math.sin(th) * (R + 0.06 + L));
      aimArrow(p, base, d.multiplyScalar(L));
    });
    // 上から押す矢印: 押すほど、土の中にずらす力(せん断)が生じる
    const La = 0.25 + 0.4 * f;
    const capTop = SY + 0.55 + 0.08;
    aimArrow(this.axial, new THREE.Vector3(SX, capTop + 0.05 + La, 0), new THREE.Vector3(0, -La, 0));
    const [a, , c] = this.tags;
    a.visible = true;
    retag(a, k ? '強く押さえる → 硬く強い' : '弱く押さえる', '#1f2a44', 0.4);
    a.position.set(1.0, 1.6, 0);
    c.visible = true;
    retag(c, '土の試料: まわりから押さえ、上から押す', '#7c4a12', 0.34);
    c.position.set(SX, -0.75, 0.6);
    this.info.phase = k;
    this.caption = k
      ? '地盤は、まわりから押さえる力(拘束圧)で硬さも強さも変わる。深さで性質が変わる'
      : '地盤は、ひずみが大きくなるほど硬さが下がる(曲がっていく曲線)。小さな揺れと大きな揺れで同じ硬さは使えない';
  }
}
