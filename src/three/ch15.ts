import * as THREE from 'three';
import { solveStrip } from '../physics/strip2d.ts';
import { beamBC, deflAt, endMoments } from '../physics/support.ts';
import { ShowBase, arrow, ramp, setArrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { wallGeometry } from './ch03.ts';

/**
 * 15章の新しい場面。
 * 0: 検証と妥当性確認 — 両端固定のモデルを正しく解いても、実物の支えがピンに近ければ、たわみは 4 倍違う(梁の式の値)
 * 1: 感度 — 4章の地盤の層で、値を変えたときの沈下(計算値)。教育用の限界 20 mm で合否が入れ替わるか
 * 2: 発注から成果の確認まで(模式図)
 * 3: 1つの例で通す — 擁壁(模式図)
 */

const BASE = { H: 10, L: 16, b: 2, q: 100, E: 30000, nu: 0.3, nx: 64, ny: 20, side: 'roller' as const };
const settle = (o: Partial<typeof BASE>) => solveStrip({ ...BASE, ...o }).settleCenter * 1000;
export const LIMIT_MM = 20;
export const SENS = (() => {
  const b = settle({});
  const rows: { name: string; lo: number; hi: number; loLab: string; hiLab: string }[] = [
    { name: '地盤の硬さ E', lo: settle({ E: 39000 }), hi: settle({ E: 21000 }), loLab: '+30%', hiLab: '−30%' },
    { name: '層の厚さ H', lo: settle({ H: 7, ny: 14 }), hi: settle({ H: 13, ny: 26 }), loLab: '−30%', hiLab: '+30%' },
    { name: '荷重 q', lo: settle({ q: 90 }), hi: settle({ q: 110 }), loLab: '−10%', hiLab: '+10%' },
    { name: 'ポアソン比 ν', lo: settle({ nu: 0.35 }), hi: settle({ nu: 0.25 }), loLab: '0.35', hiLab: '0.25' },
  ];
  return { base: b, rows };
})();
/** 検証と妥当性: 両端固定とピンの真ん中のたわみの比 */
export const FIX_MID = beamBC(Infinity, Infinity).mid;

const SC_MM = 0.12; // 1 mm → 0.12

export class Ch15Show extends ShowBase {
  info = { phase: -1 };
  private beams: THREE.Mesh[] = [];
  private beamBase: Float32Array[] = [];
  private loads = [arrow(C.load), arrow(C.load)];
  private walls: THREE.Mesh[] = [];
  private sup = new THREE.Group();
  private bars: THREE.Mesh[] = [];
  private limitLine: THREE.Mesh;
  private baseLine: THREE.Mesh;
  private steps: THREE.Mesh[] = [];
  private wall = new THREE.Mesh(wallGeometry(1.6).g, new THREE.MeshStandardMaterial({ color: '#c9c2b4', roughness: 0.9 }));
  private soil = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.8, 1.6), new THREE.MeshStandardMaterial({ color: '#d8c9a8', transparent: true, opacity: 0.6 }));
  private tags = [0, 1, 2, 3, 4, 5, 6, 7].map(() => tag('', C.mark, 0.38));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.6);
    for (let i = 0; i < 2; i++) {
      const g = new THREE.BoxGeometry(3.0, 0.16, 0.3, 80, 1, 1);
      this.beamBase.push(Float32Array.from(g.attributes.position.array as Float32Array));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: i === 0 ? '#b4bfd0' : '#9aa8bd', metalness: 0.3, roughness: 0.55 }));
      m.frustumCulled = false;
      this.beams.push(m);
    }
    // 固定の壁(上の梁)と、ピンの三角(下の梁)
    for (const x of [-1.6, 1.6]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.7, 0.6), new THREE.MeshStandardMaterial({ color: '#6f7d94' }));
      w.position.set(x, 1.4, 0);
      this.walls.push(w);
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 3), new THREE.MeshStandardMaterial({ color: '#6f7d94' }));
      p.position.set(x * 0.94, -0.18, 0);
      this.sup.add(p);
    }
    for (let i = 0; i < 4 * 2 + 1; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, 0.26, 0.2), new THREE.MeshStandardMaterial({ color: '#94a3b8', transparent: true }));
      this.bars.push(b);
    }
    this.limitLine = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.4, 0.05), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false }));
    this.baseLine = new THREE.Mesh(new THREE.BoxGeometry(0.02, 2.4, 0.04), new THREE.MeshBasicMaterial({ color: '#1f2a44', toneMapped: false }));
    const cols = ['#6d28d9', '#0284c7', '#16a34a', '#ea580c'];
    for (let i = 0; i < 4; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.3), new THREE.MeshStandardMaterial({ color: cols[i], transparent: true }));
      this.steps.push(s);
    }
    this.wall.position.set(0, 0, 0);
    this.soil.position.set(-0.6 - 0.5, 0.9 + 0.3, 0);
    this.scene.add(...this.beams, ...this.loads, ...this.walls, this.sup, ...this.bars, this.limitLine, this.baseLine, ...this.steps, this.wall, this.soil, ...this.tags);
    this.setScene(0);
  }

  private hide() {
    for (const o of [...this.beams, ...this.loads, ...this.walls, this.sup, ...this.bars, this.limitLine, this.baseLine, ...this.steps, this.wall, this.soil, ...this.tags]) o.visible = false;
  }

  protected tick() {
    this.hide();
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickVV(this.cyc(20), narrow);
    else if (s === 1) this.tickSens(this.cyc(22), narrow);
    else if (s === 2) this.tickFlow(this.cyc(18), narrow);
    else this.tickWall(this.cyc(26), narrow);
  }

  private bendBeam(k: number, aL: number, aR: number, amp: number, y: number) {
    const { mL, mR } = endMoments(aL, aR);
    const m = this.beams[k];
    const base = this.beamBase[k];
    const p = m.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = (base[i * 3] + 1.5) / 3.0;
      p.setY(i, base[i * 3 + 1] - amp * 48 * deflAt(u, mL, mR));
    }
    p.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.position.y = y;
    m.visible = true;
  }

  private tickVV(t: number, narrow: boolean) {
    const amp = 0.32;
    this.bendBeam(0, Infinity, Infinity, amp * ramp(t, 1, 3), 1.4);
    for (const w of this.walls) w.visible = true;
    const real = ramp(t, 8, 10);
    if (real > 0.01) {
      this.bendBeam(1, 0, 0, amp * real, 0);
      this.sup.visible = true;
    }
    this.loads[0].visible = true;
    setArrow(this.loads[0], 0, 2.2, -0.55);
    this.loads[1].visible = real > 0.05;
    setArrow(this.loads[1], 0, 0.8, -0.55);
    const [a, b] = this.tags;
    a.visible = true;
    retag(a, `モデル: 両端固定。正しく解いた(検証は合格)`, '#1f2a44', 0.38);
    a.position.set(0, 2.55, 0);
    b.visible = real > 0.6;
    retag(b, `実物: 支えはピンに近い → たわみは ${(1 / FIX_MID).toFixed(0)} 倍`, C.red, 0.38);
    b.position.set(0, -0.75, 0);
    this.info.phase = t < 8 ? 0 : 1;
    this.caption =
      t < 8
        ? '検証: 計算を正しく解いたか(理論解・手計算・細かさ・釣り合い)'
        : '妥当性確認: そのモデルが目的に合うか。正しく解いても、実物と違う仮定なら答えは合わない(実験・実測と比べる)';
    if (narrow) this.look(0, 0.9, 2.0, 1.8, 10, 8);
    else this.look(0, 0.9, 2.3, 1.55, 10, 8);
  }

  private tickSens(t: number, narrow: boolean) {
    const base = SENS.base;
    const x0 = (v: number) => (v - base) * SC_MM;
    const show = ramp(t, 1, 4);
    SENS.rows.forEach((r, i) => {
      const y = 1.6 - 0.45 * i;
      const lo = this.bars[2 * i];
      const hi = this.bars[2 * i + 1];
      for (const [b, v] of [
        [lo, r.lo],
        [hi, r.hi],
      ] as [THREE.Mesh, number][]) {
        b.visible = show > 0.02;
        const w = Math.max(0.001, Math.abs(x0(v)) * show);
        b.scale.set(w, 1, 1);
        b.position.set((Math.sign(x0(v)) * w) / 2, y, 0);
        (b.material as THREE.MeshStandardMaterial).color.set(v > LIMIT_MM && t > 10 ? C.red : '#94a3b8');
      }
      const tg = this.tags[i];
      tg.visible = show > 0.5;
      retag(tg, `${r.name}  ${r.loLab}: ${r.lo.toFixed(1)} / ${r.hiLab}: ${r.hi.toFixed(1)} mm`, '#1f2a44', 0.34);
      tg.position.set(-1.9, y + 0.22, 0);
    });
    this.baseLine.visible = true;
    this.baseLine.position.set(0, 0.95, 0);
    const lim = ramp(t, 9, 11);
    this.limitLine.visible = lim > 0.02;
    fade(this.limitLine, lim);
    this.limitLine.position.set(x0(LIMIT_MM), 0.95, 0);
    const [, , , , a, b] = this.tags;
    a.visible = true;
    retag(a, `基準のケース: ${base.toFixed(1)} mm`, '#1f2a44', 0.36);
    a.position.set(0, 2.3, 0);
    b.visible = lim > 0.6;
    retag(b, `限界 ${LIMIT_MM} mm(教育用の値)`, C.red, 0.36);
    b.position.set(x0(LIMIT_MM) + 0.1, -0.35, 0);
    this.info.phase = t < 9 ? 0 : t < 15 ? 1 : 2;
    this.caption =
      t < 9
        ? '4章の地盤の層で、入力の値を変えて沈下を解き直す(感度解析)。効く値と効かない値が分かる'
        : t < 15
          ? '地盤の硬さが 3 割柔らかいと、限界を超える。合否が入れ替わる'
          : '合否が入れ替わる値には、追加の調査・モデルの見直し・安全側の判断を。感度が小さいことは、モデルが正しい証明ではない';
    if (narrow) this.look(0.2, 1.0, 2.4, 1.6, 0, 4);
    else this.look(0.2, 1.0, 2.7, 1.4, 0, 4);
  }

  private tickFlow(t: number, narrow: boolean) {
    const names = ['発注の前・契約', '解析の計画', '解析の実行', '成果の確かめ'];
    this.steps.forEach((s, i) => {
      const a = ramp(t, 0.5 + 3 * i, 2 + 3 * i);
      s.visible = a > 0.02;
      fade(s, 0.85 * a);
      s.position.set(-1.95 + 1.3 * i, 0.6, 0);
      const tg = this.tags[i];
      tg.visible = a > 0.6;
      retag(tg, names[i], '#1f2a44', 0.36);
      tg.position.set(-1.95 + 1.3 * i, 1.1, 0);
    });
    this.info.phase = Math.min(3, Math.floor(t / 3));
    this.caption = [
      '発注の前に: 入力ファイル・根拠・材料の値・ログ・結果・再現できること・第三者の確かめの条件を仕様に書く',
      '計画: 目的・要求性能・壊れ方・基準・手法・入力・照査の方法と合否の決め方を合意する',
      '実行: ソフトと版・要素・積分・材料の決まり・初期設定・安定化・出力の方法を記録してもらう',
      '成果の確かめ: 検証・妥当性確認・感度と、入力・出力・ログ・再現の手順を受け取る',
    ][this.info.phase];
    if (narrow) this.look(0, 0.7, 2.8, 1.2, 10, 12);
    else this.look(0, 0.7, 2.9, 1.0, 10, 12);
  }

  private tickWall(t: number, narrow: boolean) {
    this.wall.visible = this.soil.visible = true;
    const k = Math.min(3, Math.floor(t / 6.5));
    // 手順の文は、映像の上のカードに出す(15章の部品)。3D では壁を少しずつ回して見せる
    this.wall.rotation.y = 0.15 * Math.sin(t * 0.3);
    this.info.phase = k;
    this.caption = ['擁壁の例で、限界状態から採否までを1本につなぐ', '13章: どの量を、どの限界の値で、どの荷重で確かめるか', '15章: 計算が正しいか(検証)と、モデルが実物に合うか(妥当性確認)', '感度で結論が揺れないかを見て、採否を決める。迷えば条件付き・追加の検討'][k];
    if (narrow) this.look(-0.2, 1.0, 1.9, 1.5, 25, 14);
    else this.look(-0.2, 1.0, 2.2, 1.3, 25, 14);
  }
}
