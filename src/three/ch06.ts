import * as THREE from 'three';
import { bendQ4 } from '../physics/locking.ts';
import { ShowBase, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 06章の新しい場面。
 * 0: 1次と2次の要素 — 大きな要素1つを純曲げの形に曲げる。1次は辺がまっすぐで台形にしかならない、2次は辺が曲がれる(模式図)
 * 1: ロッキング — 平面応力の連続体で表した片持ち梁を、4節点・完全積分の要素で面内に純曲げ(計算値)。長さ方向に粗いと硬すぎる。
 *    なぜ: 台形の中の4つの積分点では角が直角でなくなり、本来ないずれ(せん断)があると数える(要素1つの模式図)
 * 2: アワーグラスと軟化の局所化 — 積分点が真ん中の1つだと、真ん中で伸びも角の変化もない形に抵抗しない(模式図)
 */

const LEN = 10;
const HGT = 1;
export const LOCK_CASES = [10, 40].map((nx) => ({ nx, r: bendQ4({ L: LEN, h: HGT, t: 1, E: 1, nu: 0.3, nx, ny: 4 }) }));

const SC = 0.42; // 1 → 0.42
const AMP = 0.9 / LOCK_CASES[0].r.exact; // 正解の先端のたわみを 0.9(絵)に

/**
 * 大きな要素1つの絵(模式図。形の関係は式どおり)。幅 W・高さ H の四角形の要素を、純曲げの形で曲げる。
 * 純曲げの正しい変位: u = −κxy、v = κx²/2(x・y は要素の真ん中から。上の辺が縮み、両端が上がる)。
 *  - 1次(角の4節点): 角の変位から直線で補間 → 辺はまっすぐ。u = −κxy はそのまま表せるが、v は一定になる(曲がらない)
 *  - 2次(辺の真ん中にも節点、8節点): 辺が2次曲線になり、純曲げをそのまま表せる
 * 積分点の十字: 要素の中の横の線・縦の線が、曲げた後に直角のままか。1次では真ん中以外で直角でなくなる(本来ないずれ)
 */
const EW = 1.5;
const EH = 0.9;
const G = 1 / Math.sqrt(3);

class BigElem {
  group = new THREE.Group();
  private edge: THREE.Line;
  private edgeGeo = new THREE.BufferGeometry();
  private ghost: THREE.Line;
  private ghostGeo = new THREE.BufferGeometry();
  private nodes: THREE.Mesh[] = [];
  private crosses: THREE.Group[] = [];
  private refs: THREE.Group[] = [];
  constructor(
    private quad: boolean,
    color = '#1f2a44',
  ) {
    this.edge = new THREE.Line(this.edgeGeo, new THREE.LineBasicMaterial({ color }));
    this.edge.frustumCulled = false;
    this.ghost = new THREE.Line(this.ghostGeo, new THREE.LineDashedMaterial({ color: C.red, dashSize: 0.05, gapSize: 0.035, transparent: true }));
    this.ghost.frustumCulled = false;
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#dbe3ee', transparent: true, opacity: 0.5, toneMapped: false }));
    fill.name = 'fill';
    this.group.add(this.edge, this.ghost);
    const n = quad ? 8 : 4;
    for (let k = 0; k < n; k++) {
      const mid = k >= 4;
      const s = new THREE.Mesh(new THREE.SphereGeometry(mid ? 0.055 : 0.06, 16, 12), new THREE.MeshStandardMaterial({ color: mid ? C.tens : C.mark, emissive: mid ? C.tens : C.mark, emissiveIntensity: 0.5 }));
      this.nodes.push(s);
      this.group.add(s);
    }
    // 積分点の十字(紫)と、直角の基準(灰色の点線の十字)。2×2 の4つ + 真ん中の1つ
    const bar = (c: string) => new THREE.Mesh(new THREE.PlaneGeometry(1, 0.022), new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true }));
    for (let k = 0; k < 5; k++) {
      const cr = new THREE.Group();
      cr.add(bar(C.mark), bar(C.mark));
      const rf = new THREE.Group();
      rf.add(bar('#94a3b8'), bar('#94a3b8'));
      this.crosses.push(cr);
      this.refs.push(rf);
      this.group.add(rf, cr);
    }
    void fill;
  }
  /** 要素の中の点 (ξ, η)(−1〜1)の、曲げた後の位置と、横・縦の向き */
  private map(xi: number, eta: number, k: number) {
    const x = (xi * EW) / 2;
    const y = (eta * EH) / 2;
    if (this.quad) {
      // 2次: 純曲げをそのまま表す
      return { p: new THREE.Vector2(x - k * x * y, y + (k * x * x) / 2), tx: new THREE.Vector2(1 - k * y, k * x).normalize(), ty: new THREE.Vector2(-k * x, 1).normalize() };
    }
    // 1次: u = −κxy(角で正しく、直線で補間しても同じ)、v は角の値 κ(W/2)²/2 で一定
    const v0 = (k * (EW / 2) ** 2) / 2;
    return { p: new THREE.Vector2(x - k * x * y, y + v0), tx: new THREE.Vector2(1 - k * y, 0).normalize(), ty: new THREE.Vector2(-k * x, 1).normalize() };
  }
  /** k: 曲げの大きさ(絵)、gp: 0 = 十字なし、4 = 2×2、1 = 真ん中だけ。ghost: 正しい曲がりの点線(1次に重ねる) */
  set(k: number, gp: 0 | 1 | 4, ghost = 0, nodesOn = 1) {
    const pts: THREE.Vector3[] = [];
    const side = (a: [number, number], b: [number, number]) => {
      for (let i = 0; i < 24; i++) {
        const f = i / 24;
        const q = this.map(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, k).p;
        pts.push(new THREE.Vector3(q.x, q.y, 0));
      }
    };
    side([-1, -1], [1, -1]);
    side([1, -1], [1, 1]);
    side([1, 1], [-1, 1]);
    side([-1, 1], [-1, -1]);
    pts.push(pts[0].clone());
    this.edgeGeo.setFromPoints(pts);
    // 正しい曲がり(2次と同じ形)の点線
    this.ghost.visible = ghost > 0.02;
    if (this.ghost.visible) {
      const g: THREE.Vector3[] = [];
      const ex = (xi: number, eta: number) => {
        const x = (xi * EW) / 2;
        const y = (eta * EH) / 2;
        return new THREE.Vector3(x - k * x * y, y + (k * x * x) / 2, 0.01);
      };
      for (const [a, b] of [
        [[-1, -1], [1, -1]],
        [[1, -1], [1, 1]],
        [[1, 1], [-1, 1]],
        [[-1, 1], [-1, -1]],
      ] as [number[], number[]][])
        for (let i = 0; i <= 24; i++) g.push(ex(a[0] + ((b[0] - a[0]) * i) / 24, a[1] + ((b[1] - a[1]) * i) / 24));
      this.ghostGeo.setFromPoints(g);
      this.ghost.computeLineDistances();
      fade(this.ghost, ghost);
    }
    const NP: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    this.nodes.forEach((s, i) => {
      const q = this.map(NP[i][0], NP[i][1], k).p;
      s.position.set(q.x, q.y, 0.03);
      s.visible = nodesOn > 0.02;
      s.scale.setScalar(Math.max(0.01, nodesOn));
    });
    const GPS: [number, number][] = gp === 4 ? [[-G, -G], [G, -G], [G, G], [-G, G]] : gp === 1 ? [[0, 0]] : [];
    this.crosses.forEach((cr, i) => {
      const on = i < GPS.length;
      cr.visible = this.refs[i].visible = on;
      if (!on) return;
      const m = this.map(GPS[i][0], GPS[i][1], k);
      const L = 0.34;
      const [h, v] = cr.children as THREE.Mesh[];
      for (const [b, d] of [
        [h, m.tx],
        [v, m.ty],
      ] as [THREE.Mesh, THREE.Vector2][]) {
        b.position.set(m.p.x, m.p.y, 0.05);
        b.scale.set(L, 1, 1);
        b.rotation.z = Math.atan2(d.y, d.x);
      }
      // 直角の基準: 横の線に直角な線(灰色)
      const [rh, rv] = this.refs[i].children as THREE.Mesh[];
      rh.position.set(m.p.x, m.p.y, 0.04);
      rh.scale.set(L, 1, 1);
      rh.rotation.z = Math.atan2(m.tx.y, m.tx.x);
      rv.position.set(m.p.x, m.p.y, 0.04);
      rv.scale.set(L, 1, 1);
      rv.rotation.z = Math.atan2(m.tx.y, m.tx.x) + Math.PI / 2;
    });
  }
  /** 積分点 i の、曲げた後の位置 */
  gpPos(i: number, k: number, gp: 1 | 4) {
    const GPS: [number, number][] = gp === 4 ? [[-G, -G], [G, -G], [G, G], [-G, G]] : [[0, 0]];
    const q = this.map(GPS[i][0], GPS[i][1], k).p;
    return new THREE.Vector3(q.x, q.y, 0).add(this.group.position);
  }
}

