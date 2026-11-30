import * as THREE from 'three';
import { I_WEAK, PY, elasticW, gmniaCurve, gmniaP, lengthOf, peOf, sectionM } from '../physics/buckle.ts';
import { writeStressColor } from './common.ts';
import { ShowBase, arrow, placeArrow, ramp, setArrow, tube } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像6「初期不整と座屈」。両端ピンの H形の柱(弱軸まわり)。この映像だけで分かるように(座屈ラボを前提にしない):
 *  0 座屈とは(曲げる力 P×y と戻す力の綱引き → 理想の柱は分かれ道で座屈、現実の柱は手前で → FEM の3つの道)
 *  → 1 線形固有値座屈(理想の構造が何倍で座屈するか。弾性座屈荷重。柱では現実はこれより下、薄い板は座屈後の余力で上回ることも)→ 2 初期不整(はじめの曲がり + 残留応力)+ 大変形(弾性)
 *  → 3 GMNIA(低減率は使わない。不整・大変形・降伏を入れて頂上 = 耐力を計算で出す。圧縮側の先から降伏)→ 5 並べる + 別途照査 → 6 実験室
 *  (中の場面 4「頂上の先」は映像から外して補足へ。MAIN で読み替える)
 * 曲がりは誇張(初期のゆがみ L/1000 を絵で 0.3)。押す力・耐力・色は計算値(色は真ん中の断面の計算から近似)。
 */

const LW = 5; // 柱の高さ(絵)
const SEC = 0.24; // 断面の幅(絵)
const EX = 60; // ずれの誇張(長さ L に対する比 → 絵)
const NEUTRAL = new THREE.Color('#9aa8bd');
const SY = 235;
const E = 205000;
const EY = SY / E;
/** 残留応力(σy に対する比。フランジの先の圧縮)。初期不整の場面から使う */
export const RS = 0.3;

/** ずれ(L を 1)→ 絵の横ずれ。大きなずれは縮めて描く */
function disp(d: number) {
  const v = d * LW * EX;
  return v < 0.9 ? v : 0.9 + 0.5 * Math.log(v / 0.9);
}

/** 曲がって色が付く H形の柱(フランジは x の向きに幅を持ち、x の向きに曲がる = 弱軸) */
class BucklingColumn {
  group = new THREE.Group();
  private boxes: { mesh: THREE.Mesh; base: Float32Array }[] = [];
  constructor() {
    const parts: [number, number, number, number][] = [
      // [幅 x, 奥行き z, 中心 z, 繊維の x の比]
      [SEC, 0.025, SEC / 2, 1],
      [SEC, 0.025, -SEC / 2, 1],
      [0.012, SEC - 0.025, 0, 1],
    ];
    for (const [w, d, zc] of parts) {
      const g = new THREE.BoxGeometry(w, LW, d, w > 0.1 ? 8 : 1, 50, 1);
      g.translate(0, LW / 2, zc);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }));
      mesh.frustumCulled = false;
      this.boxes.push({ mesh, base: new Float32Array(g.attributes.position.array as Float32Array) });
      this.group.add(mesh);
    }
  }
  /**
   * d: 真ん中の横ずれ(絵)。sAt(ξ, xr): 高さ ξ(0〜1)、断面の中の位置 xr(−1〜1、x の向き)の応力(σy を 1、圧縮を正)
   */
  update(d: number, sAt: (xi: number, xr: number) => number, mix: number) {
    for (const b of this.boxes) {
      const pos = b.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const col = b.mesh.geometry.attributes.color as THREE.BufferAttribute;
      const pa = pos.array as Float32Array;
      const ca = col.array as Float32Array;
      for (let i = 0; i < pos.count; i++) {
        const x = b.base[i * 3];
        const y = b.base[i * 3 + 1];
        const xi = y / LW;
        pa[i * 3] = x + d * Math.sin(Math.PI * xi);
        writeStressColor(ca, i * 3, sAt(xi, x / (SEC / 2)), mix, NEUTRAL);
      }
      pos.needsUpdate = true;
      col.needsUpdate = true;
      b.mesh.geometry.computeVertexNormals();
    }
  }
}

