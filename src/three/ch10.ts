import * as THREE from 'three';
import { ShowBase, arrow, placeArrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { Graph } from './ch07.ts';
import { fatigueLife, hSection, propRemoval, stageShare } from '../physics/stage.ts';

/**
 * 10章 既設構造物と施工段階。
 * 0: 既設は力がかかった状態から — 自重の応力 140 の上に、新しい荷重の 80 を足す(説明用の例の値。足し合わせは線形の範囲)
 * 1: 劣化と断面の欠け — H-600×300×12×20 のフランジが外から 4 mm 減る(断面係数は計算値。板厚は見やすく 2 倍)
 * 2: 施工の順序 — 2本のばね(stageShare。計算値)。既設に自重 → 補強を無応力で足す → 荷重。最初から入れたモデルと比べる
 * 3: 支えを外す — 2径間の連続梁の真ん中の仮の支えを外す(propRemoval。曲げの図は計算値、たわみは誇張)
 * 4: 地盤・水・温度との連成 — 要るかどうかを判断する(模式図)
 * 5: 疲労 — 応力の幅と回数(S-N の線、傾き 3。計算値)
 * 6: 実験室 — 補強を足す時期・補強の硬さ・荷重を変えて、分担を比べる
 */

export interface Lab10 {
  before: number; // 補強を足す前にかかっていた自重の割合
  k2: number; // 補強の硬さ(既設を 1 として)
  P: number; // 補強の後の荷重(自重 100 に対して)
}
export const STAGE = { k1: 1, k2: 1, W: 100, P: 50 };
export const SHARE = stageShare(STAGE);
export const PROP = propRemoval({ w: 1, L: 1 });
const SEC0 = { H: 600, B: 300, tw: 12, tf: 20 };
export const Z0 = hSection(SEC0).Z;
/** フランジが外から loss mm 減ったときの断面係数の比 */
export const zRatio = (loss: number) => hSection({ ...SEC0, H: SEC0.H - 2 * loss, tf: SEC0.tf - loss }).Z / Z0;
export const FAT_REF = { ds: 100, N: 2e6 };
export const EX0 = { dead: 140, add: 80, fy: 235 };

const box = (w: number, h: number, d: number, color: string, opacity = 1) =>
  new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.15, transparent: opacity < 1, opacity }));
const support = () => new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 3), new THREE.MeshStandardMaterial({ color: '#64748b' }));

/** 曲がる梁(短い箱を曲線に沿って並べる) */
class SegBeam {
  group = new THREE.Group();
  segs: THREE.Mesh[] = [];
  constructor(
    public len: number,
    n: number,
    h: number,
    color = '#9aa8bd',
  ) {
    for (let i = 0; i < n; i++) {
      const m = box(len / n + 0.004, h, 0.5, color);
      this.segs.push(m);
      this.group.add(m);
    }
  }
  /** y(x)(x は 0〜len)で置き直す */
  shape(y: (x: number) => number) {
    const n = this.segs.length;
    this.segs.forEach((m, i) => {
      const x0 = (i * this.len) / n;
      const x1 = ((i + 1) * this.len) / n;
      const y0 = y(x0);
      const y1 = y(x1);
      m.position.set((x0 + x1) / 2 - this.len / 2, (y0 + y1) / 2, 0);
      m.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    });
  }
}

