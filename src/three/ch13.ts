import * as THREE from 'three';
import { factorInputs, factorOutput, governing } from '../physics/factor.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 13章の新しい場面。
 * 0: 限界状態 — 同じ梁で、使用性(たわみ・ひび割れ・揺れ)と安全性(壊れる)を見る(模式図)
 * 1: モデルで再現できない壊れ方 — 曲げのひび割れ(縦)と、せん断のひび割れ(斜め)(模式図)
 * 2: 材料の強さの種類 — 平均・特性値・設計値・実測(模式図)
 * 3: 安全係数をどこで掛けるか — 曲げの限界 120・せん断の限界 100(教育用の値)。計算値
 */

export const LIM = { bend: 120, shear: 100 };
export const CASE_IN = governing(factorInputs(LIM, { bend: 1.5 }));
export const CASE_OUT = factorOutput(LIM, 1.5);
export const MODE_NAME: Record<string, string> = { bend: '曲げ', shear: 'せん断' };

const SPAN = 3.2;

export class Ch13Show extends ShowBase {
  info = { phase: -1 };
  private beam: THREE.Mesh;
  private base: Float32Array;
  private sups = [0, 1].map(() => new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.26, 3), new THREE.MeshStandardMaterial({ color: '#6f7d94' })));
  private load = arrow(C.load);
  private cracks = new THREE.Group();
  private shearCracks = new THREE.Group();
  private hinge = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false, transparent: true }));
  private bars: THREE.Mesh[] = [];
  private dots = new THREE.Group();
  private tags = [0, 1, 2, 3, 4, 5].map(() => tag('', C.mark, 0.4));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.6);
    const g = new THREE.BoxGeometry(SPAN, 0.4, 0.35, 90, 4, 1);
    this.base = Float32Array.from(g.attributes.position.array as Float32Array);
    this.beam = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#c9c2b4', roughness: 0.85 }));
    this.beam.frustumCulled = false;
    this.sups.forEach((s, i) => s.position.set((i ? 1 : -1) * (SPAN / 2 - 0.15), -0.33, 0));
    const lm = new THREE.MeshBasicMaterial({ color: '#1f2a44', transparent: true });
    for (let i = -3; i <= 3; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.22, 0.02), lm);
      c.position.set(i * 0.22, -0.09, 0.18);
      this.cracks.add(c);
    }
    for (const sx of [-1, 1])
      for (let k = 0; k < 3; k++) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.42, 0.02), new THREE.MeshBasicMaterial({ color: C.red, transparent: true, toneMapped: false }));
        c.position.set(sx * (1.05 - 0.15 * k), 0, 0.18);
        c.rotation.z = sx * 0.75;
        this.shearCracks.add(c);
      }
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1, 0.3), new THREE.MeshStandardMaterial({ color: '#94a3b8', transparent: true }));
      this.bars.push(b);
    }
    // 実測のばらつき(点)
    for (let i = 0; i < 18; i++) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#0284c7' }));
      const r = Math.sin(i * 12.9898) * 43758.5453;
      const f = r - Math.floor(r);
      d.position.set(1.65 + (f - 0.5) * 0.35, 1.0 + (Math.sin(i * 7.1) * 0.5 + 0.5) * 0.55 + 0.25, 0);
      this.dots.add(d);
    }
    this.scene.add(this.beam, ...this.sups, this.load, this.cracks, this.shearCracks, this.hinge, ...this.bars, this.dots, ...this.tags);
    this.setScene(0);
  }

  private setBeam(d: number, vib = 0) {
    const p = this.beam.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const x = this.base[i * 3];
      const u = x / (SPAN / 2);
      p.setY(i, this.base[i * 3 + 1] - (d + vib) * (1 - u * u));
    }
    p.needsUpdate = true;
    this.beam.geometry.computeVertexNormals();
  }

  private hide() {
    for (const o of [this.beam, ...this.sups, this.load, this.cracks, this.shearCracks, this.hinge, ...this.bars, this.dots, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickLimit(this.cyc(28), narrow);
    else if (s === 1) this.tickModes(this.cyc(20), narrow);
    else if (s === 2) this.tickStrength(this.cyc(18), narrow);
    else this.tickFactor(this.cyc(24), narrow);
  }

  private tickLimit(t: number, narrow: boolean) {
    this.beam.visible = this.load.visible = true;
    for (const s of this.sups) s.visible = true;
    const k = t < 7 ? 0 : t < 14 ? 1 : t < 21 ? 2 : 3;
    const d = k === 0 ? 0.25 * ramp(t, 1, 4) : k === 3 ? 0.12 + 0.35 * ramp(t, 22, 25) : 0.12;
    const vib = k === 2 ? 0.05 * Math.sin(this.time * 14) * ramp(t, 14, 15) : 0;
    this.setBeam(d, vib);
    setArrow(this.load, 0, 1.0, -0.6);
    // fade は見え方も切り替えるので、ひび割れを出す段階だけ呼ぶ
    if (k === 1 || k === 3) fade(this.cracks, k === 1 ? ramp(t, 8, 9) : 1);
    this.hinge.visible = k === 3 && t > 24;
    this.hinge.position.set(0, -d, 0.2);
    const [a] = this.tags;
    a.visible = true;
    const txt = ['使用性: たわみが大きすぎないか', '使用性: ひび割れの幅は許せる範囲か', '使用性: 揺れが気にならないか', '安全性: 壊れないか(耐力)'][k];
    retag(a, txt, k === 3 ? C.red : C.mark, 0.42);
    a.position.set(0, 1.25, 0);
    this.info.phase = k;
    this.caption = [
      '壊れなくても、たわみが大きすぎれば要求を満たさない(使用性の限界)',
      'ひび割れの幅が大きいと、水が入り鉄筋がさびる',
      '人が揺れを感じる・機械が困る揺れも、使用性の限界',
      '壊れる・倒れる・滑る(安全性の限界)。どの限界を、どの値で確かめるかを先に決める',
    ][k];
    if (narrow) this.look(0, 0.25, 2.1, 1.2, 12, 10);
    else this.look(0, 0.25, 2.4, 1.0, 12, 10);
  }

  private tickModes(t: number, narrow: boolean) {
    this.beam.visible = this.load.visible = true;
    for (const s of this.sups) s.visible = true;
    this.setBeam(0.12);
    setArrow(this.load, 0, 1.0, -0.6);
    this.cracks.visible = true;
    const sc = ramp(t, 8, 10);
    this.shearCracks.visible = sc > 0.02;
    fade(this.shearCracks, sc);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, '曲げのひび割れ(縦): ファイバーのモデルで追える', '#1f2a44', 0.4);
    a.position.set(0, -0.85, 0.3);
    b.visible = sc > 0.6;
    retag(b, 'せん断のひび割れ(斜め): ファイバーでは出てこない → 別に照査', C.red, 0.4);
    b.position.set(0, 1.25, 0);
    this.info.phase = t < 8 ? 0 : 1;
    this.caption =
      t < 8
        ? '解析の目的から、起こりうる壊れ方を並べる(曲げ・せん断・座屈・滑り・アンカーの抜け・疲労…)'
        : 'モデルで再現できない壊れ方は、結果に自然には出てこない。出てこないことは「安全」の証明ではない';
    if (narrow) this.look(0, 0.25, 2.1, 1.2, 12, 10);
    else this.look(0, 0.25, 2.4, 1.0, 12, 10);
  }

  private tickStrength(t: number, narrow: boolean) {
    const vals = [1.0, 0.82, 0.62];
    const names = ['平均の強さ', '特性値(ばらつきを考えた下のほうの値)', '設計値(係数で割った値)'];
    const cols = ['#94a3b8', '#0284c7', C.red];
    this.bars.forEach((b, i) => {
      if (i > 2) return;
      const a = ramp(t, 1 + 3 * i, 2.5 + 3 * i);
      b.visible = a > 0.01;
      const h = 1.6 * vals[i] * a;
      b.scale.set(1, Math.max(0.001, h), 1);
      b.position.set(-1.3 + 0.9 * i, h / 2, 0);
      (b.material as THREE.MeshStandardMaterial).color.set(cols[i]);
      const tg = this.tags[i];
      tg.visible = a > 0.6;
      retag(tg, names[i], cols[i], 0.36);
      tg.position.set(-1.3 + 0.9 * i, h + 0.22 + (i === 1 ? 0.18 : 0), 0);
    });
    const dt = ramp(t, 11, 13);
    this.dots.visible = dt > 0.02;
    fade(this.dots, dt);
    const tg = this.tags[3];
    tg.visible = dt > 0.6;
    retag(tg, '実測(試験の値): 全体の平均とは限らない', '#0284c7', 0.36);
    tg.position.set(1.65, 2.05, 0);
    this.info.phase = t < 11 ? 0 : 1;
    this.caption = t < 11 ? '同じ「強さ」でも、平均・特性値・設計値で値が違う。どれを入れたかを確かめる' : '試験の値は、その場所・その数の値。構造物全体の平均や下限とは限らない';
    if (narrow) this.look(0, 1.0, 2.2, 1.4, 8, 8);
    else this.look(0, 1.0, 2.5, 1.2, 8, 8);
  }

  private tickFactor(t: number, narrow: boolean) {
    // 0〜7: 2つの限界 / 7〜15: 強さで割る(曲げだけ) / 15〜: 耐力で割る
    const k = t < 7 ? 0 : t < 15 ? 1 : 2;
    const sc = 1.6 / 120;
    const bendV = k === 1 ? LIM.bend / 1.5 : LIM.bend;
    const shearV = LIM.shear;
    const vals = [bendV, shearV];
    const gov = k === 1 ? CASE_IN.mode : 'shear';
    ['bend', 'shear'].forEach((m, i) => {
      const b = this.bars[i];
      b.visible = true;
      const h = vals[i] * sc;
      b.scale.set(1, h, 1);
      b.position.set(-0.9 + 1.0 * i, h / 2, 0);
      (b.material as THREE.MeshStandardMaterial).color.set(m === gov ? C.red : '#94a3b8');
      const tg = this.tags[i];
      tg.visible = true;
      retag(tg, `${MODE_NAME[m]}の限界 ${vals[i].toFixed(0)}`, m === gov ? C.red : '#1f2a44', 0.38);
      tg.position.set(-0.9 + 1.0 * i, h + 0.2, 0);
    });
    // 耐力を割る(出力): 支配する値の線
    const out = this.bars[2];
    out.visible = k === 2;
    const h2 = CASE_OUT.value * sc;
    out.scale.set(1, h2, 1);
    out.position.set(1.2, h2 / 2, 0);
    (out.material as THREE.MeshStandardMaterial).color.set('#0284c7');
    const t2 = this.tags[2];
    t2.visible = k === 2;
    retag(t2, `耐力 100 を 1.5 で割る → ${CASE_OUT.value.toFixed(1)}`, '#0284c7', 0.38);
    t2.position.set(1.2, h2 + 0.2, 0);
    const t3 = this.tags[3];
    t3.visible = k === 1;
    retag(t3, '曲げの強さだけ 1.5 で割る → 支配する壊れ方が入れ替わる', C.red, 0.38);
    t3.position.set(0.1, 2.0, 0);
    this.info.phase = k;
    this.caption = [
      '教育用の例: 曲げで壊れる限界 120、せん断で壊れる限界 100。いまはせん断が先(小さいほうが支配する)',
      '曲げに効く材料の強さだけを係数で下げて解くと、曲げの限界が 80 になり、曲げが先に来る',
      '先に耐力を決めてから係数で割ると 66.7(せん断のまま)。どこで係数を掛けるかで、結論が変わる',
    ][k];
    if (narrow) this.look(0.1, 1.0, 2.0, 1.4, 8, 8);
    else this.look(0.1, 1.0, 2.3, 1.2, 8, 8);
  }
}