/** 柱の応力の関数: 押す力 P(Py を 1)、真ん中のずれ(初期 e0 + 増え分 w、L を 1)、弾性か弾塑性か */
function stressFn(lam: number, P: number, e0: number, w: number, plastic: boolean, rs = 0) {
  const L = lengthOf(lam);
  const kMid = (Math.PI / L) ** 2 * w * L;
  const xMax = 150; // 断面の端の x(mm)
  // 残留応力: フランジの先が圧縮、真ん中が引張(xr は断面の幅の中の位置 −1〜1)
  const res = (xr: number) => rs * (2 * Math.abs(xr) - 1);
  // 柱は +x の向きに曲がるので、押す力の通り道は断面の中心より −x の側にある → 曲げの圧縮は −x の側(曲がりの内側)に重なる
  if (!plastic) {
    const M = P * PY * (e0 + w) * L;
    return (xi: number, xr: number) => P + res(xr) - ((M * Math.sin(Math.PI * xi) * xr * xMax) / I_WEAK) / SY;
  }
  const { eps0 } = sectionM(P, kMid, rs);
  return (xi: number, xr: number) => Math.max(-1, Math.min(1, (eps0 - kMid * Math.sin(Math.PI * xi) * xr * xMax) / EY + res(xr)));
}

/** 真ん中の断面に残っている曲げの硬さ(弾性を 1)。押す力 P、ずれの増え分 w(λ̄ = 1)。座屈ラボの「いまの戻す力の上限」にあたる */
export function keepOf(P: number, w: number, lam = 1, rs = 0) {
  const L = lengthOf(lam);
  const k = (Math.PI / L) ** 2 * w * L;
  const dk = 1e-8;
  return Math.max(0, Math.min(1, (sectionM(P, k + dk, rs).M - sectionM(P, k, rs).M) / dk / (E * I_WEAK)));
}

export interface Lab5 {
  lam: number;
  e0: number;
  plastic: boolean;
  w: number;
  /** 残留応力(σy に対する比。0 = なし) */
  rs: number;
}

