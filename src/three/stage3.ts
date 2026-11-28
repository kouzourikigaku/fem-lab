import * as THREE from 'three';
import { SEC, curvatureOf, fiberStress } from '../physics/hbeam.ts';
import { newton, parallel, parallelU, beamCurve } from '../physics/plastic.ts';
import { writeStressColor } from './common.ts';
import { ShowBase, arrow, placeArrow, ramp, smooth, tube } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { BB, Defl, FiberSection, HH, SPAN, Supports, TF, TW } from './stage2.ts';

/**
 * 映像3「材料の非線形」。1場面に1つのことだけ。
 *  0 線形の限界(梁: 線形は降伏を超えても比例のまま)→ 1 鋼の性質(バネが「伸びるだけ」に変わる、力を抜くと伸びが残る)
 *  → 2 力が周りへ回る(並んだ3本のバネ)→ 3 梁でも同じ(降伏の広がりと耐力)→ 4 解き方(荷重を刻んで繰り返す)
 *  → 5 弾塑性だけでは座屈は出ない(柱)→ 6 実験室
 * 梁は映像5 と同じ H-600×300×12×20、長さ 6 m、真ん中に集中荷重。色と曲線は計算値(たわみは誇張)。
 */

const NEUTRAL = new THREE.Color('#9aa8bd');
/** ニュートン法の荷重の刻み(真ん中の曲げ、My を 1)。降伏の手前は大きく、降伏が広がる所は細かく */
export const NT_STEPS = [0.2, 0.4, 0.6, 0.8, 1.0, 1.04, 1.07, 1.09, 1.1, 1.105, 1.11];
const H_MM = SEC.H / 2;

/** 変形して、場所ごとに応力の色が付く箱 */
class ColorBox {
  mesh: THREE.Mesh;
  private base: Float32Array;
  constructor(lx: number, ly: number, lz: number, cx: number, cy: number, cz: number, nx = 120, ny = 1) {
    const g = new THREE.BoxGeometry(lx, ly, lz, nx, ny, 1);
    g.translate(cx, cy, cz);
    this.base = new Float32Array(g.attributes.position.array as Float32Array);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
  }
  /** map: 変形、sAt(x, yMm): その点の応力(σy を 1、圧縮を正)、mix: 色の濃さ */
  update(map: (p: THREE.Vector3, o: THREE.Vector3) => void, sAt: (x: number, yMm: number) => number, mix: number) {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.mesh.geometry.attributes.color as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const ca = col.array as Float32Array;
    const p = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      p.set(this.base[i * 3], this.base[i * 3 + 1], this.base[i * 3 + 2]);
      map(p, q);
      pa[i * 3] = q.x;
      pa[i * 3 + 1] = q.y;
      pa[i * 3 + 2] = q.z;
      writeStressColor(ca, i * 3, sAt(p.x, p.y * 1000), mix, NEUTRAL);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

/** 応力の色が付く H形鋼(梁、または回して柱) */
class ColorH {
  group = new THREE.Group();
  parts: ColorBox[];
  constructor() {
    this.parts = [
      new ColorBox(SPAN, TF, 2 * BB, 0, HH - TF / 2, 0, 120, 1),
      new ColorBox(SPAN, TF, 2 * BB, 0, -HH + TF / 2, 0, 120, 1),
      new ColorBox(SPAN, 2 * HH - 2 * TF, TW, 0, 0, 0, 120, 8),
    ];
    for (const p of this.parts) this.group.add(p.mesh);
  }
  update(map: (p: THREE.Vector3, o: THREE.Vector3) => void, sAt: (x: number, yMm: number) => number, mix = 1) {
    for (const p of this.parts) p.update(map, sAt, mix);
  }
}

/** 梁の応力: 真ん中の曲げモーメント p(My を 1)、線形か弾塑性か */
function beamStress(p: number, plastic: boolean) {
  const cache = new Map<number, number>();
  return (x: number, yMm: number) => {
    const m = p * (1 - Math.abs(x) / (SPAN / 2));
    if (!plastic) return Math.max(-1, Math.min(1, (m * yMm) / H_MM));
    const key = Math.round(x * 200);
    let k = cache.get(key);
    if (k === undefined) {
      k = Math.min(40, curvatureOf(m));
      cache.set(key, k);
    }
    return fiberStress(k, yMm);
  };
}

/** 耐力を超えた後の折れ曲がり(真ん中の塑性ヒンジで V の字に曲がる)を、たわみに足す。h = 真ん中で足すたわみ(絵の単位) */
function addHinge(df: Defl, h: number) {
  if (h <= 0) return;
  for (let i = 0; i <= 120; i++) df.d[i] += h * (1 - Math.abs((2 * i) / 120 - 1));
}

/** 力の目盛り(限界を 1 とした棒)。背景の灰と、中身(オレンジ → 限界で赤) */
class Gauge {
  group = new THREE.Group();
  private fill: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ color: '#fb923c', toneMapped: false });
  text = tag('', C.load, 0.6);
  constructor(private len = 0.7) {
    const bg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.02), new THREE.MeshBasicMaterial({ color: '#cbd5e1', toneMapped: false }));
    bg.position.x = len / 2;
    this.fill = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 0.03), this.mat);
    const lim = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.03), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false }));
    lim.position.x = len;
    this.group.add(bg, this.fill, lim, this.text);
  }
  set(v: number, label: string) {
    const f = Math.max(0.001, Math.min(1, v));
    this.fill.scale.x = f * this.len;
    this.fill.position.x = (f * this.len) / 2;
    this.mat.color.set(v >= 0.999 ? C.red : '#fb923c');
    retag(this.text, label, v >= 0.999 ? C.red : C.load, 0.6);
    this.text.position.set(this.len + 0.7, 0, 0);
  }
}

