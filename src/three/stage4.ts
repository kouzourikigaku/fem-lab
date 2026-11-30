import * as THREE from 'three';
import { amp, iterate } from '../physics/geom.ts';
import { ShowBase, arrow, placeArrow, ramp, setArrow, tube } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像4「形」: 微小変位 ⇔ 大変形。根元を固定した柱を2本並べ(左 = 微小変位、右 = 大変形)、同じ横の力 H と押す力 P をかける。
 *  0 同じ柱を2通りで解く → 1 なぜ増える(右は P の通り道が Δ ずれて根元に P×Δ。左は動く前の形なので腕は 0)
 *  → 2 曲がる → 曲げが増える → もっと曲がる(繰り返し。P が座屈の力を超えると止まらない)
 *  → 3 押すほどずれやすい(倍率のグラフ)→ 4 解析への影響(微小変位はずれも曲げも小さく見積もる)
 *  → 5 呼び名(報告書の「P-Δ効果を考慮」、P-Δ と P-δ)→ 6 実験室
 * ずれは誇張(H だけのずれ Δ0 を絵で 0.35)。倍率と曲げモーメントは計算値(弾性の厳密な解)。
 * 微小変位と大変形の柱を横に並べて比べる。
 */

const LH = 4; // 柱の高さ(絵)
const D0 = 0.35; // Δ0 の絵の長さ

/** 片持ちの柱の形(上のずれを 1): (3ξ² − ξ³)/2 */
const shape = (xi: number) => (3 * xi * xi - xi ** 3) / 2;

/** 横にたわむ柱(箱を高さ方向に細かく分けて動かす) */
class Column {
  group = new THREE.Group();
  mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(w = 0.28, color = '#b4bfd0') {
    const g = new THREE.BoxGeometry(w, LH, w, 1, 40, 1);
    g.translate(0, LH / 2, 0);
    this.base = new Float32Array(g.attributes.position.array as Float32Array);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.45, transparent: true }));
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
  }
  /** 上のずれ d(絵)。f(ξ) は形 */
  update(d: number, f: (xi: number) => number = shape) {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const y = this.base[i * 3 + 1];
      pa[i * 3] = this.base[i * 3] + d * f(y / LH);
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/**
 * 根元を回す力(曲げモーメント)の目印: 時計回りの弧の矢印。柱の頭を右へ倒す向き。
 * 弧は上を左から右へ回り、矢じりは右の終わりで下を向く。set(f) で弧の長さを曲げの大きさに合わせる(0〜1)
 */
class MomentArc {
  group = new THREE.Group();
  private m: THREE.MeshBasicMaterial;
  private t: THREE.Mesh;
  private head: THREE.Mesh;
  private last = -1;
  constructor(
    private r: number,
    color: string,
  ) {
    this.m = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true });
    this.t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 8, 40, Math.PI), this.m);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 12), this.m);
    this.group.add(this.t, this.head);
    this.set(0.6);
  }
  set(f: number) {
    const k = Math.max(0, Math.min(1, f));
    if (Math.abs(k - this.last) < 0.01) return;
    this.last = k;
    // 弧は上半分の中で伸ばす(右の終わりは水平まで。下へ回り込むと床に潜る)
    const span = Math.PI * (0.3 + 0.7 * k);
    const end = Math.PI / 2 - span / 2; // 時計回りの終わり(右)
    this.t.geometry.dispose();
    this.t.geometry = new THREE.TorusGeometry(this.r, 0.035, 8, 40, span);
    this.t.rotation.z = end;
    this.head.position.set(this.r * Math.cos(end), this.r * Math.sin(end), 0);
    // 時計回りの向き(角度 end での接線)へ
    this.head.rotation.z = end + Math.PI;
  }
}

/** 線(点線も)を2点で置く */
function seg(color: string, dashed = false) {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1, 0)]);
  const m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.1, gapSize: 0.07, toneMapped: false }) : new THREE.LineBasicMaterial({ color, toneMapped: false });
  return new THREE.Line(geo, m);
}
function setSeg(l: THREE.Line, a: THREE.Vector3, b: THREE.Vector3) {
  const p = l.geometry.attributes.position as THREE.BufferAttribute;
  p.setXYZ(0, a.x, a.y, a.z);
  p.setXYZ(1, b.x, b.y, b.z);
  p.needsUpdate = true;
  l.computeLineDistances();
}

export interface Lab4 {
  p: number;
  h: number;
}

