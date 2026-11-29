import * as THREE from 'three';
import { ShowBase, ramp, placeArrow, arrow } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';
import { Graph } from './ch07.ts';
import { rayleigh } from '../physics/dyn.ts';

/**
 * 11章の新しい場面。
 * 0: 減衰の設定 — レイリー減衰 h(ω) = α/(2ω) + βω/2 を、2つの振動数で 5% に合わせたときの線(計算値)。
 *    降伏して硬さが下がると、初期の硬さに比例する項(β)の分は、実物より大きな減衰を足すことがある(模式の注)。
 * 1: 地震動の入力 — 地盤の層の中を上がる波 E と、地表で反射して下がる波 F。露頭の波は 2E、層の中は E + F(模式図)
 */

export const RAY = rayleigh(2, 8, 0.05);
const FMAX = 20;

export class Ch11Show extends ShowBase {
  info = { phase: -1 };
  private g = new Graph(2.6, 1.3, 0);
  private layers: THREE.Mesh[] = [];
  private waves = [arrow(C.back), arrow(C.tens), arrow(C.back)];
  private tags = [0, 1, 2, 3, 4].map(() => tag('', C.mark, 0.4));
  private rock = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: '#8b8f99', roughness: 0.9 }));
  private outcrop = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: '#8b8f99', roughness: 0.9 }));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-1.4);
    this.g.group.position.set(-1.2, -0.3, 0);
    const cols = ['#e7dcc2', '#d8c9a8', '#cbb991'];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 1.2), new THREE.MeshStandardMaterial({ color: cols[i], roughness: 1, transparent: true, opacity: 0.85 }));
      l.position.set(-0.6, 1.1 - 0.45 * i, 0);
      this.layers.push(l);
    }
    this.rock.position.set(-0.6, -0.1, 0);
    this.outcrop.position.set(1.6, 0.1, 0);
    this.scene.add(this.g.group, ...this.layers, this.rock, this.outcrop, ...this.waves, ...this.tags);
    this.setScene(0);
  }

  protected tick() {
    for (const o of [this.g.group, ...this.layers, this.rock, this.outcrop, ...this.waves, ...this.tags]) o.visible = false;
    const narrow = this.aspect < 1.2;
    if (this.sceneIndex === 0) this.tickDamp(this.cyc(20), narrow);
    else this.tickInput(this.cyc(22), narrow);
  }

  private tickDamp(t: number, narrow: boolean) {
    this.g.group.visible = true;
    const pts: [number, number][] = [];
    // 0.6 Hz より低いと減衰が 15%(グラフの上端)を超えるので、0.6 Hz から描く(頭打ちにしない)
    for (let i = 0; i <= 200; i++) {
      const f = 0.6 + (i / 200) * (FMAX - 0.6);
      pts.push([f / FMAX, RAY.h(f) / 0.15]);
    }
    const flat: [number, number][] = [
      [0, 0.05 / 0.15],
      [1, 0.05 / 0.15],
    ];
    this.g.setCurves('ray', [
      { pts: flat, color: '#94a3b8', dashed: true },
      { pts, color: C.mark },
    ]);
    this.g.draw(0, 1);
    this.g.draw(1, ramp(t, 1, 6));
    this.g.at(pts, ramp(t, 1, 6));
    retag(this.g.xl, '振動数(Hz)', '#55637b', 0.34);
    retag(this.g.yl, '減衰定数', '#55637b', 0.34);
    const [a, b, c] = this.tags;
    a.visible = true;
    retag(a, '2 Hz と 8 Hz で 5% に合わせた', C.mark, 0.38);
    a.position.set(0.1, 1.25, 0);
    b.visible = t > 7;
    retag(b, 'その間は 5% より小さく、外では大きい', '#1f2a44', 0.36);
    b.position.set(0.1, 1.55, 0);
    c.visible = t > 12;
    retag(c, '降伏の後に、減衰を足しすぎることがある', C.red, 0.36);
    c.position.set(0.1, -0.65, 0);
    this.info.phase = t < 7 ? 0 : t < 12 ? 1 : 2;
    this.caption =
      t < 7
        ? 'よく使うレイリー減衰は、質量に比例する分と硬さに比例する分の和。2つの振動数で決めた値に合わせる'
        : t < 12
          ? '合わせた2つの振動数の外では、減衰が大きくなる。効かせたい揺れの形の振動数が、その間にあるか確かめる'
          : '硬さに比例する分を初期の硬さで作ると、降伏して柔らかくなった後も大きな減衰が残り、揺れを小さく見積もることがある';
    if (narrow) this.look(0.1, 0.4, 2.0, 1.4, 0, 4);
    else this.look(0.1, 0.4, 2.2, 1.2, 0, 4);
  }

  private tickInput(t: number, narrow: boolean) {
    for (const l of this.layers) l.visible = true;
    this.rock.visible = this.outcrop.visible = true;
    const up = ramp(t, 1, 4);
    const down = ramp(t, 6, 9);
    const out = ramp(t, 12, 14);
    const [E, F, E2] = this.waves;
    E.visible = up > 0.05;
    placeArrow(E, -1.1, -0.1, 0.7, 0, 1.3 * up);
    F.visible = down > 0.05;
    placeArrow(F, -0.3, 1.3, 0.7, 0, -1.3 * down);
    E2.visible = out > 0.05;
    placeArrow(E2, 1.6, -0.2, 0.7, 0, 0.9 * out);
    const [a, b, c, d, e] = this.tags;
    a.visible = up > 0.6;
    retag(a, '上がる波 E', C.back, 0.4);
    a.position.set(-1.6, 0.6, 0.7);
    b.visible = down > 0.6;
    retag(b, '地表で返って下がる波 F', C.tens, 0.4);
    b.position.set(0.3, 0.75, 0.7);
    c.visible = down > 0.6;
    retag(c, '層の中は E + F', '#1f2a44', 0.4);
    c.position.set(-0.6, 1.6, 0);
    d.visible = out > 0.6;
    retag(d, '岩が地表に出た所: 2E', C.back, 0.4);
    d.position.set(1.6, 0.75, 0);
    e.visible = t > 16;
    retag(e, '基盤', '#55637b', 0.36);
    e.position.set(-0.6, -0.45, 0.7);
    this.info.phase = t < 6 ? 0 : t < 12 ? 1 : 2;
    this.caption =
      t < 6
        ? '地震の波は、硬い基盤から地盤の層の中を上がってくる(E)'
        : t < 12
          ? '地表で返って下がる波(F)と重なる。層の中の揺れは E + F'
          : '岩が地表に出た所の揺れは 2E。E と 2E の取り違えは入力が2倍ずれる。E + F は地盤の層と境界しだい。入れる位置・境界・向き・波の数も確かめる';
    if (narrow) this.look(0.3, 0.6, 2.4, 1.5, 15, 10);
    else this.look(0.3, 0.6, 2.7, 1.3, 15, 10);
    fade(this.rock, 1);
  }
}
