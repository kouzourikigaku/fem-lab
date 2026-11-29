import * as THREE from 'three';
import { DT, epHistory, groundDisp, tower, towerHistory } from '../physics/dyn.ts';
import { ShowBase, arrow, placeArrow, ramp } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像7「揺れを解析する」。3階の塔(質量3つ・層のバネ3つ)。1次の固有周期 0.5 秒。
 *  0 静的と動的(重さが力を生む)→ 1 固有周期と振動の形 → 2 応答スペクトル → 3 時刻歴 → 4 降伏まで(非線形の時刻歴)
 *  → 5 水の付加質量 → 6 実験室
 * 変位は誇張(SC 倍)。周期・形・応答は計算値。揺れの記録は説明用に作ったもので、実際の地震ではない。
 */

const FH = 1.2; // 1階の高さ
const SC = 20; // 変位の誇張
const T1 = 0.5;

class Tower {
  group = new THREE.Group();
  ground: THREE.Mesh;
  slabs: THREE.Mesh[] = [];
  cols: THREE.Mesh[][] = [];
  inertia: THREE.Group[] = [];
  water: THREE.Mesh;
  constructor() {
    const gm = new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.3, roughness: 0.6 });
    this.ground = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 1.8), gm);
    this.ground.position.y = -0.08;
    this.group.add(this.ground);
    const sm = new THREE.MeshStandardMaterial({ color: '#b4bfd0', metalness: 0.45, roughness: 0.45 });
    const cm = new THREE.MeshStandardMaterial({ color: '#7b8aa3', metalness: 0.5, roughness: 0.4 });
    for (let f = 0; f < 3; f++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.14, 1.2), sm);
      this.slabs.push(s);
      this.group.add(s);
      const row: THREE.Mesh[] = [];
      for (const [x, z] of [
        [-0.65, -0.5],
        [0.65, -0.5],
        [-0.65, 0.5],
        [0.65, 0.5],
      ]) {
        const c = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1, 0.07), cm);
        c.userData = { x, z };
        row.push(c);
        this.group.add(c);
      }
      this.cols.push(row);
      const a = arrow(C.tens);
      a.scale.set(1.2, 1, 1.2);
      this.inertia.push(a);
      this.group.add(a);
    }
    this.water = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, 1.4), new THREE.MeshStandardMaterial({ color: '#38bdf8', transparent: true, opacity: 0.35, roughness: 0.2 }));
    this.water.position.set(-1.5, 1.1, 0);
    this.group.add(this.water);
  }
  /** g: 地面のずれ、u: 各階の地面に対するずれ(どちらも絵の単位)、inr: 力の矢印の長さ(各階) */
  set(g: number, u: number[], inr: number[] = [0, 0, 0]) {
    this.ground.position.x = g;
    let prev = g;
    for (let f = 0; f < 3; f++) {
      const x = g + u[f];
      const y = FH * (f + 1);
      this.slabs[f].position.set(x, y, 0);
      for (const c of this.cols[f]) {
        const { x: cx, z } = c.userData as { x: number; z: number };
        const dx = x - prev;
        const len = Math.hypot(dx, FH);
        c.scale.y = len;
        c.position.set(cx + (prev + x) / 2, y - FH / 2, z);
        c.rotation.z = -Math.atan2(dx, FH);
      }
      const a = this.inertia[f];
      a.rotation.set(0, 0, 0);
      placeArrow(a, x + Math.sign(inr[f] || 1) * 0.8, y, 0.65, inr[f], 0);
      prev = x;
    }
  }
}

export interface Lab6 {
  T: number;
  h: number;
}

