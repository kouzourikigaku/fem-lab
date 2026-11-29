import * as THREE from 'three';
import { ARCH, archP, solveArcLength, solveDispControl, solveLoadControl, type Step } from '../physics/arch.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, retag, tag } from './parts.ts';
import { Graph } from './ch07.ts';

/**
 * 10章の新しい場面。2本の棒の浅いアーチ(arch.ts。計算値)。左に模型、右に荷重-押し下げの線。
 * 0: 荷重を刻んで、釣り合うまで繰り返す(ニュートン法の反復を線の上に)
 * 1: 荷重制御 — 頂上を越えると、裏返った先へ飛ぶ
 * 2: 変位制御 — 下り坂も追える(この1自由度の模型では)
 * 3: 弧長法 — 頂上・下り坂・裏返った先を一続きに
 * 4: 実物の飛び移り — 慣性のある運動(模式図)
 */

export const PEAK = (() => {
  let best = 0;
  for (let i = 0; i <= 4000; i++) best = Math.max(best, archP((i / 4000) * ARCH.h));
  return best;
})();
export const LOAD_STEPS = solveLoadControl([0.25, 0.5, 0.75, 0.95, 1.1].map((f) => f * PEAK));
export const DISP_STEPS = solveDispControl(Array.from({ length: 12 }, (_, i) => ((i + 1) / 12) * 2.4 * ARCH.h));
export const ARC_STEPS = solveArcLength(0.02, 400);

const VX = 2.4 * ARCH.h; // グラフの横の最大(押し下げ)
const gx = (v: number) => v / VX;
const gy = (P: number) => P / PEAK;
const CURVE: [number, number][] = Array.from({ length: 241 }, (_, i) => {
  const v = (i / 240) * VX;
  // 裏返った先で荷重は大きく増えるので、絵では頂上の 1.3 倍までに切る
  return [gx(v), Math.min(1.3, gy(archP(v)))];
});

const SA = 1.3; // 模型の横の縮尺
const SH = 6; // 模型の高さの誇張(浅いので)