export class Ch06Show extends ShowBase {
  info = { phase: -1, k: 0 };
  private lines: THREE.LineSegments;
  private geo = new THREE.BufferGeometry();
  private exact: THREE.Line;
  /** 大きな要素: 1次(左)と2次(右)。ロッキング・アワーグラスの場面では1次を真ん中に */
  private e1 = new BigElem(false);
  private e2 = new BigElem(true);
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
    this.scene.add(this.lines, this.exact, this.e1.group, this.e2.group, ...this.tags);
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

  private drawLock(k: number) {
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
  }

  protected tick() {
    const narrow = this.aspect < 1.2;
    for (const o of [this.lines, this.exact, ...this.tags, this.hg, this.e1.group, this.e2.group]) o.visible = false;
    if (this.sceneIndex === 0) this.tickOrders(this.cyc(26), narrow);
    else if (this.sceneIndex === 1) this.tickLock(this.cyc(32), narrow);
    else this.tickHour(this.cyc(32), narrow);
  }

  private say(i: number, text: string, color: string, x: number, y: number, size = 0.4) {
    const t = this.tags[i];
    t.visible = true;
    retag(t, text, color, size);
    t.position.set(x, y, 0.1);
  }

  /** 1次と2次: 同じ曲げで、辺がまっすぐのままか、曲がれるか */
  private tickOrders(t: number, narrow: boolean) {
    const gap = narrow ? 1.2 : 1.25;
    this.e1.group.visible = this.e2.group.visible = true;
    this.e1.group.position.set(-gap, -0.15, 0);
    this.e2.group.position.set(gap, -0.15, 0);
    const k = 0.62 * ramp(t, 8, 13);
    this.e1.set(k, 0, ramp(t, 13, 14.5));
    this.e2.set(k, 0, 0);
    this.say(0, narrow ? '1次: 角だけに節点' : '1次: 角だけに節点。辺はまっすぐ', C.mark, -gap, 0.75, 0.38);
    this.say(1, narrow ? '2次: 辺の真ん中にも' : '2次: 辺の真ん中にも節点。辺が曲がれる', C.tens, gap, 0.75, 0.38);
    this.tags[2].visible = t > 14;
    retag(this.tags[2], '赤い点線: 正しい曲がり', C.red, 0.36);
    this.tags[2].position.set(-gap, -0.95, 0.1);
    this.info.phase = t < 8 ? 0 : t < 17 ? 1 : 2;
    this.caption =
      t < 8
        ? '要素の節点は、1次は角の4つだけ、2次は辺の真ん中にも(四角形なら8つ)'
        : t < 17
          ? '同じように曲げる。2次は辺の真ん中の節点が動いて辺が曲がる。1次は辺がまっすぐのままで、台形にしかならない'
          : '1次は、細かく切って折れ線で曲がりをまねる。2次は少ない要素でも曲げを表せるが、節点が多く計算は重い';
    if (narrow) this.look(0, 0.1, 2.7, 1.7, 0, 4);
    else this.look(0, 0.1, 2.5, 1.2, 0, 4);
  }