export class Stage6Show extends ShowBase {
  private tw = new Tower();
  private push = arrow(C.load);
  private tags = [tag('', C.mark, 0.5), tag('', C.mark, 0.5), tag('', C.mark, 0.5)];
  private note = tag('', C.mark, 0.55);
  /** 時刻歴(1次 0.5 秒・減衰 5%)。水あり(下の2階に付加質量 0.5)も */
  th = towerHistory(T1, 0.05);
  private fMax = 0;
  private labKey = '';
  private labU: number[][] = [];
  ep = epHistory(T1, 0.05, 0.6);
  modes = tower(T1);
  wet = tower(T1, [0.5, 0.5, 0]);
  info = { phase: -1, t: 0, k: 0, mode: 0 };
  lab: Lab6 = { T: 0.5, h: 0.05 };

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.17);
    this.push.scale.set(1.4, 1, 1.4);
    this.scene.add(this.tw.group, this.push, this.note, ...this.tags);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  private lookT(narrow: boolean, wide = false) {
    if (narrow) this.look(0.0, 2.2, wide ? 3.2 : 2.6, 2.6, 16, 10);
    else this.look(wide ? -0.6 : -0.4, 2.1, wide ? 4.0 : 3.3, 2.3, 16, 10);
  }

  private hide() {
    this.push.visible = false;
    this.note.visible = false;
    for (const t of this.tags) t.visible = false;
    this.tw.water.visible = false;
  }

  protected tick() {
    const s = this.sceneIndex;
    const c = this.clock;
    this.hide();
    const narrow = this.aspect < 1.2;
    if (s === 0) this.tickStatic(this.cyc(26, c), narrow);
    else if (s === 1) this.tickModes(this.cyc(30, c), narrow);
    else if (s === 2) this.tickSpectrum(this.cyc(24, c), narrow);
    else if (s === 3) this.tickHistory(this.cyc(18, c), narrow);
    else if (s === 4) this.tickYield(this.cyc(20, c), narrow);
    else if (s === 5) this.tickWater(this.cyc(22, c), narrow);
    else this.tickLab(narrow);
  }

  /** 時刻歴の k 番目(0.01 秒ごと)で塔を置く */
  private atStep(u: number[][], k: number, inertia = false) {
    const kk = Math.max(0, Math.min(u.length - 1, k));
    const g = groundDisp(kk * DT) * SC;
    const r = u[kk].map((v) => v * SC);
    // 重さが生む力(慣性力)= −質量 × 絶対加速度(地面の加速度 + 揺れの加速度)。いちばん大きいときを 0.6 の長さに
    const th = this.th;
    if (inertia && !this.fMax) this.fMax = Math.max(...th.acc.flatMap((a) => a.map((x, i) => Math.abs(x * th.tw.m[i]))));
    const f = inertia ? th.acc[kk].map((x, i) => (-x * th.tw.m[i] * 0.6) / (this.fMax || 1)) : [0, 0, 0];
    this.tw.set(g, r, f);
  }

  // 0 静的と動的
  private tickStatic(t: number, narrow: boolean) {
    if (t < 9) {
      const p = ramp(t, 1, 4);
      // 上の階を横に押す(静的)。層のバネが直列なので、ずれは下から 1 : 2 : 3
      const u = [1, 2, 3].map((v) => (v / 3) * 0.35 * p);
      this.tw.set(0, u);
      this.push.visible = true;
      this.push.rotation.set(0, 0, 0);
      placeArrow(this.push, -0.75 - 0.8 * p, FH * 3, 0, 0.8 * p, 0);
      this.info.phase = 0;
      this.caption = 'ゆっくり押す(静的)。力をかけた分だけ動いて止まる';
    } else {
      const k = Math.floor(((t - 9) / 17) * 1200) + 150;
      this.atStep(this.th.u, k, true);
      this.info.phase = 1;
      this.caption = t < 17 ? '地面が揺れる(動的)。各階の質量が、揺れについていけずに力(慣性力)を生む' : '動的な解析は、重さ(質量)と時間を入れて解く';
    }
    this.lookT(narrow);
  }

  // 1 固有周期と振動の形
  private tickModes(t: number, narrow: boolean) {
    const m = Math.min(2, Math.floor(t / 10));
    const tt = t - m * 10;
    // 見やすいよう、ゆっくり再生(1次 2 秒、2次 1.3 秒、3次 1 秒で1往復)
    const per = [2, 1.3, 1][m];
    const amp = 0.4 * ramp(tt, 0.5, 1.5) * Math.sin((2 * Math.PI * tt) / per);
    const ph = this.modes.phi[m];
    this.tw.set(0, ph.map((v) => v * amp));
    this.tags[0].visible = true;
    retag(this.tags[0], `${m + 1}次: 周期 ${this.modes.T[m].toFixed(2)} 秒`, C.mark, 0.6);
    this.tags[0].position.set(1.9, FH * 3 + 0.5, 0);
    this.info.phase = m;
    this.info.mode = m;
    this.caption = m === 0 ? '揺れやすい形と周期が、建物ごとに決まっている(固有周期・モード)' : m === 1 ? '2番目の形は、途中でくの字に曲がる。周期はもっと短い' : '形の数は、自由に動ける向きの数だけある(ここでは3つ)';
    this.lookT(narrow);
  }

  // 2 応答スペクトル
  private tickSpectrum(t: number, narrow: boolean) {
    // 1次の形で、最大の揺れの大きさ(包絡)を見せる
    const amp = 0.0256 * SC * ramp(t, 4, 8) * Math.sin((2 * Math.PI * t) / 2);
    this.tw.set(0, this.modes.phi[0].map((v) => v * amp));
    this.info.phase = t < 8 ? 0 : t < 16 ? 1 : 2;
    this.caption = t < 8 ? '応答スペクトル: 周期ごとの「最大の揺れ」の早見表' : t < 16 ? 'モードごとに最大を読み、組み合わせる' : '最大どうしの組み合わせ。同じ時刻の値でも、向きつきでもない';
    this.lookT(narrow);
  }

  // 3 時刻歴
  private tickHistory(t: number, narrow: boolean) {
    const k = Math.floor((ramp(t, 0.5, 15.5) * 1200) | 0);
    this.atStep(this.th.u, k);
    this.info.phase = t < 15.5 ? 0 : 1;
    this.info.k = k;
    this.caption = t < 15.5 ? '時刻歴: 揺れの記録を、0.01 秒ずつ解いて追う' : '最大は、スペクトルの見積もりとほぼ同じ。でも時間ごとの動きまで分かる';
    this.lookT(narrow);
  }

  // 4 降伏まで(非線形の時刻歴)
  private tickYield(t: number, narrow: boolean) {
    // 0.5〜12 秒: 地面の揺れ / 12〜15 秒: 入力が終わった後の自由振動 / 15 秒〜: 静止
    const ep = this.ep;
    const k = t < 12 ? Math.floor(ramp(t, 0.5, 12) * (ep.nIn - 1)) : Math.floor(ep.nIn - 1 + ramp(t, 12, 15) * (ep.restAt - ep.nIn + 1));
    const top = ep.us[k] * SC;
    const g = groundDisp(k * DT) * SC;
    this.tw.set(g, this.modes.phi[0].map((v) => v * top));
    this.info.phase = t < 12 ? 0 : t < 15 ? 1 : 2;
    this.info.k = k;
    this.caption =
      t < 12
        ? '降伏するバネで揺らす。力が頭打ちになり、ループを描く'
        : t < 15
          ? '地面の揺れは終わった。残りの揺れが減衰で静まるまで追う'
          : '静まっても、少しずれが残る(大きさと向きは揺れ方しだい)。線形なら 0 に戻る';
    this.lookT(narrow);
  }

  // 5 水の付加質量
  private tickWater(t: number, narrow: boolean) {
    const w = ramp(t, 2, 4);
    this.tw.water.visible = w > 0.01;
    fade(this.tw.water, 0.35 * w);
    const per = t < 11 ? 2 : (2 * this.wet.T[0]) / this.modes.T[0];
    const amp = 0.35 * Math.sin((2 * Math.PI * t) / per);
    this.tw.set(0, this.modes.phi[0].map((v) => v * amp));
    this.tags[0].visible = true;
    retag(this.tags[0], t < 11 ? `水なし: ${this.modes.T[0].toFixed(2)} 秒` : `水あり: ${this.wet.T[0].toFixed(2)} 秒`, C.mark, 0.6);
    this.tags[0].position.set(1.9, FH * 3 + 0.5, 0);
    this.info.phase = t < 11 ? 0 : 1;
    this.caption = t < 11 ? '水の中で揺れると、まわりの水も一緒に動く' : '水の質量が加わったように効き、周期が長くなる(付加質量)';
    this.lookT(narrow, true);
  }

  // 6 実験室
  private tickLab(narrow: boolean) {
    // 周期・減衰を変えたら、その条件で塔の時刻歴を解き直す(1次の周期 = 選んだ周期)
    const key = `${this.lab.T}/${this.lab.h}`;
    if (key !== this.labKey) {
      this.labKey = key;
      const th = towerHistory(this.lab.T, this.lab.h);
      // 絵の倍率は場面と同じ。長い周期で大きく揺れすぎるときだけ、場面の最大の 3 倍までに縮める
      const ref = Math.max(...this.th.u.map((u) => Math.abs(u[2])));
      const mx = Math.max(...th.u.map((u) => Math.abs(u[2])));
      const k = mx > 3 * ref ? (3 * ref) / mx : 1;
      this.labU = th.u.map((u) => u.map((v) => v * k));
    }
    const k = Math.floor((this.time * 100) % 1200);
    this.atStep(this.labU, k);
    this.info.phase = -1;
    this.caption = '';
    this.lookT(narrow);
  }
}