export class Ch10Show extends ShowBase {
  info = { phase: -1, k: 0 };
  private g = new Graph(2.2, 0.85, 0.85);
  private bars = [0, 1].map(() => new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 16), new THREE.MeshStandardMaterial({ color: '#9aa8bd', metalness: 0.4, roughness: 0.5 })));
  private apex = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: C.mark }));
  private supports = [0, 1].map(() => new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 3), new THREE.MeshStandardMaterial({ color: '#6f7d94' })));
  private load = arrow(C.load);
  private iterLine: THREE.Line;
  private iterGeo = new THREE.BufferGeometry();
  private tags = [0, 1].map(() => tag('', C.mark, 0.4));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-1.2);
    this.g.group.position.set(0.35, 0.1, 0);
    this.iterLine = new THREE.Line(this.iterGeo, new THREE.LineBasicMaterial({ color: C.red }));
    this.iterLine.frustumCulled = false;
    this.g.group.add(this.iterLine);
    this.supports.forEach((s, i) => s.position.set(-1.55 + (i ? 2 * ARCH.a * SA : 0) - ARCH.a * SA + ARCH.a * SA, -0.1, 0));
    this.scene.add(...this.bars, this.apex, ...this.supports, this.load, this.g.group, ...this.tags);
    this.setScene(0);
  }

  /** 模型を押し下げ v で描く(左の中心 cx) */
  private drawArch(v: number) {
    const cx = -1.55 + ARCH.a * SA - ARCH.a * SA;
    const left = new THREE.Vector3(cx - ARCH.a * SA, 0, 0);
    const right = new THREE.Vector3(cx + ARCH.a * SA, 0, 0);
    const top = new THREE.Vector3(cx, (ARCH.h - v) * SH, 0);
    this.supports[0].position.set(left.x, -0.1, 0);
    this.supports[1].position.set(right.x, -0.1, 0);
    [left, right].forEach((p, i) => {
      const b = this.bars[i];
      const mid = p.clone().add(top).multiplyScalar(0.5);
      const d = top.clone().sub(p);
      b.position.copy(mid);
      b.scale.set(1, d.length(), 1);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      b.visible = true;
    });
    this.apex.position.copy(top);
    this.apex.visible = this.load.visible = true;
    for (const s of this.supports) s.visible = true;
    setArrow(this.load, top.x, top.y + 0.75, -0.65);
  }

  protected tick() {
    for (const o of [...this.bars, this.apex, ...this.supports, this.load, ...this.tags]) o.visible = false;
    this.g.group.visible = true;
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    const T = [24, 22, 20, 24, 18][s] ?? 20;
    const t = this.cyc(T);
    retag(this.g.xl, '押し下げ', '#55637b', 0.34);
    retag(this.g.yl, '荷重', '#55637b', 0.34);
    if (s === 0) this.tickNewton(t);
    else if (s === 1) this.tickPath('load', LOAD_STEPS, t);
    else if (s === 2) this.tickPath('disp', DISP_STEPS, t);
    else if (s === 3) this.tickPath('arc', ARC_STEPS.filter((_, i) => i % 6 === 0), t);
    else this.tickDynamic(t);
    if (narrow) this.look(-0.2, 0.25, 2.2, 1.3, 0, 6);
    else this.look(-0.2, 0.25, 2.5, 1.1, 0, 6);
  }

  private setIter(pts: [number, number][]) {
    // 点の数が変わるので、毎回新しい配列で置き換える(setFromPoints は前の数までしか書かない)
    const a = new Float32Array(pts.length * 3);
    pts.forEach(([x, y], i) => a.set([x * this.g.w, Math.min(1.3, y) * this.g.h, 0.02], i * 3));
    this.iterGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.iterGeo.computeBoundingSphere();
  }

  /** ニュートン法の反復(荷重 0.75 × 頂上): 接線で近づき、釣り合いのずれを小さくしていく */
  private tickNewton(t: number) {
    this.g.setCurves('curve', [{ pts: CURVE, color: '#1f2a44' }]);
    this.g.draw(0, 1);
    const Pt = 0.75 * PEAK;
    const pts: [number, number][] = [];
    let v = LOAD_STEPS[1].v; // 0.5 × 頂上で釣り合った所から
    pts.push([gx(v), gy(archP(v))]);
    for (let i = 0; i < 5; i++) {
      const k = (archP(v + 1e-7) - archP(v - 1e-7)) / 2e-7;
      const vn = v - (archP(v) - Pt) / k;
      pts.push([gx(vn), gy(Pt)], [gx(vn), gy(archP(vn))]);
      v = vn;
    }
    const n = Math.max(2, Math.floor(ramp(t, 2, 14) * pts.length));
    this.setIter(pts.slice(0, n));
    this.iterLine.visible = true;
    this.g.at([[gx(v), gy(archP(v))]], 0);
    this.drawArch(v * Math.min(1, ramp(t, 2, 14)));
    const [a] = this.tags;
    a.visible = true;
    retag(a, '荷重を1段上げ → 接線で近づく → ずれを直す', C.red, 0.38);
    a.position.set(1.45, 1.25, 0);
    this.info.phase = t < 14 ? 0 : 1;
    this.caption = t < 14 ? '荷重を少し上げ、いまの硬さ(接線)で動きを見積もり、釣り合いのずれを直す。これを繰り返す' : 'ずれが許容値より小さくなったら、そのステップは収束。確かめるのは、刻み・繰り返しの回数・許容値・終わった理由';
  }

  private tickPath(kind: 'load' | 'disp' | 'arc', steps: Step[], t: number) {
    this.g.setCurves(kind, [{ pts: CURVE, color: '#cbd5e1' }]);
    this.g.draw(0, 1);
    const n = Math.max(1, Math.ceil(ramp(t, 1, 16) * steps.length));
    // 収束しなかったステップは、釣り合った点ではないので線に入れない
    const shown = steps.slice(0, n).filter((s) => s.converged);
    // 進んだ点を線で結ぶ(荷重制御で飛んだ所は、そのまま飛んだ線になる)
    this.setIter(shown.map((s) => [gx(s.v), gy(s.P)] as [number, number]));
    this.iterLine.visible = true;
    const last = shown[shown.length - 1];
    this.g.at([[gx(Math.min(last.v, VX)), gy(last.P)]], 0);
    this.drawArch(Math.min(last.v, 2.4 * ARCH.h));
    const [a] = this.tags;
    a.visible = true;
    const lastStep = steps[steps.length - 1];
    const jumped = kind === 'load' && n === steps.length;
    const how = lastStep.converged ? '裏返った先へ飛んだ' : '収束しない(反復の上限)';
    retag(
      a,
      kind === 'load' ? (jumped ? `頂上を越える荷重で、${how}` : '荷重を刻む(荷重制御)') : kind === 'disp' ? '押し下げを刻む(変位制御)' : '線に沿って一定の距離ずつ(弧長法)',
      jumped ? C.red : C.mark,
      0.38,
    );
    a.position.set(1.45, 1.25, 0);
    this.info.phase = jumped ? 1 : 0;
    this.info.k = n;
    this.caption =
      kind === 'load'
        ? jumped
          ? '頂上を越える荷重をかけると、途中の下り坂が飛ばされ、裏返った先の答えが出る(または収束しない)'
          : '荷重を少しずつ上げる。頂上の手前までは問題なく追える'
        : kind === 'disp'
          ? '押し下げを指定して刻むと、荷重が下がる下り坂も追える。ただし、押し下げ自体が戻る(折り返す)形の道は追えない'
          : '荷重と押し下げを合わせた「線の上の距離」で刻むと、頂上・下り坂・裏返った先まで一続きにたどれる';
  }

  private tickDynamic(t: number) {
    this.g.setCurves('dyn', [{ pts: CURVE, color: '#cbd5e1' }]);
    this.g.draw(0, 1);
    this.iterLine.visible = false;
    // 頂上の手前から、揺れながら裏返った形へ(模式図)
    const f = ramp(t, 3, 9);
    const vpk = LOAD_STEPS[3].v;
    const vend = 2.25 * ARCH.h;
    const osc = f >= 1 ? 0.06 * ARCH.h * Math.sin(t * 9) * Math.exp(-(t - 9) * 0.6) : 0;
    const v = vpk + (vend - vpk) * f + osc;
    this.g.at([[gx(v), gy(PEAK * 0.95)]], 0);
    this.drawArch(v);
    const [a] = this.tags;
    a.visible = true;
    retag(a, '実物の飛び移り: 勢いのある運動(模式図)', C.red, 0.38);
    a.position.set(1.45, 1.25, 0);
    this.info.phase = 0;
    this.caption = '実物は、頂上で勢いよく裏返り、揺れながら止まる。弧長法がたどる静的な道とは別。運動まで見るなら、質量と減衰を入れて時間で解く';
  }
}