  private tickLock(t: number, narrow: boolean) {
    // 0〜7 粗い分割の答え → 7〜20 なぜ(要素1つ、4つの積分点)→ 20〜32 細かい分割の答え
    const mesh = t < 7 || t >= 20;
    const k = t < 20 ? 0 : 1;
    if (mesh) {
      this.lines.visible = this.exact.visible = true;
      this.drawLock(k);
      const r = LOCK_CASES[k].r;
      this.say(0, `長さの向きに ${LOCK_CASES[k].nx} 個: 先端のたわみは正解の ${Math.round(r.ratio * 100)}%`, C.mark, 0, 1.45, 0.42);
      this.say(1, '正解の曲がり(点線)', C.red, this.X(LEN) - 0.3, LOCK_CASES[0].r.exact * AMP * SC + 0.25, 0.4);
    } else {
      this.e1.group.visible = true;
      this.e1.group.position.set(0, -0.1, 0);
      const kk = 0.62 * ramp(t, 8, 11);
      this.e1.set(kk, 4, ramp(t, 11, 12));
      const skew = t > 12;
      this.say(0, narrow ? '紫の十字 = 4つの積分点' : '1次の要素1つ。中の紫の十字 = 4つの積分点', C.mark, 0, 0.95, 0.38);
      this.tags[1].visible = skew;
      retag(this.tags[1], narrow ? '直角でない → 「ずれ」と数える' : '十字が直角でない(灰色とずれる)→ ソフトは「ずれ」と数える', C.red, 0.36);
      // スマホは映像の下に条件の札があるので、上に置く
      this.tags[1].position.set(0, narrow ? 1.25 : -0.95, 0.1);
      // スマホは札を減らす(点線の説明は語りにある)
      this.tags[2].visible = skew && !narrow;
      retag(this.tags[2], '赤い点線: 正しい曲がり(十字は直角のまま)', C.red, 0.34);
      this.tags[2].position.set(0, 1.3, 0.1);
    }
    this.info.phase = t < 7 ? 0 : t < 20 ? 1 : 2;
    this.info.k = k;
    this.caption =
      t < 7
        ? '細長い梁の、面の中の曲げ。端に曲げモーメントだけをかける。長さの向きに粗く切ると、たわみが小さすぎる'
        : t < 12
          ? 'なぜか。1次の要素1つを曲げる。辺はまっすぐなので、台形にしかならない'
          : t < 20
            ? '台形の中の積分点では、横と縦の線が直角でなくなる。ソフトは本来ない「ずれ(せん断)」があると数え、それに抵抗する。そのぶん硬すぎる(ロッキング)'
            : '長さの向きに細かくすると正解に近づく(2次の要素にする方法も)。引張・圧縮が主の部材なら、1次でも問題になりにくい';
    if (mesh) {
      if (narrow) this.look(0, 0.35, 2.4, 1.3, 0, 6);
      else this.look(0, 0.35, 2.6, 1.1, 0, 6);
    } else if (narrow) this.look(0, 0.0, 1.9, 1.9, 0, 4);
    else this.look(0, 0.1, 2.0, 1.2, 0, 4);
  }

