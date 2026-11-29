import * as THREE from 'three';
import { writeStressColor } from './common.ts';
import { ShowBase, arrow, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像2「解析の名前を読む」と映像10「解析を選ぶ・報告書を読む」。補剛材つきの鋼板(水をためる鋼製の水槽の側板。模式図): 側板 + 水平の補剛桁3本 + 縦の端の柱。
 * 解析の組み立てに合わせて、見え方(要素の線・応力の色・降伏・座屈の波・揺れ・初期のゆがみ)を切り替える。
 * 色や形はすべて模式図(計算値ではない)。
 */

const W = 4.4; // 側板の幅
const HT = 3.0; // 高さ
const NX = 22;
const NY = 15;
const GY = [0.55, 1.5, 2.45]; // 補剛桁の高さ
const NEUTRAL = new THREE.Color('#9aa8bd');

export interface GateView {
  /** 要素の線(0〜1) */
  mesh: number;
  /** 応力の色(0〜1) */
  color: number;
  /** 水圧で押される変形(0〜1) */
  def: number;
  /** 降伏の赤(0〜1) */
  yieldA: number;
  /** 補剛桁のウェブの座屈の波(0〜1) */
  wave: number;
  /** 揺れ(0〜1) */
  sway: number;
  /** 初期のゆがみ(0〜1) */
  imp: number;
  /** 水圧の矢印(0〜1) */
  water: number;
  /** ビーム(線)で描く割合(0 = 板、1 = 線) */
  beam: number;
}

export const VIEW0: GateView = { mesh: 0, color: 0, def: 0, yieldA: 0, wave: 0, sway: 0, imp: 0, water: 0, beam: 0 };

/** 補剛材つきの側板(模式図) */
class Gate {
  group = new THREE.Group();
  private skin: THREE.Mesh;
  private skinLines: THREE.LineSegments;
  private girders: THREE.Mesh[] = [];
  private girderBase: Float32Array[] = [];
  private posts: THREE.Mesh[] = [];
  private lines: THREE.Mesh[] = [];
  private waterArrows: THREE.Group[] = [];
  private spots: THREE.Mesh[] = [];
  private flanges: THREE.Mesh[] = [];
  private flangeBase: Float32Array[] = [];
  private base: Float32Array;
  constructor() {
    const g = new THREE.PlaneGeometry(W, HT, NX, NY);
    g.translate(0, HT / 2, 0);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    this.base = new Float32Array(g.attributes.position.array as Float32Array);
    this.skin = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5, side: THREE.DoubleSide, transparent: true }));
    this.skin.frustumCulled = false;
    this.skinLines = new THREE.LineSegments(new THREE.WireframeGeometry(g), new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0 }));
    this.skinLines.frustumCulled = false;
    this.group.add(this.skin, this.skinLines);
    const sm = new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.45, roughness: 0.45, transparent: true });
    for (const y of GY) {
      // 補剛桁: ウェブ(奥行き 0.5)を細かく分けて波打たせる
      const web = new THREE.BoxGeometry(W, 0.03, 0.5, 44, 1, 6);
      web.rotateX(Math.PI / 2);
      web.translate(0, y, -0.25);
      this.girderBase.push(new Float32Array(web.attributes.position.array as Float32Array));
      const m = new THREE.Mesh(web, sm);
      m.frustumCulled = false;
      this.girders.push(m);
      // フランジ(後ろ向きの板)。座屈の波はここに出す(見る人の方を向いている)
      const flg = new THREE.BoxGeometry(W, 0.24, 0.03, 60, 6, 1);
      flg.translate(0, y, -0.52);
      this.flangeBase.push(new Float32Array(flg.attributes.position.array as Float32Array));
      const fl = new THREE.Mesh(flg, sm);
      fl.frustumCulled = false;
      this.flanges.push(fl);
      this.group.add(m, fl);
      // ビーム(線)で表したとき
      const ln = new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, 0.05), new THREE.MeshStandardMaterial({ color: '#1f2a44', transparent: true }));
      ln.position.set(0, y, -0.3);
      this.lines.push(ln);
      this.group.add(ln);
      // 降伏の赤(補剛桁の真ん中の、引張側のフランジ)
      const sp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 0.6), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, toneMapped: false, depthWrite: false }));
      sp.position.set(0, y, -0.28);
      this.spots.push(sp);
      this.group.add(sp);
    }
    for (const x of [-W / 2, W / 2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, HT, 0.55), sm);
      p.position.set(x, HT / 2, -0.27);
      this.posts.push(p);
      this.group.add(p);
    }
    for (let i = 0; i < 6; i++) {
      const a = arrow(C.load);
      this.waterArrows.push(a);
      this.group.add(a);
    }
  }

  update(v: GateView, time: number) {
    const pos = this.skin.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.skin.geometry.attributes.color as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const ca = col.array as Float32Array;
    const sway = v.sway * 0.25 * Math.sin(time * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = this.base[i * 3];
      const y = this.base[i * 3 + 1];
      const u = x / (W / 2);
      // 水圧で、補剛桁の間の板がふくらみ、全体も真ん中がたわむ(模式図)
      const between = Math.abs(Math.sin(((y - 0.08) / (GY[1] - GY[0])) * Math.PI));
      const depth = 1 - y / HT;
      const bulge = v.def * (0.06 * between * depth + 0.12 * (1 - u * u) * depth);
      const imp = v.imp * 0.05 * Math.sin(Math.PI * (u + 1)) * Math.sin((Math.PI * y) / HT);
      pa[i * 3 + 2] = -bulge + imp + sway * (y / HT);
      // 応力の色(模式図): 真ん中・深い所ほど大きい
      const s = -(0.85 * (1 - u * u) * (0.3 + 0.7 * depth) * (0.6 + 0.4 * between));
      writeStressColor(ca, i * 3, s, v.color, NEUTRAL);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.skin.geometry.computeVertexNormals();
    (this.skin.material as THREE.MeshStandardMaterial).opacity = 1 - 0.85 * v.beam;
    const lm = this.skinLines.material as THREE.LineBasicMaterial;
    lm.opacity = 0.45 * v.mesh * (1 - v.beam);
    this.skinLines.position.z = 0.002;
    // 補剛桁のウェブの座屈の波
    this.girders.forEach((m, k) => {
      const gp = m.geometry.attributes.position as THREE.BufferAttribute;
      const ga = gp.array as Float32Array;
      const b = this.girderBase[k];
      for (let i = 0; i < gp.count; i++) {
        const x = b[i * 3];
        const z = b[i * 3 + 2];
        const env = Math.exp(-((x / 1.1) ** 2));
        const w = v.wave * (k === 0 ? 1 : 0.5) * 0.12 * env * Math.sin((Math.PI * x) / 0.35) * Math.sin((Math.PI * -z) / 0.5);
        ga[i * 3 + 1] = b[i * 3 + 1] + w;
        ga[i * 3 + 2] = z + sway * (b[i * 3 + 1] / HT);
      }
      gp.needsUpdate = true;
      m.geometry.computeVertexNormals();
      fade(m, 1 - 0.85 * v.beam);
    });
    this.flanges.forEach((m, k) => {
      const gp = m.geometry.attributes.position as THREE.BufferAttribute;
      const ga = gp.array as Float32Array;
      const b = this.flangeBase[k];
      const yc = GY[k];
      for (let i = 0; i < gp.count; i++) {
        const x = b[i * 3];
        const y = b[i * 3 + 1];
        const env = Math.exp(-((x / 1.2) ** 2));
        const w = v.wave * (k === 0 ? 1 : 0.55) * 0.09 * env * Math.sin((Math.PI * x) / 0.3) * Math.cos((Math.PI * (y - yc)) / 0.24);
        ga[i * 3 + 2] = b[i * 3 + 2] - w + sway * (y / HT);
      }
      gp.needsUpdate = true;
      m.geometry.computeVertexNormals();
      fade(m, 1 - 0.85 * v.beam);
    });
    this.lines.forEach((l) => fade(l, v.beam));
    this.spots.forEach((s, k) => {
      fade(s, 0.55 * v.yieldA * (k === 0 ? 1 : k === 1 ? 0.7 : 0.4) * (1 - v.beam));
      s.scale.x = 0.4 + 0.6 * v.yieldA;
    });
    this.waterArrows.forEach((a, i) => {
      const y = 0.25 + (i * (HT - 0.5)) / 5;
      const len = 0.25 + 0.9 * (1 - y / HT);
      // 前の面(+z)から板を押す向き
      a.position.set(-W / 2 + 0.35, y, len * v.water + 0.1);
      a.rotation.set(-Math.PI / 2, 0, 0);
      const sh = a.getObjectByName('shaft')!;
      const hd = a.getObjectByName('head')!;
      const sl = Math.max(0.01, len * v.water - 0.26);
      sh.scale.y = sl;
      sh.position.y = sl / 2;
      hd.position.y = sl + 0.13;
      a.visible = v.water > 0.02;
    });
  }
}