/** 柱1本と、力の矢印・P の通り道・腕・根元を回す力の弧・札 */
class ColRig {
  group = new THREE.Group();
  col = new Column();
  private base: THREE.Mesh;
  private Harrow = arrow(C.load);
  private Parrow = arrow(C.load);
  private Htag = tag('横の力 H', C.load, 0.55);
  private Ptag = tag('押す力 P', C.load, 0.55);
  private orig = seg('#334155', true);
  private pLine = seg(C.mark, true);
  private arm = seg(C.mark);
  private armTag = tag('腕 Δ', C.mark, 0.6);
  private arcHLm = new MomentArc(0.55, '#fb923c');
  private arcPDm = new MomentArc(0.8, C.tens);
  private arcHL = this.arcHLm.group;
  private arcPD = this.arcPDm.group;
  private arcTagHL = tag('H × L', '#c2410c', 0.7);
  private arcTagPD = tag('+ P × Δ', C.tens, 0.75);
  title: THREE.Sprite;
  ghosts: THREE.Mesh[] = [];
  ghostTags: THREE.Sprite[] = [];
  constructor(title: string, color: string) {
    this.title = tag(title, color, 0.75);
    this.base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 1.0), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 }));
    // 台座は床の上に(床と同じ高さの面はちらつく)
    this.base.position.y = 0.15;
    this.col.group.position.y = 0.3;
    for (const a of [this.Harrow, this.Parrow]) a.scale.set(1.4, 1, 1.4);
    this.group.add(this.col.group, this.base, this.Harrow, this.Parrow, this.Htag, this.Ptag, this.orig, this.pLine, this.arm, this.armTag, this.arcHL, this.arcPD, this.arcTagHL, this.arcTagPD, this.title);
    for (let i = 0; i < 6; i++) {
      const g = tube(
        Array.from({ length: 21 }, (_, k) => new THREE.Vector3(0, (LH * k) / 20, 0)),
        0.03,
        C.mark,
        0.6,
      );
      (g.material as THREE.MeshStandardMaterial).transparent = true;
      g.position.y = 0.3;
      this.ghosts.push(g);
      const t = tag('', C.mark, 0.5);
      this.ghostTags.push(t);
      this.group.add(g, t);
    }
  }
  /** d: 上のずれ(絵)、P・H: 力の見え方、mHL・mPD: 根元の弧の見え方、armA: P の通り道と腕の見え方、armD: 腕の長さ(微小変位は 0) */
  pose(d: number, P: number, H: number, mHL: number, mPD: number, armA: number, armD = d) {
    const y0 = 0.3;
    const top = y0 + LH;
    this.col.update(d);
    this.Harrow.rotation.set(0, 0, 0);
    placeArrow(this.Harrow, d + 0.2, top - 0.05, 0, 0.9 * H, 0);
    this.Harrow.visible = H > 0.02;
    this.Htag.visible = H > 0.3;
    this.Htag.position.set(d + 0.75, top + 0.3, 0);
    setArrow(this.Parrow, d, top + 0.25 + 1.0 * P, -1.0 * P);
    this.Parrow.visible = P > 0.02;
    this.Ptag.visible = P > 0.3;
    this.Ptag.position.set(d - 0.85, top + 0.95, 0);
    setSeg(this.orig, new THREE.Vector3(0, y0, -0.2), new THREE.Vector3(0, top, -0.2));
    // P の通り道(点線)と、根元での腕の長さ
    this.pLine.visible = armA > 0.02;
    this.arm.visible = armA > 0.02 && Math.abs(armD) > 0.01;
    fade(this.pLine, armA);
    fade(this.arm, armA);
    setSeg(this.pLine, new THREE.Vector3(armD, top, 0.25), new THREE.Vector3(armD, y0 + 0.05, 0.25));
    setSeg(this.arm, new THREE.Vector3(0, y0 + 0.05, 0.25), new THREE.Vector3(armD, y0 + 0.05, 0.25));
    this.armTag.visible = armA > 0.6;
    retag(this.armTag, Math.abs(armD) > 0.01 ? '腕 Δ' : '腕 0(動く前の形)', C.mark, 0.6);
    this.armTag.position.set(Math.abs(armD) > 0.01 ? armD / 2 + 0.3 : 0.2, y0 - 0.45, 0.3);
    this.arcHL.position.set(0, y0 + 0.35, 0.35);
    this.arcPD.position.set(0, y0 + 0.35, 0.35);
    // H × L は一定。P × Δ の弧は、ずれ Δ が増えるほど長く(根元の曲げが増える)
    this.arcHLm.set(0.45);
    this.arcPDm.set(Math.abs(armD) / (D0 * 3.2));
    fade(this.arcHL, mHL);
    fade(this.arcPD, mPD);
    this.arcTagHL.visible = mHL > 0.6;
    this.arcTagHL.position.set(-1.15, y0 + 0.4, 0.4);
    this.arcTagPD.visible = mPD > 0.6;
    this.arcTagPD.position.set(-1.35, y0 + 1.2, 0.4);
    this.title.position.set(0, top + 1.75, 0);
    for (const g of this.ghosts) g.visible = false;
    for (const t of this.ghostTags) t.visible = false;
  }
}

