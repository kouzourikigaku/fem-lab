import * as THREE from 'three';
import { footingContact } from '../physics/footing.ts';
import { ShowBase, arrow, ramp, setArrow, placeArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 09章の新しい場面。
 * 0: 浮き上がる基礎 — 引張を伝えない地盤ばねの上の剛な基礎(footingContact。計算値)。荷重を偏らせていく
 * 1: 完全につないだモデル — 同じ荷重で、ばねが引張も伝えるとしたとき(計算値)。引張の反力が出る
 * 2: 摩擦と滑り — 横の力が摩擦の限界を超えると滑る(模式図。摩擦係数 0.5 の例)
 * 3: 付着すべり — 鉄筋を引くと、まわりのコンクリートとの間でずれる(模式図)
 * 4: 実験室 — 荷重の偏りと、つなぎ方を選ぶ
 */

export const FOOT = { B: 2, n: 100, k: 1000, N: 100 };
/** この離散のばねで浮き上がり始める偏心(連続なら B/6) */
export const E_LIFT = (FOOT.B / 6) * (1 + 1 / FOOT.n);
/** 引張も伝える(完全につないだ)ばねの反力 */
export function bonded(M: number) {
  const { B, n, k, N } = FOOT;
  const x = Array.from({ length: n }, (_, i) => -B / 2 + ((i + 0.5) * B) / n);
  const ki = (k * B) / n;
  const a = ki * n;
  const c = x.reduce((s, xi) => s + ki * xi * xi, 0);
  const w = N / a;
  const th = M / c;
  return { x, R: x.map((xi) => ki * (w + th * xi)) };
}

export interface Lab9 {
  e: number;
  tension: boolean;
}

const SC = 1.6; // 1 m → 1.6
const RS = 0.25; // 反力 1 kN → 0.25(棒の高さ。ばね 100 本で1本あたりは小さいので大きめに)

export class Ch09Show extends ShowBase {
  info = { phase: -1, e: 0, ok: true, lift: 0, rmax: 0, rmin: 0, tension: false, reason: '' };
  lab: Lab9 = { e: 0.2, tension: false };
  private block = new THREE.Mesh(new THREE.BoxGeometry(FOOT.B * SC, 0.35, 1.2), new THREE.MeshStandardMaterial({ color: '#9aa8bd', metalness: 0.2, roughness: 0.6 }));
  private load = arrow(C.load);
  private bars: THREE.Mesh[] = [];
  private ground = new THREE.Mesh(new THREE.BoxGeometry(FOOT.B * SC + 1.6, 0.08, 1.6), new THREE.MeshStandardMaterial({ color: '#d8c9a8', roughness: 1 }));
  private tags = [0, 1, 2].map(() => tag('', C.mark, 0.42));
  // 2: 滑り
  private box2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.6, 0.9), new THREE.MeshStandardMaterial({ color: '#9aa8bd' }));
  private push = arrow(C.load);
  private fric = arrow(C.react);
  // 3: 付着
  private conc = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 0.6), new THREE.MeshStandardMaterial({ color: '#c9c2b4', transparent: true, opacity: 0.45 }));
  private bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 20), new THREE.MeshStandardMaterial({ color: '#7c4a2d', metalness: 0.5, roughness: 0.4 }));
  private pull = arrow(C.load);

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // 基礎の下に描く反力の棒が床に潜らないよう、床を深めに
    this.addFloor(-1.05);
    for (let i = 0; i < FOOT.n; i++) {
      // 100 本のばねは細すぎるので、4 本に 1 本を幅を広げて描く
      const b = new THREE.Mesh(new THREE.BoxGeometry(((FOOT.B * SC) / FOOT.n) * 3, 1, 0.5), new THREE.MeshBasicMaterial({ color: C.react, transparent: true, toneMapped: false }));
      this.bars.push(b);
    }
    this.ground.position.set(0, -0.04, 0);
    this.bar.rotation.z = Math.PI / 2;
    this.scene.add(this.block, this.load, ...this.bars, this.ground, ...this.tags, this.box2, this.push, this.fric, this.conc, this.bar, this.pull);
    this.setScene(0);
  }

  private hide() {
    for (const o of [this.block, this.load, ...this.bars, this.ground, ...this.tags, this.box2, this.push, this.fric, this.conc, this.bar, this.pull]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickLift(this.cyc(22), narrow);
    else if (s === 1) this.tickBond(this.cyc(16), narrow);
    else if (s === 2) this.tickSlide(this.cyc(18), narrow);
    else if (s === 3) this.tickBondSlip(this.cyc(16), narrow);
    else this.tickLab(narrow);
  }

  /** 偏心 e(m)、引張も伝えるか、で基礎と反力を描く */
  private drawFooting(e: number, tension: boolean) {
    const M = FOOT.N * e;
    const r = tension ? { ...bonded(M), ok: true, w: 0, theta: 0, reason: '' } : footingContact({ ...FOOT, M });
    this.block.visible = this.ground.visible = this.load.visible = true;
    // 基礎の傾き(絵): 反力の分布から(誇張)
    const R = r.R;
    const x = r.x;
    const rmax = Math.max(...R);
    const rmin = Math.min(...R);
    // 反力の棒の縮尺: ふだんは RS。大きな反力でも棒が地面の下 0.8 に収まるよう縮める
    const rs = Math.min(RS, 0.8 / Math.max(1e-6, rmax, -rmin));
    const tilt = r.ok ? -Math.atan(((R[R.length - 1] - R[0]) / ((FOOT.k * FOOT.B) / FOOT.n)) * 0.08) : 0;
    this.block.position.set(0, 0.4, 0);
    this.block.rotation.z = tilt;
    setArrow(this.load, e * SC, 1.55, -0.95);
    R.forEach((v, i) => {
      const b = this.bars[i];
      b.visible = r.ok && i % 4 === 0;
      const h = Math.max(0.002, Math.abs(v) * rs);
      b.scale.set(1, h, 1);
      // 圧縮の反力は基礎の下から上向き(地面の中に描く)。引張は地面の上へ赤で
      b.position.set(x[i] * SC, v >= 0 ? -0.08 - h / 2 : 0.2 + h / 2, 0.75);
      (b.material as THREE.MeshBasicMaterial).color.set(v < -1e-9 ? C.red : v < 1e-9 ? '#cbd5e1' : C.react);
    });
    // 引張を伝えないなら「浮き上がった幅」、くっついたままなら「引張の反力が出る幅」
    const lift = r.ok ? R.filter((v) => (tension ? v < -1e-9 : v <= 1e-9)).length / R.length : 0;
    return { ok: r.ok, rmax, rmin, lift, tension, reason: r.reason ?? '' };
  }

  private tickLift(t: number, narrow: boolean) {
    // 偏心 e を 0 → 0.45 m。図は間隔をあけて置いたばねの計算結果
    const e = 0.45 * ramp(t, 1, 15);
    const r = this.drawFooting(e, false);
    const [a] = this.tags;
    a.visible = true;
    retag(a, `偏心 e = ${e.toFixed(3)} m`, C.mark, 0.42);
    a.position.set(0, 2.0, 0);
    Object.assign(this.info, { phase: e < E_LIFT ? 0 : 1, e, ...r });
    this.caption =
      e < E_LIFT
        ? '荷重が真ん中に近いうちは、底の全体で押し返す(反力は台形)'
        : `この ${FOOT.n} 本のばねでは、偏心が約 ${E_LIFT.toFixed(3)} m を超えると片側が浮き、反対側の反力が大きくなる`;
    if (narrow) this.look(0, 0.6, 2.4, 1.6, 15, 14);
    else this.look(0.2, 0.6, 2.7, 1.35, 15, 14);
  }

  private tickBond(t: number, narrow: boolean) {
    const e = 0.45;
    const tension = t > 8;
    const r = this.drawFooting(e, tension);
    const [a] = this.tags;
    a.visible = true;
    retag(a, tension ? 'つないだまま: 引張の反力(赤)が出る' : '引張を伝えない: 片側が浮き上がる', tension ? C.red : C.mark, 0.42);
    a.position.set(0, 2.0, 0);
    Object.assign(this.info, { phase: tension ? 1 : 0, e, ...r });
    this.caption = tension
      ? '同じ荷重を「くっついたまま」のモデルで解くと、浮くはずの所に引張の反力が出て、反対側の反力を小さく見積もる'
      : '偏心 0.45 m: 引張を伝えないモデルでは片側が浮き上がる';
    if (narrow) this.look(0, 0.6, 2.4, 1.6, 15, 14);
    else this.look(0.2, 0.6, 2.7, 1.35, 15, 14);
  }

  private tickSlide(t: number, narrow: boolean) {
    this.box2.visible = this.ground.visible = this.push.visible = this.fric.visible = true;
    // 横の力 H: 0 → 70(摩擦の限界 μN = 0.5 × 100 = 50)
    const H = 70 * ramp(t, 1, 13);
    const lim = 50;
    const slip = Math.max(0, H - lim) * 0.03;
    this.box2.position.set(-0.6 + slip, 0.3, 0);
    placeArrow(this.push, -0.6 + slip - 0.6 - 0.05, 0.3, 0.5, 0.012 * H, 0);
    placeArrow(this.fric, -0.6 + slip + 0.05, -0.02, 0.5, -0.012 * Math.min(H, lim), 0);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, `横の力 ${H.toFixed(0)} / 摩擦の限界 ${lim}`, H > lim ? C.red : '#1f2a44', 0.42);
    a.position.set(0, 1.3, 0);
    b.visible = t > 14;
    retag(b, '鉛直のばねだけでは、滑りは出てこない', C.red, 0.4);
    b.position.set(0, -0.45, 0.6);
    this.info.phase = H > lim ? 1 : 0;
    this.caption = H <= lim ? '横に押すと、底の摩擦が押し返す(摩擦係数 0.5 の例: 限界は 0.5 × 100 = 50)' : '摩擦の限界を超えると滑る。滑りを見るなら、接触と摩擦を入れたモデルか、別の照査で';
    if (narrow) this.look(0.2, 0.4, 2.0, 1.2, 12, 14);
    else this.look(0.2, 0.4, 2.3, 1.0, 12, 14);
  }

  private tickBondSlip(t: number, narrow: boolean) {
    this.conc.visible = this.bar.visible = this.pull.visible = true;
    this.conc.position.set(0, 0.5, 0);
    const s = 0.25 * ramp(t, 2, 9);
    this.bar.position.set(0.3 + s, 0.5, 0);
    placeArrow(this.pull, 1.9 + s, 0.5, 0, 0.6, 0);
    fade(this.conc, 0.45);
    const [a] = this.tags;
    a.visible = true;
    retag(a, t < 9 ? '鉄筋を引く' : '鉄筋とコンクリートの間でずれる(付着すべり)', C.mark, 0.42);
    a.position.set(0, 1.25, 0);
    this.info.phase = t < 9 ? 0 : 1;
    this.caption = t < 9 ? '鉄筋とコンクリートが「くっついたまま」なら、ずれは出ない' : '実物は、ひび割れの近くで鉄筋が少しずれる。ずれを入れるか(付着すべり)で、ひび割れの幅や粘りの答えが変わる';
    if (narrow) this.look(0.3, 0.5, 2.0, 1.1, 20, 14);
    else this.look(0.3, 0.5, 2.3, 0.95, 20, 14);
  }

  private tickLab(narrow: boolean) {
    const r = this.drawFooting(this.lab.e, this.lab.tension);
    Object.assign(this.info, { phase: -1, e: this.lab.e, ...r });
    this.caption = '';
    if (narrow) this.look(0, 0.6, 2.4, 1.6, 15, 14);
    else this.look(0.2, 0.6, 2.7, 1.35, 15, 14);
  }
}