  /** アワーグラス(積分点が1つ)と、軟化の局所化(模式図) */
  private tickHour(t: number, narrow: boolean) {
    const phase = t < 11 ? 0 : t < 20 ? 1 : 2;
    if (phase === 0) {
      // 要素1つ、積分点は真ん中の1つ。台形の形でも、真ん中では十字は直角のまま、長さも変わらない
      this.e1.group.visible = true;
      this.e1.group.position.set(0, -0.1, 0);
      const kk = 0.62 * Math.sin(Math.max(0, t - 2) * 1.6) * ramp(t, 2, 3);
      this.e1.set(kk, 1, 0);
      this.say(0, '積分点を真ん中の1つに減らす(低減積分)', C.mark, 0, 0.95, 0.38);
      this.tags[1].visible = t > 4;
      retag(this.tags[1], narrow ? '真ん中は直角のまま → 抵抗しない' : '真ん中では直角のまま、伸びもしない → この形に抵抗しない', C.red, 0.36);
      this.tags[1].position.set(0, narrow ? 1.25 : -0.95, 0.1);
      if (narrow) this.look(0, 0.0, 1.9, 1.9, 0, 4);
      else this.look(0, 0.1, 2.0, 1.2, 0, 4);
    } else {
      this.hg.visible = true;
      // 1辺 0.45 に対して 0.09 まで(大きくすると四角い要素が三角に見える)
      const w = phase === 1 ? 0.09 * Math.sin(t * 2.2) * ramp(t, 11.5, 13) : 0;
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
      const bd = phase === 2 ? ramp(t, 21, 23) : 0;
      this.band.visible = bd > 0.02;
      fade(this.band, 0.6 * bd);
      this.band.position.set(0.225, 0, 0.01);
      this.band.scale.x = 1 - 0.5 * ramp(t, 26, 28);
      this.say(0, phase === 1 ? 'アワーグラス: 力のいらない、互い違いの変形' : '軟化: ひび割れが1列の要素に集まる', phase === 1 ? C.mark : C.red, 0, 1.15, 0.42);
      if (narrow) this.look(0, 0, 1.8, 1.3, 0, 4);
      else this.look(0, 0, 2.2, 1.1, 0, 4);
    }
    this.info.phase = phase;
    this.caption =
      phase === 0
        ? 'ロッキングの直し方の1つは、積分点を真ん中の1つに減らすこと。真ん中では角が直角のままなので、本来ないずれは数えない'
        : phase === 1
          ? '代わりに、真ん中で何も変わらない形には硬さが出ない。隣どうしで互い違いに出ると、メッシュが砂時計の形に暴れる(アワーグラス)。抑える設定と、その影響を確かめる'
          : t < 26
            ? 'ひび割れて弱くなる材料では、壊れる所が1列の要素に集まる'
            : '要素を細かくすると、その幅も細くなり、耐力やエネルギーが要素の大きさで変わる。細かくするだけでは直らない';
  }
}
