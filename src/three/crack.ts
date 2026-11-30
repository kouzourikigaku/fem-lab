import * as THREE from 'three';
import { drawTube, tube } from './kit.ts';

/**
 * ひび割れの絵(模式図)。立体の表面を回り込んで走る、ぎざぎざの細い管。
 * 管は根元から drawTube で少しずつ描けるので、ひびが進む様子を見せられる。
 */

/** 決まった種から同じ乱数の列を作る(毎回同じ形のひびにする) */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ぎざぎざの量の列(なめらかな乱歩)。n 個、振れ幅 ±amp */
function walk(n: number, amp: number, seed: number) {
  const r = rng(seed);
  const out: number[] = [];
  let v = 0;
  let d = 0;
  for (let i = 0; i < n; i++) {
    d = 0.6 * d + (r() - 0.5) * amp * 0.9;
    v = Math.max(-amp, Math.min(amp, v + d));
    out.push(v);
  }
  return out;
}

/** 円柱(半径 R、軸は y、中心は原点)の表面を一周するひび。高さ y0 のまわりでぎざぎざ。th0 から回り始める */
export function ringCrack(R: number, y0: number, amp: number, seed: number, th0 = 0, n = 140): THREE.Vector3[] {
  const w = walk(n + 1, amp, seed);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const th = th0 + (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector3((R + 0.004) * Math.cos(th), y0 + w[i], (R + 0.004) * Math.sin(th)));
  }
  return pts;
}

/** 円柱の表面を縦に走るひび(角度 th、y1 → y2)。角度の向きにぎざぎざ */
export function vertCrack(R: number, th: number, y1: number, y2: number, amp: number, seed: number, n = 60): THREE.Vector3[] {
  const w = walk(n + 1, amp, seed);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const a = th + w[i] / R;
    const y = y1 + ((y2 - y1) * i) / n;
    pts.push(new THREE.Vector3((R + 0.004) * Math.cos(a), y, (R + 0.004) * Math.sin(a)));
  }
  return pts;
}

/**
 * 梁(箱: 幅 w は x、高さ h は y、奥行き d は z。中心は原点)の下の面から上へ進むひび。断面に沿って回り込む。
 * front: 奥の下の縁 → 下の面を手前へ横切る → 手前の面を高さ yTop まで上る。back: 奥の面を下から yTop まで上る。
 * 2本を同じ割合で描くと、下の面で割れて両側の面を上っていくように見える。
 * slope: 高さ 1 あたりの横のずれ(斜めのせん断のひびなら ±1 前後)
 */
export function beamCrack(h: number, d: number, x0: number, yTop: number, amp: number, seed: number, slope = 0) {
  const e = 0.004;
  const yb = -h / 2 - e;
  const zf = d / 2 + e;
  const n1 = 36;
  const n2 = 12;
  const wk = walk(2 * n1 + n2 + 4, amp, seed);
  let k = 0;
  const xAt = (y: number) => x0 + slope * (y + h / 2);
  const front: THREE.Vector3[] = [];
  for (let i = 0; i <= n2; i++) front.push(new THREE.Vector3(x0 + wk[k++], yb, -zf + (2 * zf * i) / n2));
  for (let i = 1; i <= n1; i++) {
    const y = -h / 2 + ((yTop + h / 2) * i) / n1;
    front.push(new THREE.Vector3(xAt(y) + wk[k++], y, zf));
  }
  const back: THREE.Vector3[] = [];
  for (let i = 0; i <= n1; i++) {
    const y = -h / 2 + ((yTop + h / 2) * i) / n1;
    back.push(new THREE.Vector3(xAt(y) + wk[k++], y, -zf));
  }
  return { front, back };
}

/** 円柱の表面を、(角度 th1, 高さ y1) から (th2, y2) へ斜めに走るひび */
export function surfaceCrack(R: number, th1: number, y1: number, th2: number, y2: number, amp: number, seed: number, n = 40): THREE.Vector3[] {
  const w = walk(n + 1, amp, seed);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const a = th1 + (th2 - th1) * f + w[i] / R;
    pts.push(new THREE.Vector3((R + 0.004) * Math.cos(a), y1 + (y2 - y1) * f, (R + 0.004) * Math.sin(a)));
  }
  return pts;
}

/**
 * ひびの組。同じ道筋の管を太さ 3 段で作っておき、現れ方(0〜1)と開き(0〜1)で見せる。
 * 現れる: 管を根元から描く。開く: 太い管に替える(ひびの幅が広がる)
 */
export class CrackSet {
  group = new THREE.Group();
  private lv: THREE.Mesh[][] = [];
  constructor(paths: THREE.Vector3[][], color = '#1f2a44', radii = [0.006, 0.011, 0.018]) {
    for (const r of radii) {
      const ms = paths.map((p) => crackTube(p, r, color));
      ms.forEach((m) => this.group.add(m));
      this.lv.push(ms);
    }
  }
  set(appear: number, open: number) {
    const k = open < 0.33 ? 0 : open < 0.75 ? 1 : 2;
    this.lv.forEach((ms, i) => ms.forEach((m) => (i === k ? drawTube(m, appear) : (m.visible = false))));
  }
}

/** ひびの管(濃い色、光らない) */
export function crackTube(pts: THREE.Vector3[], r = 0.009, color = '#1f2a44') {
  const m = tube(pts, r, color, 0);
  (m.material as THREE.MeshStandardMaterial).roughness = 1;
  return m;
}

/** ひびを進める(0〜1) */
export const growCrack = drawTube;

/** 骨材の粒が見えるコンクリートの模様(キャンバスの絵) */
export function concreteTexture(seed = 7) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#cfc8ba';
  g.fillRect(0, 0, 256, 256);
  const r = rng(seed);
  for (let i = 0; i < 520; i++) {
    const x = r() * 256;
    const y = r() * 256;
    const s = 1 + r() * 5;
    const c = 120 + Math.floor(r() * 70);
    g.fillStyle = `rgb(${c},${c - 6},${c - 14})`;
    g.beginPath();
    g.ellipse(x, y, s, s * (0.6 + r() * 0.4), r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // 小さな気泡
  for (let i = 0; i < 160; i++) {
    g.fillStyle = 'rgba(90,85,78,0.55)';
    g.beginPath();
    g.arc(r() * 256, r() * 256, 0.6 + r() * 1.2, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** 土の粒の模様(砂と小石) */
export function soilTexture(seed = 11) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#b08a5a';
  g.fillRect(0, 0, 256, 256);
  const r = rng(seed);
  for (let i = 0; i < 2600; i++) {
    const c = r();
    g.fillStyle = c < 0.4 ? '#8a6a42' : c < 0.75 ? '#c9a576' : c < 0.92 ? '#6f5534' : '#e2c9a0';
    const s = 0.6 + r() * 1.8;
    g.fillRect(r() * 256, r() * 256, s, s);
  }
  for (let i = 0; i < 40; i++) {
    g.fillStyle = r() < 0.5 ? '#7d7466' : '#9a9184';
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 2 + r() * 4, 1.5 + r() * 3, r() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