export interface Lab8 {
  view: GateView;
}

export class Stage8Show extends ShowBase {
  gate = new Gate();
  private vcur: GateView = { ...VIEW0 };
  private target: GateView = { ...VIEW0 };
  private note = tag('', C.mark, 0.5);
  private waterTag = tag('水圧', C.load, 0.55);
  info = { phase: -1, step: 0 };
  private lastNow = performance.now();
  lab: Lab8 = { view: { ...VIEW0, mesh: 1, color: 1, def: 1, water: 1 } };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.scene.add(this.gate.group, this.note, this.waterTag);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  /** 見せる場面の番号 → 中の場面の番号。映像10(解析を選ぶ)は [3, 4, 実験室]、映像2(名前を読む)は [10, 11, 12, 実験室] */
  map: number[] = [3, 4, 5];

  protected tick(dt: number) {
    const s = this.map[this.sceneIndex] ?? 99;
    const c = this.clock;
    const narrow = this.aspect < 1.2;
    this.note.visible = false;
    if (s === 0) this.tickRead(this.cyc(20, c));
    else if (s === 1) this.tickCheck(this.cyc(42, c));
    else if (s === 2) this.tickTwo(this.cyc(26, c));
    else if (s === 3) this.tickTask(this.cyc(30, c));
    else if (s === 4) this.tickAsk(this.cyc(20, c));
    else if (s === 10) this.tickName(this.cyc(23, c));
    else if (s === 11) this.tickHidden(this.cyc(24, c));
    else if (s === 12) this.tickItems(this.cyc(20, c));
    else {
      this.target = { ...this.lab.view };
      this.caption = '';
    }
    // なめらかに見え方を寄せる(一時停止中も寄せきる。実時間で)
    const now = performance.now();
    const rdt = Math.min(0.1, (now - this.lastNow) / 1000);
    this.lastNow = now;
    void dt;
    const k = 1 - Math.exp(-rdt * 3);
    for (const key of Object.keys(this.vcur) as (keyof GateView)[]) this.vcur[key] += (this.target[key] - this.vcur[key]) * k;
    this.gate.update(this.vcur, this.time);
    this.waterTag.visible = this.vcur.water > 0.5;
    this.waterTag.position.set(-W / 2 - 0.4, HT + 0.2, 0.6);
    // 補剛桁(裏側)が見えるよう、斜め後ろから
    if (narrow) this.look(-0.2, 1.5, 3.2, 2.4, 205, 20);
    else this.look(0.7, 1.5, 4.2, 2.0, 205, 20);
  }