/** 片持ちの柱の弾性の厳密な倍率を、絵に収まるよう縮める(倍率 3 を超える所は対数で) */
const shownAmp = (a: number) => (a <= 3 ? a : 3 + Math.log(a / 3) * 1.5);

export class Stage4Show extends ShowBase {
  /** 左 = 微小変位(線形)、右 = 大変形(形の非線形) */
  private L = new ColRig('微小変位(線形)', '#334155');
  private R = new ColRig('大変形(形の非線形)', C.mark);
  /** 呼び名の場面: 門形の骨組み(P-Δ)と、両端ピンの柱(P-δ) */
  private frameG = new THREE.Group();
  private frameRods: THREE.Mesh[] = [];
  private pinCol = new THREE.Group();
  private pinRod: THREE.Mesh | null = null;
  private nameTags = [tag('P-Δ: 骨組み全体の傾き', C.mark, 0.6), tag('P-δ: 部材のたわみ', C.mark, 0.6)];
  private frameP: THREE.Group[] = [];
  info = { phase: -1, p: 0, it: [] as number[], n: 0, amp: 1, stiff: 1 };
  lab: Lab4 = { p: 0.5, h: 1 };
  static XL = -2.1;
  static XR = 2.1;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.L.group.position.x = Stage4Show.XL;
    this.R.group.position.x = Stage4Show.XR;
    this.scene.add(this.L.group, this.R.group);
    // 門形の骨組み(柱2本 + 梁)
    const rm = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.4, roughness: 0.5 });
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1, 0.16), rm);
      this.frameRods.push(m);
      this.frameG.add(m);
    }
    for (let k = 0; k < 2; k++) {
      const a = arrow(C.load);
      a.scale.set(1.1, 1, 1.1);
      this.frameP.push(a);
      this.frameG.add(a);
    }
    this.scene.add(this.frameG, this.pinCol, ...this.nameTags);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  private hide() {
    this.L.group.visible = this.R.group.visible = false;
    this.frameG.visible = false;
    this.pinCol.visible = false;
    for (const t of this.nameTags) t.visible = false;
  }

  /** 2本を出して置く。p: 押す力(座屈の力を 1)、H: 横の力、k: 誇張の倍率 */
  private poseBoth(p: number, Pshow: number, H: number, opt: { mHL: number; mPD: number; armA: number; k?: number; rAmp?: number }) {
    this.L.group.visible = this.R.group.visible = true;
    const k = opt.k ?? 1;
    const dL = D0 * H * k;
    const dR = D0 * H * k * shownAmp(opt.rAmp ?? amp(p));
    this.L.pose(dL, Pshow, H, opt.mHL, 0, opt.armA, 0);
    this.R.pose(dR, Pshow, H, opt.mHL, opt.mPD, opt.armA, dR);
    return dR;
  }

  private lookBoth(narrow: boolean, az = 8, el = 10) {
    // スマホは左上のカードを避けて、柱を画面の下寄りに
    if (narrow) this.look(0, 2.8, 3.6, 4.8, az, el);
    else this.look(-0.3, 2.9, 4.6, 3.2, az, el);
  }

  protected tick() {
    const s = this.sceneIndex;
    const c = this.clock;
    this.hide();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickSame(this.cyc(22, c), narrow);
    else if (s === 1) this.tickArm(this.cyc(24, c), narrow);
    else if (s === 2) this.tickIter(this.cyc(32, c), narrow);
    else if (s === 3) this.tickMore(this.cyc(22, c), narrow);
    else if (s === 4) this.tickEffect(this.cyc(22, c), narrow);
    else if (s === 5) this.tickNames(this.cyc(26, c), narrow);
    else this.tickLab(narrow);
  }

  // 0 同じ柱を2通りで解く
  private tickSame(t: number, narrow: boolean) {
    const H = ramp(t, 1.5, 3.5);
    const P = ramp(t, 9, 11);
    const p = 0.5 * P;
    this.poseBoth(p, P, H, { mHL: ramp(t, 4, 5.5), mPD: 0, armA: 0 });
    this.info.phase = t < 9 ? 0 : t < 13 ? 1 : 2;
    this.info.p = p;
    this.info.amp = amp(p);
    this.caption =
      t < 1.5
        ? '同じ柱を、左は微小変位、右は大変形の解析で解く'
        : t < 9
          ? '横に押す。ここまでは2本とも同じずれ'
          : t < 13
            ? '上からも押す(座屈の力の半分)'
            : `左は変わらない。右は、ずれが ${amp(0.5).toFixed(1)} 倍に増える`;
    this.lookBoth(narrow);
  }

  // 1 なぜ増える: 右は P の通り道が Δ ずれて根元に P×Δ。左は動く前の形で計算するので腕は 0
  private tickArm(t: number, narrow: boolean) {
    const p = 0.5;
    const grow = ramp(t, 13, 18);
    this.poseBoth(p, 1, 1, { mHL: 1, mPD: ramp(t, 8, 9.5), armA: ramp(t, 2, 4), rAmp: 1 + (amp(p) - 1) * grow });
    this.info.phase = t < 8 ? 0 : t < 13 ? 1 : 2;
    this.info.p = p;
    this.caption =
      t < 8
        ? '右は、押す力の通り道が根元からずれる。左は、動く前の形のまま'
        : t < 13
          ? '右だけ、根元に P × Δ の曲げが足される'
          : '足された曲げで、右の柱はさらに曲がる';
    this.lookBoth(narrow);
  }

  // 2 曲がる → 曲げが増える → もっと曲がる(右の柱で繰り返し)
  private tickIter(t: number, narrow: boolean) {
    // 前半 p = 0.5(落ち着く)、後半 p = 1.05(止まらない)
    const run = t >= 17;
    const p = run ? 1.05 : 0.5;
    const tt = run ? t - 17 : t;
    const n = Math.min(6, 1 + Math.floor(ramp(tt, 1.5, 11) * 6));
    const it = iterate(p, 6);
    const shown = it.slice(0, n);
    const last = shown[shown.length - 1];
    this.poseBoth(p, 1, 1, { mHL: 1, mPD: 1, armA: 0.6, rAmp: Math.min(last, 4) });
    shown.forEach((v, i) => {
      const g = this.R.ghosts[i];
      g.visible = true;
      // 管の形を、ずれ v の柱の形に
      const pts = Array.from({ length: 21 }, (_, k) => new THREE.Vector3(D0 * shownAmp(Math.min(v, 4)) * shape(k / 20), (LH * k) / 20, -0.3));
      g.geometry.dispose();
      g.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.025, 6);
      fade(g, 0.35 + 0.5 * (i === shown.length - 1 ? 1 : 0));
      const tg = this.R.ghostTags[i];
      retag(tg, `${i + 1}回目`, C.mark, 0.42);
      tg.visible = i === shown.length - 1;
      tg.position.set(D0 * shownAmp(Math.min(v, 4)) + 0.45, 0.3 + LH + 0.1, -0.3);
    });
    this.info.phase = run ? 1 : 0;
    this.info.p = p;
    this.info.it = shown;
    this.info.n = n;
    this.caption = run
      ? tt < 8
        ? '押す力が座屈の力を超えると、繰り返すたびに増える'
        : '止まらない。これが座屈。左(微小変位)では起きない'
      : tt < 9
        ? '右: ずれ → 曲げが増える → ずれが増える、を繰り返す'
        : '押す力が小さければ、少しずつ落ち着く(ここでは 2 倍)';
    this.lookBoth(narrow);
  }

  // 3 押すほど、ずれやすい(倍率のグラフ)
  private tickMore(t: number, narrow: boolean) {
    const p = 0.8 * ramp(t, 2.5, 15);
    const a = amp(p);
    // ずれは座屈の力の 8 割で約 5 倍。絵に収まるよう、この場面は誇張を半分に
    this.poseBoth(p, Math.max(0.15, p / 0.8), 1, { mHL: 0, mPD: 0, armA: 0, k: 0.6 });
    this.info.phase = t < 15 ? 0 : 1;
    this.info.p = p;
    this.info.amp = a;
    this.info.stiff = 1 / a;
    this.caption =
      t < 15
        ? '同じ横の力のまま、上から押す力を強くしていく。右だけ、ずれが増えていく'
        : '押されている柱は、横の力に対してずれやすい。座屈の力に近づくほど急に増える';
    this.lookBoth(narrow);
  }

  // 4 解析への影響: 微小変位の解析は、ずれも根元の曲げも小さく見積もる
  private tickEffect(t: number, narrow: boolean) {
    const p = 0.5;
    this.poseBoth(p, 1, 1, { mHL: 1, mPD: ramp(t, 1, 2.5), armA: 0.5 });
    this.info.phase = t < 8 ? 0 : t < 15 ? 1 : 2;
    this.info.p = p;
    this.info.amp = amp(p);
    this.caption =
      t < 8
        ? '同じ柱・同じ力でも、2つの解析の答えは違う'
        : t < 15
          ? '微小変位の解析は、ずれも根元の曲げも小さく見積もる(危険側)'
          : '押す力が大きく、柱が細長いほど差は大きい。座屈の力の 1 割以下なら差は小さい';
    this.lookBoth(narrow);
  }

  // 5 呼び名(報告書の「P-Δ効果を考慮」、P-Δ と P-δ)
  private tickNames(t: number, narrow: boolean) {
    this.frameG.visible = true;
    const sway = 0.55 * ramp(t, 2, 6);
    // 門形: 柱 x = −3.6, −1.6、梁 y = 3。上が sway だけ横へ
    const xs = [-3.6, -1.6];
    const hgt = 3;
    xs.forEach((x, i) => {
      const r = this.frameRods[i];
      const ang = Math.atan2(sway, hgt);
      r.scale.y = Math.hypot(sway, hgt);
      r.position.set(x + sway / 2, hgt / 2, 0);
      r.rotation.z = -ang;
      const pa = this.frameP[i];
      setArrow(pa, x + sway, hgt + 1.0, -0.8);
    });
    const beam = this.frameRods[2];
    beam.scale.y = xs[1] - xs[0];
    beam.rotation.z = Math.PI / 2;
    beam.position.set((xs[0] + xs[1]) / 2 + sway, hgt, 0);
    // 両端ピンの柱(真ん中がたわむ)
    this.pinCol.visible = true;
    const bow = 0.45 * ramp(t, 8, 12);
    const pts = Array.from({ length: 21 }, (_, k) => new THREE.Vector3(2.2 + bow * Math.sin((Math.PI * k) / 20), (3.4 * k) / 20, 0));
    if (this.pinRod) {
      this.pinRod.geometry.dispose();
      this.pinRod.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.08, 10);
    } else {
      this.pinRod = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.08, 10), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.4, roughness: 0.5 }));
      const pa = arrow(C.load);
      pa.scale.set(1.1, 1, 1.1);
      setArrow(pa, 2.2, 4.4, -0.8);
      this.pinCol.add(this.pinRod, pa);
    }
    this.nameTags[0].visible = t > 4;
    this.nameTags[0].position.set(-2.4, 4.4, 0);
    this.nameTags[1].visible = t > 10;
    this.nameTags[1].position.set(2.3, 4.9, 0);
    this.info.phase = t < 8 ? 0 : t < 16 ? 1 : 2;
    this.caption =
      t < 8
        ? '「P-Δ効果を考慮」= この増える曲げを入れたこと。骨組みの傾きの分が P-Δ'
        : t < 16
          ? '部材そのものがたわむ分は P-δ。部材を細かく分けないと入らないことがある'
          : 'どちらも形の非線形。ただし材料は弾性のままなので、降伏は出ない';
    if (narrow) this.look(-0.6, 2.6, 3.8, 3.3, 8, 10);
    else this.look(-0.4, 2.6, 4.4, 2.9, 8, 10);
  }

  // 6 実験室
  private tickLab(narrow: boolean) {
    this.poseBoth(this.lab.p, Math.max(0.15, this.lab.p), this.lab.h, { mHL: 1, mPD: this.lab.p > 0.02 ? 1 : 0, armA: 0.8, k: 0.6 });
    this.info.phase = -1;
    this.caption = '';
    this.lookBoth(narrow);
  }
}