export class Stage5Show extends ShowBase {
  private cols = [new BucklingColumn(), new BucklingColumn(), new BucklingColumn()];
  private loads = [arrow(C.load), arrow(C.load), arrow(C.load)];
  private pins: THREE.Group[] = [];
  private mode: THREE.Mesh;
  private straight: THREE.Line;
  private tags = [tag('', C.mark, 0.55), tag('', C.mark, 0.55), tag('', C.mark, 0.55)];
  private loadTag = tag('', C.load, 0.6);
  /** 計算した曲線(λ̄ = 1、e0 = L/1000、残留応力あり) */
  curve = gmniaCurve(1, 0.001, 90, 0.03, RS);
  info = { phase: -1, P: 0, w: 0, stop: 0, mode: 0, keep: 1, tug: 0 };
  /** 見せる場面 → 中の場面(4「頂上の先」は補足へ) */
  map = [0, 7, 8, 1, 2, 3, 5, 6];
  /** 綱引き(おさらい): 曲げる力(オレンジ)と戻す力(青) */
  private armO = arrow(C.tens);
  private armB = arrow(C.back);
  private tagO = tag('曲げる力 P × y', C.tens, 0.8);
  private tagB = tag('戻す力', C.back, 0.8);
  lab: Lab5 = { lam: 1, e0: 0.001, plastic: true, w: 0.002, rs: RS };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // 柱の下の支えの記号が床に潜らないよう、床を支えの下に
    this.addFloor(-0.3);
    this.cols.forEach((c, i) => {
      this.scene.add(c.group);
      this.loads[i].scale.set(1.4, 1, 1.4);
      this.scene.add(this.loads[i]);
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 });
      const tri = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.22, 0.28, 3), m);
      tri.position.y = -0.14;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.4), m);
      top.position.y = LW + 0.03;
      g.add(tri, top);
      this.pins.push(g);
      this.scene.add(g, this.tags[i]);
    });
    const pts = Array.from({ length: 31 }, (_, k) => new THREE.Vector3(0.9 * Math.sin((Math.PI * k) / 30), (LW * k) / 30, 0.25));
    this.mode = tube(pts, 0.035, C.red, 0.8);
    (this.mode.material as THREE.MeshStandardMaterial).transparent = true;
    const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.25), new THREE.Vector3(0, LW, 0.25)]);
    this.straight = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: '#334155', dashSize: 0.1, gapSize: 0.07 }));
    this.straight.computeLineDistances();
    this.scene.add(this.mode, this.straight, this.loadTag, this.armO, this.armB, this.tagO, this.tagB);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  /** 柱 i を x0 に、押す力 P・ずれ(e0 + w)・色で置く */
  private pose(i: number, x0: number, lam: number, P: number, e0: number, w: number, plastic: boolean, mix: number, arrowLen = P, rs = 0) {
    const c = this.cols[i];
    c.group.visible = true;
    c.group.position.x = x0;
    const d = disp(e0 + w);
    c.update(d, stressFn(lam, P, e0, w, plastic, rs), mix);
    const ld = this.loads[i];
    ld.visible = arrowLen > 0.02;
    setArrow(ld, x0, LW + 0.12 + 1.4 * arrowLen, -1.4 * arrowLen);
    this.pins[i].visible = true;
    this.pins[i].position.x = x0;
  }

  private hide() {
    for (const c of this.cols) c.group.visible = false;
    for (const l of this.loads) l.visible = false;
    for (const p of this.pins) p.visible = false;
    for (const t of this.tags) t.visible = false;
    this.mode.visible = false;
    this.mode.position.x = 0;
    this.straight.visible = false;
    this.loadTag.visible = false;
    this.armO.visible = this.armB.visible = this.tagO.visible = this.tagB.visible = false;
  }

  private lookCol(narrow: boolean, cx = 0) {
    if (narrow) this.look(cx + 0.6, 3.3, 2.8, 4.0, 12, 8);
    else this.look(cx - 0.3, 3.3, 3.6, 4.9, 12, 8);
  }

  protected tick() {
    const s = this.map[this.sceneIndex] ?? 6;
    const c = this.clock;
    this.hide();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickIntro(this.cyc(30, c), narrow);
    else if (s === 1) this.tickEigen(this.cyc(24, c), narrow);
    else if (s === 2) this.tickImperfect(this.cyc(26, c), narrow);
    else if (s === 3) this.tickGmnia(this.cyc(30, c), narrow);
    else if (s === 4) this.tickControl(this.cyc(26, c), narrow);
    else if (s === 5) this.tickCompare(this.cyc(24, c), narrow);
    else if (s === 7) this.tickRoutes(this.cyc(22, c), narrow);
    else if (s === 8) this.tickSeparate(this.cyc(18, c), narrow);
    else this.tickLab(narrow);
  }

  // 0 座屈とは: 曲げる力 P×y と戻す力の綱引き
  private tickIntro(t: number, narrow: boolean) {
    const pe = peOf(1);
    // 押す力(座屈の力を 1): 0.5 で試しに曲げる → 1 まで上げる(分かれ道)
    const q = t < 10 ? 0.5 * ramp(t, 1, 3) : 0.5 + 0.5 * ramp(t, 10, 15);
    // 「もし少し曲がったら」の曲がり(模式図。大きさに意味はない)
    const y = 0.3 * ramp(t, 4, 5.5) * (1 - ramp(t, 22, 23.5));
    const P = q * pe;
    // 色は付けない(綱引きの話。λ̄ = 1 では座屈の力 = 降伏の力なので、色を付けると全体が赤くなる)
    this.pose(0, 0, 1, P, 0, 0, false, 0);
    this.cols[0].update(y, () => P, 0);
    // 綱引きの矢印(真ん中の高さ)。曲げる力 ∝ P × y、戻す力 ∝ (柱で決まる強さ) × y。現実の柱では戻す力の上限が削られる(16〜22 秒)
    const B = 1.5;
    const cut = 1 - 0.33 * ramp(t, 17, 20) * (1 - ramp(t, 22, 23.5));
    const show = y > 0.02;
    const yo = LW / 2 + 0.28;
    const yb = LW / 2 - 0.28;
    this.armO.visible = this.armB.visible = show;
    placeArrow(this.armO, y + 0.15, yo, 0, B * q, 0);
    placeArrow(this.armB, y + 0.15 + B * cut, yb, 0, -B * cut, 0);
    this.tagO.visible = this.tagB.visible = show;
    this.tagO.position.set(y + 0.15 + B * q + 1.25, yo + 0.05, 0);
    retag(this.tagB, cut < 0.99 ? '戻す力(上限が削られる)' : '戻す力', C.back, 0.8);
    this.tagB.position.set(y + 0.15 + B * cut + (cut < 0.99 ? 1.9 : 0.85), yb - 0.05, 0);
    this.info.phase = t < 4 ? 0 : t < 10 ? 1 : t < 16 ? 2 : t < 23 ? 3 : 4;
    this.info.tug = q;
    this.caption =
      t < 4
        ? '細長い柱を上から押す。座屈とは何か'
        : t < 10
          ? 'もし少し曲がったら: 曲げる力(オレンジ)より戻す力(青)が強いので、まっすぐに戻る'
          : t < 16
            ? '押す力を上げると、曲げる力が戻す力に追いつく。そこが座屈の力(理想の柱)'
            : t < 23
              ? '現実の柱は、はじめの曲がりと縁の降伏で戻す力の上限が削られ、もっと手前で座屈する'
              : 'FEM で座屈を扱う道は3つ。解析の条件の「座屈の評価」で選ぶ';
    this.lookCol(narrow);
  }

  // 1 線形固有値座屈
  private tickEigen(t: number, narrow: boolean) {
    const ref = 0.5;
    const grow = ramp(t, 4, 8);
    const arrowP = ref * (1 + grow * (peOf(1) / ref - 1));
    this.pose(0, 0, 1, ref, 0, 0, false, 0.6, arrowP);
    const m = ramp(t, 9, 11);
    this.mode.visible = m > 0.01;
    fade(this.mode, 0.85 * m);
    this.loadTag.visible = true;
    retag(this.loadTag, grow < 0.5 ? '基準の荷重 P' : `P × α_cr(= ${(peOf(1) / ref).toFixed(1)})`, C.load, 0.6);
    // 長い札(P × α_cr)は、押す力の矢印にかからないよう右へ
    this.loadTag.position.set(grow < 0.5 ? 1.15 : 1.75, LW + 1.0, 0);
    this.info.phase = t < 4 ? 0 : t < 9 ? 1 : t < 15 ? 2 : 3;
    this.info.mode = m;
    this.caption =
      t < 4
        ? '② 線形固有値座屈: まっすぐで降伏しない理想の柱に、基準の荷重をかける'
        : t < 9
          ? '何倍にしたら座屈するか(倍率 α_cr)を、FEM が求める'
          : t < 15
            ? 'あわせて、曲がり始める形(座屈モード)が出る'
            : '理論式の弾性座屈荷重と同じ値。降伏も不整もない理想の値(柱では現実はこれより下)';
    this.lookCol(narrow);
  }

  // 2 初期のゆがみ + 形の非線形(弾性)
  private tickImperfect(t: number, narrow: boolean) {
    const e0 = 0.001;
    const P = 0.95 * ramp(t, 6, 20);
    const w = elasticW(1, e0, P);
    this.straight.visible = true;
    this.pose(0, 0, 1, P, e0, w, false, 0.8, P, RS);
    this.info.phase = t < 3 ? 0 : t < 6 ? 1 : t < 14 ? 2 : 3;
    this.info.P = P;
    this.info.w = w;
    this.caption =
      t < 3
        ? '③ の1つ目の材料、初期不整: まず、はじめの曲がり。最初の形を少し曲げておく'
        : t < 6
          ? 'もう1つは残留応力。溶接でフランジの先は圧縮(青)、真ん中は引張(オレンジ)'
          : t < 14
            ? '大変形で押すと、押し始めから曲がりが増える(この章の前半と同じ)'
            : '座屈の力に近づくと急に増える。この柱では材料が弾性のままなので、まだ頂上(耐力)が出ない';
    this.lookCol(narrow);
  }

  // 3 材料の非線形も入れる(耐力)
  private tickGmnia(t: number, narrow: boolean) {
    const pts = this.curve.pts;
    // 頂上まではゆっくり(3〜17 秒)、その先の下り坂は短く(17〜25 秒)
    const kPeak = Math.max(1, pts.findIndex(([ww]) => ww >= this.curve.wPeak));
    const k = Math.min(pts.length - 1, t < 17 ? Math.round(ramp(t, 3, 17) * kPeak) : kPeak + Math.round(ramp(t, 17, 25) * (pts.length - 1 - kPeak)));
    const [w, P] = pts[k];
    this.straight.visible = true;
    this.pose(0, 0, 1, P, 0.001, w, true, 1, P, RS);
    this.info.phase = t < 3 ? 0 : w < this.curve.wPeak ? 1 : t < 26 ? 2 : 3;
    this.info.P = P;
    this.info.w = w;
    this.info.keep = keepOf(P, w, 1, RS);
    this.caption =
      t < 3
        ? '③ FEM の中で: 初期不整・大変形に、降伏も入れて押す(= GMNIA)'
        : w < this.curve.wPeak
          ? '圧縮が重なる内側の、フランジの先から降伏。そこは踏ん張れず、戻す力の上限が削られる'
          : t < 26
            ? '上限が押す力まで削られた所が頂上 = 耐力。理論の値より下がる分が、計算の中で出る'
            : '頂上の先の追い方(変位で刻む)は補足へ';
    this.lookCol(narrow);
  }

  // 4 頂上の先は、変位で刻む
  private tickControl(t: number, narrow: boolean) {
    const pts = this.curve.pts;
    const stopAt = pts.findIndex(([w]) => w >= this.curve.wPeak);
    const f = ramp(t, 2, 22);
    let k = Math.floor(f * (pts.length - 1));
    const loadCtrl = t < 11;
    if (loadCtrl) k = Math.min(k * 2, stopAt);
    const [w, P] = pts[Math.min(pts.length - 1, k)];
    this.straight.visible = true;
    this.pose(0, 0, 1, P, 0.001, w, true, 1);
    this.info.phase = loadCtrl ? (k >= stopAt ? 1 : 0) : 2;
    this.info.P = P;
    this.info.w = w;
    this.info.stop = loadCtrl ? 1 : 0;
    this.caption = loadCtrl ? (k >= stopAt ? '荷重で刻むと、頂上の先で答えが出なくなる' : '荷重を刻んで押していくと…') : 'ずれ(変位)で刻むと、下り坂まで追える。弧長法も同じ目的';
    this.lookCol(narrow);
  }

  // 5 3つを並べる
  private tickCompare(t: number, narrow: boolean) {
    this.threeRoutes(1);
    this.info.phase = t < 8 ? 0 : 1;
    this.caption = t < 8 ? '3つの道で、出てくる答えが違う' : '協議では、どの道で座屈を見たかを、まず確かめる';
    this.lookRoutes(narrow);
  }

  /** 3つの道を並べる: ① 別途照査(まっすぐ、応力の色)② 線形固有値座屈(まっすぐ + 座屈の形)③ GMNIA(頂上) */
  private threeRoutes(show: number, labels = ['① 別途照査: 応力だけ', '② 固有値座屈: 1.00', `③ GMNIA: ${this.curve.peak.toFixed(2)}`]) {
    const gm = this.curve;
    const xs = [-2.6, 0, 2.6];
    const k = [ramp(show, 0, 0.33), ramp(show, 0.33, 0.66), ramp(show, 0.66, 1)];
    if (k[0] > 0.01) this.pose(0, xs[0], 1, 0.4, 0, 0, false, 1, 0.6);
    if (k[1] > 0.01) {
      this.pose(1, xs[1], 1, 0.4, 0, 0, false, 0.3, 1.0);
      this.mode.visible = true;
      fade(this.mode, 0.85 * k[1]);
      this.mode.position.x = xs[1];
    }
    if (k[2] > 0.01) this.pose(2, xs[2], 1, gm.peak, 0.001, gm.wPeak, true, 1, gm.peak, RS);
    this.tags.forEach((tg, i) => {
      retag(tg, labels[i], C.mark, 0.8);
      tg.visible = k[i] > 0.5;
      tg.position.set(xs[i] + 0.35, -0.55 - (i % 2) * 0.45, 0.5);
    });
  }

  private lookRoutes(narrow: boolean) {
    if (narrow) this.look(0.4, 3.0, 4.8, 4.6, 8, 8);
    else this.look(0.2, 3.3, 4.6, 4.0, 8, 8);
  }

  // 7 3つの道(解析の条件の「座屈の評価」)
  private tickRoutes(t: number, narrow: boolean) {
    const show = t < 3 ? 0 : t < 13 ? ((t - 3) / 10) * 1.0 : 1;
    this.threeRoutes(show, ['① 別途照査', '② 線形固有値座屈', '③ FEM の中で(GMNIA)']);
    this.info.phase = t < 3 ? 0 : t < 6.3 ? 1 : t < 9.6 ? 2 : t < 13 ? 3 : 4;
    this.caption =
      t < 3
        ? '解析の条件の「座屈の評価」は、3つの道から選ぶ'
        : t < 6.3
          ? '① 別途照査: FEM は応力だけ。座屈は設計の式で見る'
          : t < 9.6
            ? '② 線形固有値座屈: 理想の柱が、何倍で座屈するか'
            : t < 13
              ? '③ FEM の中で座屈させて、耐力を出す'
              : '③ は、材料・形・初期不整をそろえた組み合わせ。名前は GMNIA';
    this.lookRoutes(narrow);
  }

  // 8 ① 別途照査: FEM は応力だけ、座屈は設計の式で
  private tickSeparate(t: number, narrow: boolean) {
    const P = 0.4 * ramp(t, 1, 4);
    this.pose(0, 0, 1, P, 0, 0, false, 1);
    this.info.phase = t < 5 ? 0 : t < 11 ? 1 : 2;
    this.info.P = P;
    this.caption =
      t < 5
        ? '① 別途照査: 材料は弾性・小さな変形のまま押し、応力を出す'
        : t < 11
          ? 'FEM の中では、柱はまっすぐのまま。座屈は起きない'
          : '座屈は FEM の外で: 設計の式の許容値と、その応力を比べる';
    this.lookCol(narrow);
  }

  // 6 実験室
  private tickLab(narrow: boolean) {
    const L = this.lab;
    const P = L.plastic ? gmniaP(L.lam, L.e0, L.w, L.rs) : Math.min(0.999 * peOf(L.lam), (peOf(L.lam) * L.w) / (L.e0 + L.w));
    this.straight.visible = true;
    this.pose(0, 0, L.lam, P, L.e0, L.w, L.plastic, 1, P, L.rs);
    this.info.phase = -1;
    this.info.P = P;
    this.caption = '';
    this.mode.position.x = 0;
    this.lookCol(narrow);
  }
}

