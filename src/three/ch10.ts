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
/** グラフの横の最大(押し下げ)。ここまでなら荷重は頂上の 1.4 倍に収まる */
const VX = 2.2 * ARCH.h;
export const DISP_STEPS = solveDispControl(Array.from({ length: 12 }, (_, i) => ((i + 1) / 12) * VX));
export const ARC_STEPS = solveArcLength(0.02, 400).filter((s) => s.v <= VX);
/** 頂上の荷重のまま、裏返った先で釣り合う押し下げ(飛び移りの行き先) */
export const FAR_V = (() => {
  let v = 2 * ARCH.h;
  while (archP(v) < PEAK) v += 1e-6;
  return v;
})();
const gx = (v: number) => v / VX;
const gy = (P: number) => P / PEAK;
/** 荷重制御で安定な所(押し下げると荷重が増える)と不安定な所に分けた線 */
const SEGS: { pts: [number, number][]; stable: boolean }[] = (() => {
  const out: { pts: [number, number][]; stable: boolean }[] = [];
  for (let i = 0; i < 240; i++) {
    const v0 = (i / 240) * VX;
    const v1 = ((i + 1) / 240) * VX;
    const stable = archP(v1) > archP(v0);
    const last = out[out.length - 1];
    const p0: [number, number] = [gx(v0), gy(archP(v0))];
    const p1: [number, number] = [gx(v1), gy(archP(v1))];
    if (last && last.stable === stable) last.pts.push(p1);
    else out.push({ pts: [p0, p1], stable });
  }
  return out;
})();

const SA = 1.3; // 模型の横の縮尺
export const SH = 6; // 模型の高さの誇張(浅いので)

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

  /** 模型を押し下げ v で描く(左の中心 cx)。P は釣り合う荷重(負なら上向きに引き上げる) */
  private drawArch(v: number, P = archP(v)) {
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
    this.apex.visible = true;
    for (const s of this.supports) s.visible = true;
    // 荷重の向き: 押す(正)なら上から下向き、引き上げる(負)なら下から上向き。ほぼ 0 なら出さない
    const r = P / PEAK;
    this.load.visible = Math.abs(r) > 0.03;
    const len = 0.35 + 0.3 * Math.min(1.5, Math.abs(r));
    if (r >= 0) setArrow(this.load, top.x, top.y + 0.1 + len, -len);
    else setArrow(this.load, top.x, top.y - 0.1 - len, len);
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
    if (narrow) this.look(-0.25, 0.3, 2.95, 1.45, 0, 6);
    else this.look(-0.25, 0.3, 2.85, 1.2, 0, 6);
  }

  /** 釣り合いの線: 荷重制御で安定な所は実線、不安定な所は点線 */
  private setSegs(key: string, color: string) {
    this.g.setCurves(key, SEGS.map((g) => ({ pts: g.pts, color: g.stable ? color : '#94a3b8', dashed: !g.stable })));
    SEGS.forEach((_, k) => this.g.draw(k, 1));
  }

  private setIter(pts: [number, number][]) {
    // 点の数が変わるので、毎回新しい配列で置き換える(setFromPoints は前の数までしか書かない)
    const a = new Float32Array(pts.length * 3);
    pts.forEach(([x, y], i) => a.set([x * this.g.w, y * this.g.h, 0.02], i * 3));
    this.iterGeo.setAttribute('position', new THREE.BufferAttribute(a, 3));
    this.iterGeo.computeBoundingSphere();
  }

  /** ニュートン法の反復(荷重 0.75 × 頂上): 接線で近づき、釣り合いのずれを小さくしていく */
  private tickNewton(t: number) {
    this.setSegs('curve', '#1f2a44');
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
    this.setSegs(kind, '#94a3b8');
    const n = Math.max(1, Math.ceil(ramp(t, 1, 16) * steps.length));
    // 収束しなかったステップは、釣り合った点ではないので線に入れない
    const shown = steps.slice(0, n).filter((s) => s.converged);
    // 進んだ点を線で結ぶ(荷重制御で飛んだ所は、そのまま飛んだ線になる)
    this.setIter(shown.map((s) => [gx(s.v), gy(s.P)] as [number, number]));
    this.iterLine.visible = true;
    const last = shown[shown.length - 1];
    this.g.at([[gx(last.v), gy(last.P)]], 0);
    this.drawArch(last.v, last.P);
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
    this.setSegs('dyn', '#94a3b8');
    this.iterLine.visible = false;
    // 荷重制御で頂上の荷重に達したあと(模式図): 同じ荷重で釣り合う裏返った形(FAR_V)へ、勢いで飛び、揺れながら止まる
    let vpk = 0;
    let best = 0;
    for (let i = 0; i <= 400; i++) {
      const v = (i / 400) * ARCH.h;
      if (archP(v) > best) {
        best = archP(v);
        vpk = v;
      }
    }
    const f = ramp(t, 3, 8);
    const osc = f >= 1 ? 0.08 * ARCH.h * Math.sin((t - 8) * 9) * Math.exp(-(t - 8) * 0.7) : 0;
    const v = vpk + (FAR_V - vpk) * f + osc;
    this.g.at([[gx(v), gy(PEAK)]], 0);
    this.drawArch(v, PEAK);
    const [a] = this.tags;
    a.visible = true;
    retag(a, '同じ荷重のまま、裏返った形へ飛ぶ(模式図)', C.red, 0.38);
    a.position.set(1.45, 1.25, 0);
    this.info.phase = 0;
    this.caption = '荷重を加えて押す(荷重制御の)実物は、頂上の荷重に達すると、同じ荷重で釣り合う裏返った形へ勢いよく飛び、揺れながら止まる。途中の点は静的には釣り合っていない';
  }
}