  // 10 名前を分ける: 「シェルモデルによる弾塑性大変形解析」
  private tickName(t: number) {
    const step = t < 3 ? 0 : t < 8 ? 1 : t < 13 ? 2 : t < 18 ? 3 : 4;
    this.target = {
      ...VIEW0,
      water: ramp(t, 0.5, 1.5),
      mesh: ramp(t, 3.5, 5),
      color: ramp(t, 8.5, 10),
      yieldA: ramp(t, 9.5, 11),
      def: ramp(t, 13.5, 15.5),
    };
    this.info.phase = 0;
    this.info.step = step;
    this.caption = [
      '報告書に「シェルモデルによる弾塑性大変形解析」とあった',
      '「シェルモデル」= 要素。板を面で表す',
      '「弾塑性」= 材料。降伏まで入れる',
      '「大変形」= 形。動いた形で釣り合いを計算する',
      '名前に出たのは3つ。選ぶ項目は、あと3つある',
    ][step];
  }

  // 11 名前に出ない3つ
  private tickHidden(t: number) {
    const step = t < 7 ? 0 : t < 14 ? 1 : t < 21 ? 2 : 3;
    const base: GateView = { ...VIEW0, water: 1, mesh: 0.5, color: 0.5, def: 0.6 };
    if (step === 0) Object.assign(base, { sway: ramp(t, 2.5, 4) });
    if (step === 1) Object.assign(base, { imp: 1 });
    if (step === 2) Object.assign(base, { wave: 1, yieldA: 0.6 });
    this.target = base;
    this.info.phase = 0;
    this.info.step = step;
    this.caption = [
      '荷重と時間: 静的か、揺れ(動的)か。静的なら名前から省かれる',
      '初期不整: はじめのゆがみを入れたか',
      '座屈の評価: 別途照査か、固有値座屈か、FEM の中で解くか',
      '6つとも分かって、初めて「何をした解析か」が決まる',
    ][step];
  }

  // 12 6項目の地図
  private tickItems(t: number) {
    const step = t < 7 ? 0 : t < 14 ? 1 : 2;
    this.target = { ...VIEW0, water: 1, mesh: 1, color: step === 0 ? 0.4 : 1, def: step === 0 ? 0.3 : 1 };
    this.info.phase = 0;
    this.info.step = step;
    this.caption = [
      '6つの項目に、それぞれ2つ(以上)の選び方がある',
      '線形静的解析 = どれも左の、簡単な方を選んだもの',
      'この先の映像で、項目を1つずつ、左と右で比べる',
    ][step];
  }