export class Ch10Show extends ShowBase {
  info = { phase: -1, F1: 0, F2: 0, F1all: 0, F2all: 0, before: 1, k2: 1, P: 50 };
  lab: Lab10 = { before: 1, k2: 1, P: 50 };
  private tags = [0, 1, 2, 3, 4, 5].map(() => tag('', C.mark, 0.4));
  private all: THREE.Object3D[] = [];
  // 0: 既設の応力
  private beam0 = new SegBeam(4, 24, 0.28);
  private sup0 = [support(), support()];
  private load0 = arrow(C.load);
  private barDead = box(0.4, 1, 0.4, '#94a3b8');
  private barAdd = box(0.4, 1, 0.4, C.tens);
  private yieldLine = box(1.3, 0.02, 0.02, C.red);
  // 1: 断面
  private hsec = new THREE.Group();
  private flT = box(1, 1, 1.6, '#9aa8bd');
  private flB = box(1, 1, 1.6, '#9aa8bd');
  private web = box(1, 1, 1.6, '#9aa8bd');
  private rustT = box(1, 1, 1.62, '#b45309', 0.55);
  private rustB = box(1, 1, 1.62, '#b45309', 0.55);
  // 2: 施工の順序(実験室も)
  private slab = box(3, 0.22, 1.2, '#9aa8bd');
  private post1 = box(0.24, 1, 0.24, '#7c8aa3');
  private post2 = box(0.24, 1, 0.24, '#0284c7');
  private mark2 = box(0.5, 0.02, 0.02, C.mark);
  private rails = [0, 1].map(() => box(0.06, 2.6, 0.06, '#cbd5e1'));
  private loadW = arrow(C.load);
  private loadP = arrow(C.tens);
  private bF1 = box(0.32, 1, 0.32, '#7c8aa3');
  private bF2 = box(0.32, 1, 0.32, '#0284c7');
  private gF1 = box(0.32, 1, 0.32, '#7c8aa3', 0.3);
  private gF2 = box(0.32, 1, 0.32, '#0284c7', 0.3);
  // 3: 支えを外す
  private beam3 = new SegBeam(4, 40, 0.18);
  private sup3 = [support(), support()];
  private prop3 = box(0.16, 1, 0.16, '#a16207');
  private wArrows = Array.from({ length: 9 }, () => arrow(C.load));
  private rArrow = arrow(C.red);
  private mLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: C.mark }));
  private mFill = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  private lastOff = -1;
  private mBase = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#94a3b8' }));
  // 4: 連成
  private soil = box(1.7, 0.5, 1.1, '#d8c9a8');
  private foot = box(1.1, 0.3, 0.9, '#9aa8bd');
  private springs = [0, 1, 2].map(() => box(0.06, 0.35, 0.06, C.mark));
  private pier = box(0.35, 1.8, 0.35, '#9aa8bd');
  private water = box(1.7, 0.9, 1.1, '#38bdf8', 0.3);
  private mass = box(1.3, 0.9, 0.9, '#9aa8bd');
  private heat = box(0.7, 0.45, 0.92, '#f97316', 0.75);
  // 5: 疲労
  private gW = new Graph(1.7, 1.0, 0);
  private gSN = new Graph(2.3, 1.6, 0);
  private rangeBar = box(0.03, 1, 0.03, C.red);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.6);
    this.hsec.add(this.flT, this.flB, this.web, this.rustT, this.rustB);
    this.mBase.geometry.setFromPoints([new THREE.Vector3(-2, 0, 0), new THREE.Vector3(2, 0, 0)]);
    this.all = [
      this.beam0.group, ...this.sup0, this.load0, this.barDead, this.barAdd, this.yieldLine,
      this.hsec,
      this.slab, ...this.rails, this.post1, this.post2, this.mark2, this.loadW, this.loadP, this.bF1, this.bF2, this.gF1, this.gF2,
      this.beam3.group, ...this.sup3, this.prop3, ...this.wArrows, this.rArrow, this.mLine, this.mFill, this.mBase,
      this.soil, this.foot, ...this.springs, this.pier, this.water, this.mass, this.heat,
      this.gW.group, this.gSN.group, this.rangeBar,
      ...this.tags,
    ];
    this.scene.add(...this.all);
    this.setScene(0);
  }

  protected tick() {
    for (const o of this.all) o.visible = false;
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickExisting(this.cyc(22), narrow);
    else if (s === 1) this.tickSection(this.cyc(18), narrow);
    else if (s === 2) this.tickStage(this.cyc(26), narrow);
    else if (s === 3) this.tickProp(this.cyc(24), narrow);
    else if (s === 4) this.tickCouple(this.cyc(22), narrow);
    else if (s === 5) this.tickFatigue(this.cyc(22), narrow);
    else this.tickLab(narrow);
  }

  private say(i: number, on: boolean, text: string, color: string, x: number, y: number, z = 0, size = 0.4) {
    const t = this.tags[i];
    t.visible = on;
    if (!on) return;
    retag(t, text, color, size);
    t.position.set(x, y, z);
  }

  /** 縦の棒(y0 から高さ h) */
  private bar(m: THREE.Mesh, x: number, y0: number, h: number, z = 0) {
    m.visible = h > 0.005;
    m.scale.y = Math.max(0.005, h);
    m.position.set(x, y0 + Math.max(0.005, h) / 2, z);
  }

  private tickExisting(t: number, narrow: boolean) {
    const sag = 0.22;
    this.beam0.group.visible = true;
    this.beam0.shape((x) => 0.8 - sag * Math.sin((Math.PI * x) / 4) * (1 + 0.25 * ramp(t, 4, 8)));
    this.sup0.forEach((m, i) => {
      m.visible = true;
      m.position.set(i ? 2 : -2, 0.54, 0);
    });
    setArrow(this.load0, 0, 2.0, -(0.9 * ramp(t, 4, 6)));
    const S = 0.0075;
    const bx = narrow ? 2.9 : 2.75;
    const slide = ramp(t, 9, 12);
    this.bar(this.barDead, bx, -0.5, t < 5 ? EX0.dead * S * ramp(t, 0.5, 2.5) : slide > 0 ? EX0.dead * S : 0);
    this.barDead.visible = t < 5 || slide > 0;
    const addOn = ramp(t, 5, 7);
    this.bar(this.barAdd, bx, -0.5 + EX0.dead * S * slide, EX0.add * S * addOn);
    this.barAdd.visible = t >= 5;
    this.yieldLine.visible = true;
    this.yieldLine.position.set(bx, -0.5 + EX0.fy * S, 0);
    this.say(0, true, `降伏 ${EX0.fy}`, C.red, bx + 0.25, -0.5 + EX0.fy * S + 0.2);
    const total = EX0.dead + EX0.add;
    this.say(
      1,
      t > 0.5,
      t < 5 ? `自重の応力 ${EX0.dead}` : slide < 0.5 ? `荷重だけ ${EX0.add}(降伏の ${Math.round((EX0.add / EX0.fy) * 100)}%)` : `${EX0.dead} + ${EX0.add} = ${total}(降伏の ${Math.round((total / EX0.fy) * 100)}%)`,
      t < 5 ? '#55637b' : slide < 0.5 ? C.tens : C.red,
      bx - 0.2,
      2.55,
    );
    this.say(2, (t > 0.5 && t < 4.5) || t >= 15, t < 15 ? '既設: すでにたわみ・応力がある' : '初期の状態は調査・実測から', t < 15 ? '#1f2a44' : C.mark, 0, 1.55);
    this.info.phase = t < 5 ? 0 : t < 9 ? 1 : t < 15 ? 2 : 3;
    this.caption =
      t < 5
        ? '既設の構造は、解析の始めから自重の応力・たわみ・ひび割れを持っている'
        : t < 9
          ? '新しい荷重だけを解くと、余裕は大きく見える'
          : t < 15
            ? 'すでにある応力に足すと、降伏の近くまで来ている(足し合わせてよいのは線形の範囲だけ)'
            : '初期の状態は、図書だけでなく調査・実測・施工の履歴から作る。分からない値は幅を持たせて感度を見る';
    if (narrow) this.look(0.7, 0.9, 2.9, 1.9, 10, 8);
    else this.look(0.6, 0.9, 3.0, 1.5, 10, 8);
  }

  private tickSection(t: number, narrow: boolean) {
    this.hsec.visible = true;
    const k = 0.003; // mm → 3D
    const ex = 2; // 板厚の誇張
    const loss = 4 * ramp(t, 3, 9);
    const tf = (SEC0.tf - loss) * k * ex;
    const H = SEC0.H * k;
    const top = H / 2 - loss * k * ex; // 外から減る
    const B = SEC0.B * k;
    this.flT.scale.set(B, tf, 1);
    this.flT.position.set(0, top - tf / 2, 0);
    this.flB.scale.set(B, tf, 1);
    this.flB.position.set(0, -top + tf / 2, 0);
    const hw = 2 * top - 2 * tf;
    this.web.scale.set(SEC0.tw * k * ex, hw, 1);
    this.web.position.set(0, 0, 0);
    const lossH = Math.max(0.001, loss * k * ex);
    const rustOn = loss > 0.05;
    this.rustT.scale.set(B, lossH, 1);
    this.rustT.position.set(0, H / 2 - lossH / 2, 0);
    this.rustB.scale.set(B, lossH, 1);
    this.rustB.position.set(0, -H / 2 + lossH / 2, 0);
    fade(this.rustT, rustOn ? 0.55 * (1 - ramp(t, 9, 11)) + 0.2 : 0);
    fade(this.rustB, rustOn ? 0.55 * (1 - ramp(t, 9, 11)) + 0.2 : 0);
    this.hsec.position.set(0, 0.6, 0);
    const r = zRatio(loss);
    this.say(0, true, `フランジの板厚 ${(SEC0.tf - loss).toFixed(0)} mm(元は ${SEC0.tf})`, '#1f2a44', 0, 1.75);
    this.say(1, true, `弾性断面係数 ${Math.round(r * 100)}%`, r < 0.99 ? C.red : C.mark, 0, -0.35);
    this.info.phase = t < 3 ? 0 : t < 11 ? 1 : 2;
    this.caption =
      t < 3
        ? 'H-600×300×12×20。曲げは、主にフランジが受け持つ'
        : t < 11
          ? `フランジが外から 4 mm ずつ減ると、弾性断面係数は約 ${Math.round((1 - zRatio(4)) * 100)}% 下がる(初めて降伏する曲げも同じだけ)`
          : '局部座屈・横座屈を含む耐力は、別に確かめる。劣化した断面は点検・実測の値で入れ、穴や欠けのまわりの応力の集まりも見る';
    if (narrow) this.look(0, 0.7, 1.6, 1.7, 30, 12);
    else this.look(0, 0.7, 2.0, 1.5, 30, 12);
  }

  /** 2本のばねの絵と力の棒。cmp = 最初から入れたモデルの比べを出す */
  private drawStage(o: { k2: number; W: number; P: number; before: number; wOn: number; pOn: number; k2On: boolean; cmp: boolean }) {
    const loadNow = { W: o.W * o.wOn, P: o.P * o.pOn };
    // 補強を足す前は、かけた自重を既設だけで受ける
    const fullBefore = o.before;
    const wBefore = Math.min(loadNow.W, o.W * fullBefore);
    const r = stageShare({ k1: 1, k2: o.k2On ? o.k2 : 0, W: loadNow.W, P: loadNow.P, before: loadNow.W > 0 ? wBefore / loadNow.W : 1 });
    const all = stageShare({ k1: 1, k2: o.k2, W: o.W, P: o.P });
    const US = 0.004;
    const yTop = 1.7 - r.u * US;
    this.slab.visible = true;
    this.slab.position.set(0, yTop + 0.11, 0);
    const h = yTop + 0.6;
    this.post1.visible = true;
    this.post1.scale.y = h;
    this.post1.position.set(-0.9, -0.6 + h / 2, 0);
    this.post2.visible = o.k2On;
    this.post2.scale.set(0.6 + 0.4 * Math.min(2, o.k2), h, 0.6 + 0.4 * Math.min(2, o.k2));
    this.post2.position.set(0.9, -0.6 + h / 2, 0);
    // 補強を取り付けた位置の印
    const yAtt = 1.7 - r.u0 * US;
    this.mark2.visible = o.k2On;
    this.mark2.position.set(0.9, yAtt, 0.2);
    this.rails.forEach((r, i) => {
      r.visible = true;
      r.position.set(i ? 1.62 : -1.62, 0.7, 0);
    });
    setArrow(this.loadW, -0.25, yTop + 1.05, -0.8 * o.wOn);
    setArrow(this.loadP, 0.25, yTop + 1.05, -0.8 * o.pOn * Math.min(1.5, o.P / 50));
    const FS = 0.011;
    this.bar(this.bF1, -1.9, -0.6, r.F1 * FS);
    this.bar(this.bF2, 1.9, -0.6, r.F2 * FS);
    this.bF2.visible = o.k2On && r.F2 * FS > 0.005;
    this.gF1.visible = this.gF2.visible = false;
    if (o.cmp) {
      this.bar(this.gF1, -2.35, -0.6, all.F1all * FS);
      this.bar(this.gF2, 2.35, -0.6, all.F2all * FS);
    }
    return { r, all };
  }

  /** 最初から入れたモデルの値を、薄い棒の上に */
  private cmpTags(on: boolean, all: { F1all: number; F2all: number }) {
    this.say(4, on, `最初から ${Math.round(all.F1all)}`, C.red, -2.35, -0.6 + all.F1all * 0.011 + 0.25, 0, 0.36);
    this.say(5, on, `最初から ${Math.round(all.F2all)}`, C.red, 2.35, -0.6 + all.F2all * 0.011 + 0.25, 0, 0.36);
  }

  private tickStage(t: number, narrow: boolean) {
    const wOn = ramp(t, 1, 5);
    const k2On = t > 6.5;
    const pOn = ramp(t, 9.5, 13.5);
    const cmp = t > 16;
    fade(this.post2, ramp(t, 6.5, 8));
    const { r, all } = this.drawStage({ k2: STAGE.k2, W: STAGE.W, P: STAGE.P, before: 1, wOn, pOn, k2On, cmp });
    this.say(0, t > 1, `自重 ${Math.round(STAGE.W * wOn)}`, C.load, -0.75, 2.95);
    this.say(1, t > 9.5, `荷重 ${Math.round(STAGE.P * pOn)}`, C.tens, 0.75, 2.95);
    this.say(2, true, `既設 ${Math.round(r.F1)}`, '#55637b', -1.9, -0.6 + r.F1 * 0.011 + 0.25);
    this.say(3, k2On, t < 9.5 ? '補強を無応力で足す(力 0)' : `補強 ${Math.round(r.F2)}`, C.back, 1.9, -0.6 + Math.max(r.F2 * 0.011, 0.1) + 0.25);
    this.cmpTags(cmp, all);
    if (!cmp) this.say(5, k2On, '取り付けた位置', C.mark, 1.6, 1.7 - r.u0 * 0.004 + 0.05);
    Object.assign(this.info, { phase: t < 6.5 ? 0 : t < 9.5 ? 1 : t < 16 ? 2 : 3, F1: r.F1, F2: r.F2, F1all: all.F1all, F2all: all.F2all });
    this.caption =
      t < 6.5
        ? '既設の柱(ばね)が自重で縮む。上の板は傾かず、まっすぐ下がる模型'
        : t < 9.5
          ? '補強を無応力で足す。足した直後は、それまでの自重を負担しない'
          : t < 16
            ? 'この後の荷重は、2本で分担する。補強が受けるのは、取り付けた後に縮んだ分だけ'
            : `最初から補強を入れたモデルは、補強の力を${Math.round(SHARE.F2all / SHARE.F2)}倍に見積もり、既設の力を小さく見積もる`;
    if (narrow) this.look(0, 1.0, 2.6, 2.0, 12, 8);
    else this.look(0, 1.0, 3.1, 1.7, 12, 8);
  }

  private tickProp(t: number, narrow: boolean) {
    const L = 2;
    const off = ramp(t, 6, 11);
    // 曲げ(w = 1、L = 1 の値を L 倍して描く)。連続梁 → 単純梁
    const Mc = (x: number) => {
      const s = x <= L ? x : 2 * L - x;
      return (3 / 8) * L * s - (s * s) / 2;
    };
    const Ms = (x: number) => (x * (2 * L - x)) / 2;
    const M = (x: number) => (1 - off) * Mc(x) + off * Ms(x);
    // たわみの形(単純梁の最大を 0.3 に)。連続梁は同じ尺度でほぼ平ら
    const EIk = 0.3 / ((5 * (2 * L) ** 4) / 384);
    const yc = (x: number) => {
      const s = x <= L ? x : 2 * L - x;
      return (L ** 3 * s - 3 * L * s ** 3 + 2 * s ** 4) / 48;
    };
    const ys = (x: number) => (x * ((2 * L) ** 3 - 2 * 2 * L * x * x + x ** 3)) / 24;
    const y = (x: number) => 1.5 - EIk * ((1 - off) * yc(x) + off * ys(x));
    this.beam3.group.visible = true;
    this.beam3.shape(y);
    this.sup3.forEach((m, i) => {
      m.visible = true;
      m.position.set(i ? 2 : -2, 1.29, 0);
    });
    this.prop3.visible = off < 0.98;
    this.prop3.scale.y = 2.01;
    // 外すときは下へ動かさず消す(下へ動かすと床に潜る)
    this.prop3.position.set(0, -0.6 + 1.005, 0);
    fade(this.prop3, 1 - off);
    this.wArrows.forEach((a, i) => {
      const x = -2 + (4 * (i + 0.5)) / this.wArrows.length;
      setArrow(a, x, y(x + 2) + 0.75, -0.5);
      a.scale.setScalar(0.6);
    });
    const rOn = ramp(t, 6, 8) * (1 - ramp(t, 11, 12));
    placeArrow(this.rArrow, 0, 1.65 + 0.85 * rOn, 0.4, 0, -0.85 * rOn);
    // 曲げの図(正 = 下が引張、下に描く)
    const ms = 0.35;
    const base = 0.35;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 80; i++) {
      const x = (2 * L * i) / 80;
      pts.push(new THREE.Vector3(x - 2, base - M(x) * ms, 0));
    }
    if (off !== this.lastOff) {
    this.lastOff = off;
    this.mLine.geometry.dispose();
    this.mLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    const tri: number[] = [];
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      tri.push(a.x, base, 0, a.x, a.y, 0, b.x, b.y, 0, a.x, base, 0, b.x, b.y, 0, b.x, base, 0);
    }
    this.mFill.geometry.dispose();
    this.mFill.geometry = new THREE.BufferGeometry();
    this.mFill.geometry.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3));
    }
    this.mFill.visible = true;
    this.mLine.visible = this.mBase.visible = true;
    this.mBase.position.set(0, base, 0);
    const mid = M(L);
    this.say(0, true, `真ん中の曲げ ${mid >= 0 ? '+' : '−'}${Math.abs(mid / (L * L)).toFixed(3)} wL²`, mid >= 0 ? C.mark : C.red, 0.95, base - mid * ms + (mid >= 0 ? -0.3 : 0.3));
    this.say(1, t < 6, '仮の支え(支保工)', '#a16207', -0.95, 0.95);
    this.say(2, t >= 6 && t < 12, '外す = 支えの力を逆向きに', C.red, 0, 2.85);
    this.say(4, true, '曲げ', C.mark, -2.3, base);
    this.info.phase = t < 6 ? 0 : t < 12 ? 1 : 2;
    this.caption =
      t < 6
        ? '固まった梁(または鋼の桁)を仮の支え(支保工)が真ん中で支えている間は、真ん中の曲げは小さく、上が引張'
        : t < 12
          ? '支えを外すことは、支えが受けていた力を逆向きにかけること。その力は梁へ移る'
          : `外した後は1本の長い梁。真ん中の曲げは向きが逆になり、大きさは ${Math.abs(PROP.Mmid_after / PROP.Mmid_cont)} 倍`;
    if (narrow) this.look(0, 1.1, 2.4, 1.9, 8, 8);
    else this.look(0, 1.1, 2.7, 1.7, 8, 8);
  }

  private tickCouple(t: number, narrow: boolean) {
    const gap = narrow ? 1.75 : 2.2;
    const a1 = ramp(t, 0.5, 2);
    const a2 = ramp(t, 6, 7.5);
    const a3 = ramp(t, 12, 13.5);
    // 地盤
    this.soil.visible = this.foot.visible = a1 > 0.02;
    this.soil.position.set(-gap, -0.35, 0);
    this.foot.position.set(-gap, 0.4, 0);
    this.springs.forEach((s, i) => {
      s.visible = a1 > 0.02;
      s.position.set(-gap + (i - 1) * 0.4, 0.08, 0.3);
    });
    fade(this.soil, a1);
    fade(this.foot, a1);
    // 水
    this.pier.visible = this.water.visible = a2 > 0.02;
    this.pier.position.set(0, 0.3, 0);
    this.water.position.set(0, -0.15, 0);
    fade(this.pier, a2);
    fade(this.water, 0.3 * a2);
    // 温度
    this.mass.visible = this.heat.visible = a3 > 0.02;
    this.mass.position.set(gap, -0.15, 0);
    this.heat.position.set(gap, -0.15, 0.01);
    fade(this.mass, a3);
    fade(this.heat, 0.75 * a3 * (0.7 + 0.3 * Math.sin(t * 2)));
    const sz = narrow ? 0.34 : 0.36;
    this.say(0, a1 > 0.5, '地盤', '#55637b', -gap, 1.0, 0, sz);
    this.say(1, a2 > 0.5, '水', C.back, 0, 1.55, 0, sz);
    this.say(2, a3 > 0.5, '温度', C.tens, gap, 0.6, 0, sz);
    this.say(3, t > 18, '効くほど大きいか?', C.mark, 0, 2.15);
    this.info.phase = t < 6 ? 0 : t < 12 ? 1 : t < 18 ? 2 : 3;
    this.caption =
      t < 6
        ? '地盤: 基礎の下のばねの硬さは、ひずみが大きいと下がる。接触・滑り、揺れでは波を逃がす境界も'
        : t < 12
          ? '水: 揺れると水も一緒に動き、質量が増えたように効く(付加質量。12章)。水位で変わる'
          : t < 18
            ? '温度: 打設の熱・季節の温度差・乾燥収縮は、動きを拘束されると、外から力をかけなくても応力を生む。クリープは、かかり続ける荷重で変形が増え、分担を変える'
            : '無視できるかをまず判断する。要るなら、等価なばね・付加質量・与えた温度分布から、互いに解く連成までを選ぶ。理由は報告書に';
    if (narrow) this.look(0, 0.6, 2.9, 2.0, 15, 10);
    else this.look(0, 0.6, 3.4, 1.6, 15, 10);
  }

  private tickFatigue(t: number, narrow: boolean) {
    // 応力の波
    const gw = this.gW;
    gw.group.visible = true;
    gw.group.position.set(narrow ? -1.2 : -2.6, narrow ? 1.5 : 0.9, 0);
    const wave: [number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const x = i / 160;
      wave.push([x, 0.55 + 0.3 * Math.sin(x * Math.PI * 8)]);
    }
    gw.setCurves('w', [{ pts: wave, color: C.tens }]);
    gw.draw(0, ramp(t, 0.5, 4));
    gw.dot.visible = false;
    retag(gw.xl, '時間', '#55637b', 0.32);
    retag(gw.yl, '応力', '#55637b', 0.32);
    this.rangeBar.visible = t > 4;
    this.rangeBar.scale.y = 0.6 * gw.h;
    this.rangeBar.position.set(gw.group.position.x + gw.w + 0.12, gw.group.position.y + 0.55 * gw.h, 0);
    this.say(0, t > 4, '応力の幅 Δσ', C.red, gw.group.position.x + gw.w + 0.2, gw.group.position.y + gw.h + 0.25, 0, 0.36);
    // S-N の線(両対数。横 log10 N = 5〜8、縦 log10 Δσ = 1〜2.5)
    const g = this.gSN;
    g.group.visible = t > 5;
    g.group.position.set(narrow ? -1.2 : 0.2, narrow ? -0.45 : -0.4, 0);
    const X = (N: number) => (Math.log10(N) - 5) / 3;
    const Y = (ds: number) => (Math.log10(ds) - 1) / 1.5;
    const line: [number, number][] = [];
    for (let i = 0; i <= 60; i++) {
      const N = 10 ** (5 + (3 * i) / 60);
      const ds = FAT_REF.ds * (FAT_REF.N / N) ** (1 / 3);
      line.push([X(N), Y(ds)]);
    }
    g.setCurves('sn', [{ pts: line, color: C.mark }]);
    g.draw(0, ramp(t, 5, 8));
    retag(g.xl, '回数(対数)', '#55637b', 0.32);
    retag(g.yl, '応力の幅(対数)', '#55637b', 0.32);
    const half = ramp(t, 11, 14);
    const ds = FAT_REF.ds * (1 - 0.5 * half);
    const N = fatigueLife(ds, FAT_REF);
    g.dot.visible = t > 8;
    g.dot.position.set(X(N) * g.w, Y(ds) * g.h, 0.03);
    const gx = g.group.position.x;
    const gy = g.group.position.y;
    this.say(1, t > 8, `幅 ${Math.round(ds)} → ${Math.round(N / 1e4)}万 回`, C.mark, gx + X(N) * g.w + 0.2, gy + Y(ds) * g.h + 0.3, 0, 0.36);
    this.say(2, t > 14, '幅が半分なら、回数は 8 倍', C.red, gx + g.w * 0.62, gy + g.h * 0.82, 0, 0.38);
    this.info.phase = t < 5 ? 0 : t < 11 ? 1 : t < 16 ? 2 : 3;
    this.caption =
      t < 5
        ? '車や波でくり返す力。鋼の溶接継手の疲労で効くのは、最大の応力ではなく応力の幅'
        : t < 11
          ? '応力の幅と、こわれるまでの回数の関係(S-N の線)。継手の形で線が変わる'
          : t < 16
            ? 'この線(回数は幅の3乗に反比例)では、幅が半分なら回数は 8 倍。幅の読み違いが、寿命を大きく変える'
            : 'FEM で出すのは応力の幅。どの位置・どの応力で照査するかは、基準の決まりに合わせる';
    if (narrow) this.look(-0.1, 1.0, 1.9, 2.0, 0, 4);
    else this.look(0, 0.5, 3.2, 1.6, 0, 4);
  }

  private tickLab(narrow: boolean) {
    const { before, k2, P } = this.lab;
    fade(this.post2, 1);
    const { r, all } = this.drawStage({ k2, W: STAGE.W, P, before, wOn: 1, pOn: 1, k2On: k2 > 0, cmp: true });
    this.say(2, true, `既設 ${Math.round(r.F1)}`, '#55637b', -1.9, -0.6 + r.F1 * 0.011 + 0.25);
    this.say(3, k2 > 0, `補強 ${Math.round(r.F2)}`, C.back, 1.9, -0.6 + Math.max(r.F2 * 0.011, 0.1) + 0.25);
    this.cmpTags(true, all);
    Object.assign(this.info, { phase: -1, F1: r.F1, F2: r.F2, F1all: all.F1all, F2all: all.F2all, before, k2, P });
    this.caption = '';
    if (narrow) this.look(0, 1.0, 2.6, 2.0, 12, 8);
    else this.look(0, 1.0, 3.1, 1.7, 12, 8);
  }
}