/** x の向きに長さ len のバネ(線の太さを保つため、伸ばすたびに作り直す) */
function coil(len: number, R: number, w: number, turns = 8) {
  const pts: THREE.Vector3[] = [];
  const n = turns * 24;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = u * turns * Math.PI * 2;
    const r = R * Math.min(1, u * 16, (1 - u) * 16);
    pts.push(new THREE.Vector3(u * len, Math.cos(a) * r, Math.sin(a) * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, w, 8);
}

/** 壁と板の間のバネ(1本、または並んだ3本) */
class SpringRig {
  group = new THREE.Group();
  springs: THREE.Mesh[] = [];
  mats: THREE.MeshStandardMaterial[] = [];
  gauges: Gauge[] = [];
  plate: THREE.Mesh;
  pull = arrow(C.load);
  pullTag = tag('引く力', C.load, 0.5);
  names: THREE.Sprite[] = [];
  static XW = -1.4;
  static L = 2.2;
  private lens: number[] = [];
  constructor(public ys: number[], public radius: number[], names: string[]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.5 + 0.6 * ys.length, 0.9), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 }));
    wall.position.set(SpringRig.XW - 0.125, 0, 0);
    this.plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.3 + 0.6 * ys.length, 0.8), new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.5, roughness: 0.4 }));
    this.group.add(wall, this.plate);
    ys.forEach((y, i) => {
      const m = new THREE.MeshStandardMaterial({ color: '#7c3aed', emissive: '#7c3aed', emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.4 });
      const s = new THREE.Mesh(coil(SpringRig.L, radius[i] / 2, 0.035 + 0.02 * radius[i]), m);
      s.position.set(SpringRig.XW, y, 0);
      this.lens.push(SpringRig.L);
      this.springs.push(s);
      this.mats.push(m);
      const g = new Gauge();
      this.gauges.push(g);
      const n = tag(names[i], '#4c1d95', 0.55);
      this.names.push(n);
      this.group.add(s, g.group, n);
    });
    this.pull.scale.set(1.3, 1, 1.3);
    this.group.add(this.pull, this.pullTag);
  }
  /** u: 板の動き(絵の単位)、f: 各バネの力(限界を 1)、P: 引く力の矢印の長さ */
  update(u: number, f: number[], P: number, labels: string[]) {
    const xr = SpringRig.XW + SpringRig.L + u;
    this.plate.position.set(xr + 0.06, 0, 0);
    this.springs.forEach((s, i) => {
      const r = this.radius[i];
      const len = xr - SpringRig.XW;
      if (Math.abs(len - this.lens[i]) > 0.01) {
        s.geometry.dispose();
        s.geometry = coil(len, r / 2, 0.035 + 0.02 * r);
        this.lens[i] = len;
      }
      this.mats[i].color.set(f[i] >= 0.999 ? C.red : '#7c3aed');
      this.mats[i].emissive.set(f[i] >= 0.999 ? C.red : '#7c3aed');
      const g = this.gauges[i];
      g.group.position.set(xr + 0.75, this.ys[i], 0);
      g.set(f[i], labels[i]);
      // 名前はバネに重ならないよう、壁の左に並べる
      this.names[i].position.set(SpringRig.XW - 0.75, this.ys[i], 0.3);
    });
    this.pull.rotation.set(0, 0, 0);
    placeArrow(this.pull, xr + 0.13, -0.25 - 0.3 * (this.ys.length - 1), 0, 0.5 * P, 0);
    this.pullTag.visible = P > 0.2;
    this.pullTag.position.set(xr + 0.6, -0.55 - 0.3 * (this.ys.length - 1), 0);
  }
}