  // 0 報告書の1行目
  private tickRead(t: number) {
    this.target = { ...VIEW0, mesh: ramp(t, 3, 5), color: ramp(t, 6, 8), def: ramp(t, 6, 8), water: ramp(t, 1, 2), yieldA: ramp(t, 10, 12) };
    this.info.phase = t < 9 ? 0 : 1;
    this.caption = t < 9 ? '報告書に「シェル FEM による弾塑性解析」とあった' : 'これだけでは、何をどこまで再現したか分からない';
  }

  // 1 6項目のチェック
  private tickCheck(t: number) {
    const step = Math.min(6, Math.floor(t / 6));
    const v: GateView = { ...VIEW0, water: 1, mesh: 0.4 };
    if (step === 0) Object.assign(v, { mesh: 1 });
    if (step === 1) Object.assign(v, { color: 1, def: 1, yieldA: 1 });
    if (step === 2) Object.assign(v, { def: 1, color: 0.6 });
    if (step === 3) Object.assign(v, { sway: 1 });
    if (step === 4) Object.assign(v, { wave: 1 });
    if (step === 5) Object.assign(v, { imp: 1 });
    if (step === 6) Object.assign(v, { color: 1, def: 1, mesh: 1 });
    this.target = v;
    this.info.phase = 0;
    this.info.step = step;
    const cap = [
      '① モデル: ビーム・シェル・ソリッドのどれか(この絵はシェル)',
      '② 材料: 降伏まで入れたか(弾塑性)',
      '③ 形: 変形した形で釣り合いを取り直したか',
      '④ 荷重: 静的か、揺れ(動的)か',
      '⑤ 座屈: 別途照査か、固有値座屈か、非線形で座屈させたか',
      '⑥ 初期のゆがみ: 入れたか',
      '+ 支え方・メッシュ・どの応力を読んだか',
    ];
    this.caption = cap[step];
  }

  // 2 2つの道
  private tickTwo(t: number) {
    const right = t >= 13;
    this.target = right ? { ...VIEW0, water: 1, def: 1, wave: 1, yieldA: 1, imp: 1, color: 0.5 } : { ...VIEW0, water: 1, color: 1, def: 0.6, mesh: 0.6 };
    this.info.phase = right ? 1 : 0;
    this.caption = right ? '道2: FEM の中で降伏と座屈を起こさせ、耐力そのものを出す' : '道1: FEM で応力を出し、別に計算した座屈の許容値と比べる';
  }

  // 3 課題 → 手法
  private tickTask(t: number) {
    const step = Math.min(4, Math.floor(t / 6));
    const vs: GateView[] = [
      { ...VIEW0, water: 1, color: 1, def: 0.6, mesh: 0.5 },
      { ...VIEW0, water: 1, wave: 1, mesh: 0.5 },
      { ...VIEW0, water: 1, def: 1, yieldA: 1, wave: 0.7, imp: 1 },
      { ...VIEW0, water: 0.6, sway: 1 },
      { ...VIEW0, beam: 1, water: 1 },
    ];
    this.target = vs[step];
    this.info.phase = 0;
    this.info.step = step;
    this.caption = ['ふだんの応力の照査', '座屈にどれだけ余裕があるか', '壊れるまでの余力(限界の荷重)', '地震で揺れたとき', '骨組み全体を早く見たいとき'][step];
  }

  // 4 協議で聞くこと
  private tickAsk(t: number) {
    // 4つの質問を1つずつ。側板の見え方も、その質問で確かめる物に合わせる
    const step = Math.min(3, Math.floor(t / 5));
    const vs: GateView[] = [
      { ...VIEW0, water: 1, color: 1, def: 0.6, mesh: 0.3 },
      { ...VIEW0, water: 1, mesh: 1, color: 0.5, def: 0.5 },
      { ...VIEW0, water: 1, wave: 1, imp: 1, mesh: 0.5 },
      { ...VIEW0, water: 1, color: 1, def: 1, yieldA: 1, mesh: 0.6 },
    ];
    this.target = vs[step];
    this.info.phase = 0;
    this.info.step = step;
    retag(this.note, '答えは、入れたものの分だけ', C.mark, 0.5);
    this.note.visible = t > 2;
    this.note.position.set(0.5, HT + 0.5, 0);
    this.caption = [
      '① 何を知るための解析か(応力・座屈の余裕・耐力・揺れ)',
      '② 6項目は、それぞれどちらを選んだか',
      '③ 座屈は「別途照査」か、FEM の中で起こしたか',
      '④ 結果の値は、どこの、どの応力か',
    ][step];
  }

}