export interface Lab3 {
  p: number;
  plastic: boolean;
}

export class Stage3Show extends ShowBase {
  private df = new Defl();
  private beam = new ColorH();
  private sec = new FiberSection();
  private sup = new Supports();
  private one = new SpringRig([0], [0.5], ['鋼のバネ']);
  private three = new SpringRig([0.6, 0, -0.6], [0.4, 0.62, 0.4], ['硬さ k', '硬さ 2k', '硬さ k']);
  private oneGroup = new THREE.Group();
  private threeGroup = new THREE.Group();
  /** 柱(弾塑性だけでは座屈が出ない) */
  private col = new ColorH();
  private colGroup = new THREE.Group();
  private ghost: THREE.Mesh;
  private colLoad = arrow(C.load);
  private colBase: THREE.Mesh;
  private notes = { a: tag('', C.mark, 0.5), b: tag('', C.red, 0.5) };
  private beamGroup = new THREE.Group();
  /** 線形の材料の梁(1本目で、弾塑性の梁と並べる) */
  private dfL = new Defl();
  private beamL = new ColorH();
  private supL = new Supports();
  private beamLGroup = new THREE.Group();
  private nameL = tag('奥: 線形の材料', C.load, 0.8);
  private nameP = tag('手前: 弾塑性の材料(鋼に近い)', C.load, 0.8);
  /** ニュートン法の折れ線(画面のカードで描く) */
  nt = newton(beamCurve(), NT_STEPS);
  info = { phase: -1, p: 0, d: 0, plastic: false, P: 0, u: 0, e: 0, s: 0, back: 0, ntFrac: 0, colLoad: 0, lin: 0, hinge: 0 };
  lab: Lab3 = { p: 0.8, plastic: true };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // 床は低めに(崩壊・耐力の後の場面で、梁が床に潜らないよう)
    this.addFloor(-1.75);
    this.beamGroup.add(this.beam.group, this.sec.group, this.sup.group);
    this.beamLGroup.add(this.beamL.group, this.supL.group);
    this.sec.group.position.set(0, 1.6, 0);
    this.sec.group.rotation.y = -Math.PI / 2 + 0.35;
    this.oneGroup.add(this.one.group);
    this.oneGroup.position.set(0, 1.0, 0);
    this.threeGroup.add(this.three.group);
    this.threeGroup.position.set(0, 1.1, 0);
    // 柱: 梁と同じ H形鋼を立てる(長さ 6 m)
    this.col.group.rotation.z = Math.PI / 2;
    this.col.group.position.set(0, SPAN / 2, 0);
    this.colBase = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.2, 0.8), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 }));
    // 台座は床の上に置く(上の面が床と同じ高さで、ちらついていた)
    this.colBase.position.set(0, 0.105, 0);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const y = (SPAN * i) / 40;
      pts.push(new THREE.Vector3(0.9 * Math.sin((Math.PI * i) / 40), y, 0));
    }
    this.ghost = tube(pts, 0.05, C.red, 0.8);
    (this.ghost.material as THREE.MeshStandardMaterial).transparent = true;
    this.colLoad.scale.set(1.6, 1, 1.6);
    this.colGroup.add(this.col.group, this.colBase, this.ghost, this.colLoad);
    this.colGroup.position.set(0, -1.75, 0);
    this.scene.add(this.beamGroup, this.beamLGroup, this.nameL, this.nameP, this.oneGroup, this.threeGroup, this.colGroup, this.notes.a, this.notes.b);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  private hideAll() {
    for (const g of [this.beamGroup, this.beamLGroup, this.nameL, this.nameP, this.oneGroup, this.threeGroup, this.colGroup, this.notes.a, this.notes.b]) g.visible = false;
    this.beamGroup.position.z = 0;
    this.sec.group.visible = true;
    this.info.hinge = 0;
  }

  /** 梁を、曲げモーメント p で置く。hinge = 耐力を超えた後の折れ曲がり(真ん中で足すたわみ) */
  private poseBeam(p: number, plastic: boolean, mix = 1, hinge = 0) {
    this.beamGroup.visible = true;
    this.df.set(p, plastic, 1);
    addHinge(this.df, hinge);
    this.info.hinge = hinge;
    const sAt = beamStress(p, plastic);
    this.beam.update((a, b) => this.df.map(a, b), sAt, mix);
    this.sup.update(Math.min(1, p), this.df);
    const k = plastic ? Math.min(40, curvatureOf(p)) : p;
    this.sec.update(k, mix);
    this.info.p = p;
    this.info.plastic = plastic;
    this.info.d = plastic ? this.df.at(0) / 0.22 : p;
  }

  private lookBeam(narrow: boolean, az = 30, el = 16) {
    if (narrow) this.look(0.2, 0.7, 3.3, 2.0, az, el);
    else this.look(-0.2, 0.65, 3.5, 1.7, az, el);
  }

  protected tick() {
    const s = this.sceneIndex;
    const c = this.clock;
    this.hideAll();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickLimit(this.cyc(30, c), narrow);
    else if (s === 1) this.tickSteel(this.cyc(24, c), narrow);
    else if (s === 2) this.tickParallel(this.cyc(33, c), narrow);
    else if (s === 3) this.tickBeam(this.cyc(34, c), narrow);
    else if (s === 4) this.tickNewton(this.cyc(30, c), narrow);
    else if (s === 5) this.tickColumn(this.cyc(28, c), narrow);
    else this.tickLab(narrow);
  }

  // 0 線形の限界: 線形の材料と弾塑性の材料の梁を並べ、同じ荷重を 200% まで
  private tickLimit(t: number, narrow: boolean) {
    // 荷重(真ん中の曲げ。縁が降伏する曲げ My を 100%): 0 → 100%(1.5〜8 秒)→ 耐力の手前(〜12 秒)→ 200%(12〜20 秒)
    const P = t < 8 ? ramp(t, 1.5, 8) : t < 12 ? 1 + 0.116 * ramp(t, 8, 12) : 1.116 + 0.884 * ramp(t, 12, 20);
    // 弾塑性の梁: 耐力(Mp ≒ 1.12 My)より上は持てない → 真ん中が折れ曲がって、たわみが止まらない(崩壊)
    const over = P > 1.117;
    const hinge = over ? 0.75 * ramp(t, 12.6, 21) : 0;
    this.poseBeam(Math.min(P, 1.116), true, 1, hinge);
    this.sec.group.visible = false;
    this.beamGroup.position.z = 0.95;
    // 線形の梁: どこまでも比例
    this.beamLGroup.visible = true;
    this.beamLGroup.position.z = -0.95;
    this.dfL.set(P, false, 1);
    this.beamL.update((a, b) => this.dfL.map(a, b), beamStress(P, false), 1);
    this.supL.update(Math.min(1, P), this.dfL);
    this.nameL.visible = this.nameP.visible = true;
    this.nameL.position.set(-SPAN / 2 + 0.9, 0.85, -0.95);
    this.nameP.position.set(-SPAN / 2 + 0.9, 0.85, 0.95);
    this.info.lin = P;
    this.info.phase = t < 1.5 ? 0 : t < 8 ? 1 : t < 12 ? 2 : t < 20 ? 3 : 4;
    this.caption =
      t < 1.5
        ? '奥 = 線形の材料、手前 = 弾塑性の材料(鋼に近い)。同じ荷重で押す'
        : t < 8
          ? '降伏の手前までは、2本とも同じ答え'
          : t < 12
            ? '降伏を超えると差が出る。弾塑性では、降伏が内側へ広がる'
            : t < 20
              ? '荷重 200% へ。弾塑性の梁は耐力を超え、真ん中が折れ曲がって止まらない'
              : '線形の答えは、壊れる荷重でも「応力 200% で持つ」と言ってしまう';
    if (narrow) this.look(0.2, 0.55, 3.4, 2.3, 26, 24);
    else this.look(-0.2, 0.5, 3.7, 1.9, 26, 24);
  }

  // 1 鋼の性質: バネが「伸びるだけで力が増えない」に変わる。力を抜くと伸びが残る
  private tickSteel(t: number, narrow: boolean) {
    this.oneGroup.visible = true;
    const eMax = t < 8 ? ramp(t, 2, 8) : 1 + 2 * ramp(t, 8.5, 14);
    const back = ramp(t, 15, 18.5);
    const e = eMax - Math.min(1, eMax) * back;
    const s = Math.min(1, eMax) * (1 - back);
    const D = 0.45; // 伸び 1(降伏のひずみ)の絵の長さ
    this.one.update(e * D, [s], 1.6 * s, [s >= 0.999 ? '限界(降伏)' : `限界の ${Math.round(s * 100)}%`]);
    this.one.mats[0].color.set(eMax > 1.001 && back < 0.999 ? C.red : back > 0.999 ? '#a855f7' : '#7c3aed');
    this.info.e = e;
    this.info.s = s;
    this.info.back = back;
    this.info.phase = t < 8 ? 0 : t < 14.5 ? 1 : t < 19 ? 2 : 3;
    this.caption =
      t < 8
        ? '鋼を引くと、はじめはバネと同じ。力に比例して伸びる'
        : t < 14.5
          ? '降伏すると、伸びるだけで、力はもう増えない'
          : t < 19
            ? '力を抜くと、伸びの一部が残る'
            : '鋼は、ふるまいが途中で変わる。これが材料の非線形';
    if (narrow) this.look(1.0, 1.1, 3.2, 1.7, 6, 12);
    else this.look(0.55, 1.0, 3.7, 1.35, 6, 12);
  }

  // 2 力が周りへ回る(並んだ3本のバネ)
  private tickParallel(t: number, narrow: boolean) {
    this.threeGroup.visible = true;
    // 引く力: 0 → 2(真ん中が降伏)→ 3(全部が降伏 = 耐力)
    const P = t < 13 ? 2 * ramp(t, 3, 12) : 2 + 0.999 * ramp(t, 15, 23);
    // 全部が限界に達した後(23.5 秒〜): 力は 3 のまま、伸びだけが続く
    const more = ramp(t, 23.5, 31);
    const u = parallelU(P) + 1.4 * more;
    const r = parallel(u);
    const D = 0.9;
    const f = [r.fs, r.fm, r.fs];
    const pct = (v: number) => (v >= 0.999 ? '限界' : `${Math.round(v * 100)}%`);
    this.three.update(u * D, f, (0.55 * P) / 1, f.map(pct));
    this.info.P = P;
    this.info.u = u;
    this.info.phase = t < 3 ? 0 : t < 13 ? 1 : t < 23 ? 2 : t < 26 ? 3 : 4;
    this.caption =
      t < 3
        ? '同じ限界の力を持つバネを3本並べる。真ん中だけ2倍硬い'
        : t < 13
          ? '硬い真ん中が多く受け持ち、先に限界(赤)に'
          : t < 23
            ? 'それでも壊れない。増えた分は、残りのバネが受ける'
            : t < 26
              ? '全部が限界に。これ以上の力は持てない(耐力)'
              : '力はもう増えないのに、伸びだけが続いていく';
    if (narrow) this.look(1.2 + 0.7 * more, 1.05, 3.4 + 0.3 * more, 2.0, 6, 12);
    else this.look(0.75 + 0.7 * more, 1.05, 4.0, 1.55, 6, 12);
  }

  // 3 梁でも同じ: 降伏の広がりと耐力。耐力に達した後は、荷重は増えずにたわみだけが増える
  private tickBeam(t: number, narrow: boolean) {
    // 降伏の手前までは速く(1〜6 秒)、降伏が広がる所はゆっくり(6〜19 秒)
    const p = t < 1 ? 0 : t < 6 ? (t - 1) / 5 : 1 + 0.116 * smooth(ramp(t, 6, 19));
    // 耐力の後(20〜30 秒): 真ん中が折れ曲がり(塑性ヒンジ)、たわみだけが増える
    const hinge = 0.42 * ramp(t, 20, 30);
    this.poseBeam(Math.min(p, 1.116), true, 1, hinge);
    this.info.phase = p < 1 ? 0 : p < 1.09 ? 1 : t < 20 ? 2 : 3;
    this.caption =
      p < 1
        ? '梁を押す。まだどこも降伏していない'
        : p < 1.09
          ? '外側から降伏。でも内側が受け持って、まだ持つ'
          : t < 20
            ? '断面の全部が降伏すると頭打ち。これが耐力'
            : '耐力の後: 荷重は増えないのに、真ん中が折れ曲がって、たわみだけが増え続ける';
    this.lookBeam(narrow);
  }

  // 4 解き方: 荷重を刻んで、そのたびに硬さを直して繰り返す
  private tickNewton(t: number, narrow: boolean) {
    const n = this.nt.path.length;
    const frac = ramp(t, 3, 24);
    const k = Math.min(n - 1, Math.floor(frac * (n - 1)));
    const p = this.nt.path[k][1];
    this.poseBeam(Math.min(p, 1.116), true);
    this.info.ntFrac = frac;
    this.info.phase = t < 3 ? 0 : t < 12 ? 1 : t < 24 ? 2 : 3;
    this.caption =
      t < 3
        ? 'コンピュータは、どう解いているのか'
        : t < 12
          ? '荷重を少しずつ刻んで、1段ずつ解く(紫の点 = 1回の計算)'
          : t < 24
            ? '降伏が進むと硬さが変わるので、釣り合うまで何度も直す'
            : 'だから、線形より計算がずっと重い';
    this.lookBeam(narrow, 30, 16);
  }

  // 5 弾塑性だけでは座屈は出ない(柱)
  private tickColumn(t: number, narrow: boolean) {
    this.colGroup.visible = true;
    const q = ramp(t, 2, 14); // 押す力(つぶれる力を 1)
    this.col.update(
      (a, b) => b.copy(a),
      () => q,
      1,
    );
    placeArrow(this.colLoad, 0, SPAN + 1.2, 0, 0, -1.1 * Math.max(0.1, q));
    const g = ramp(t, 15, 17.5);
    this.ghost.visible = g > 0.01;
    fade(this.ghost, 0.75 * g);
    this.notes.a.visible = q > 0.98 && t < 15;
    retag(this.notes.a, '弾塑性だけの答え: つぶれるまで真っすぐ', C.mark, 0.6);
    this.notes.a.position.set(2.4, 3.75, 0);
    this.notes.b.visible = g > 0.6;
    retag(this.notes.b, '実際は、もっと手前で曲がる(座屈)', C.red, 0.6);
    this.notes.b.position.set(2.5, 1.45, 0);
    this.info.colLoad = q;
    this.info.phase = t < 15 ? 0 : t < 22 ? 1 : 2;
    this.caption =
      t < 15
        ? '細長い柱を押す。弾塑性の解析は「つぶれるまで真っすぐ」'
        : t < 22
          ? '実際は、少し曲がると曲げが生まれ、もっと手前で座屈する'
          : '形が変わる効果は、材料の非線形とは別。映像4・6 へ';
    if (narrow) this.look(0.3, 1.75, 2.8, 4.3, 20, 10);
    else this.look(-0.3, 1.75, 3.6, 3.9, 20, 10);
  }

  // 6 実験室
  private tickLab(narrow: boolean) {
    this.poseBeam(this.lab.plastic ? Math.min(this.lab.p, 1.116) : this.lab.p, this.lab.plastic);
    this.info.phase = -1;
    this.caption = '';
    this.lookBeam(narrow);
  }
}
