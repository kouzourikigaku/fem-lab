import * as THREE from 'three';
import { flowLines, meshPlate, solvePlate } from '../physics/plate2d.ts';
import type { PlateMesh, PlateResult } from '../physics/plate2d.ts';
import { ShowBase, aimArrow, arrow, placeArrow, ramp, setArrow, smooth, tube } from './kit.ts';
import { C, fade, retag, tag } from './parts.ts';

/**
 * 映像1「FEM の考え方」。
 *  0 なぜ FEM か(穴あき板)→ 1 細かく切る → 2 要素 = バネ(段付きの棒)→ 3 つなぐ = 足し合わせる(K の表)
 *  → 4 支えて解く → 5 変位 → ひずみ → 応力 → 6 板に戻る → 7 線形の約束 → 8 実験室
 * 板の色・変形・倍率は plate2d.ts で実際に解いた値(変形の大きさだけ誇張)。棒の例は k = 3:2:1 の手計算と同じ。
 */

/** 要素①②③の色(紫の濃淡。注目の色の仲間) */
export const EC = ['#4c1d95', '#7c3aed', '#c084fc'];

// ───────────────────────── 板(穴あき) ─────────────────────────

/** 板の中心の高さと厚み(絵の単位。板の幅 = 2) */
export const PY = 0.55;
export const T = 0.1;
/** 応力 σx/σ の色の物差し(この値で色がいちばん濃い手前) */
const REF = 3.6;
/** 動いた量の色(紫) */
const MOVE_C = new THREE.Color('#6d28d9');

/** 応力の比 → 色(引張 = オレンジの濃淡、圧縮 = 青の濃淡) */
const NEUTRAL = new THREE.Color('#c3ccd9');
const T1 = new THREE.Color('#fdba74');
const T2 = new THREE.Color('#ea580c');
const T3 = new THREE.Color('#9a3412');
const B1 = new THREE.Color('#93c5fd');
const B2 = new THREE.Color('#1d4ed8');
const TMP = new THREE.Color();
const STEEL = new THREE.Color('#aeb9ca');
function stressColor(s: number, out: THREE.Color) {
  const a = Math.min(1, Math.abs(s));
  if (s >= 0) {
    if (a < 0.35) out.copy(NEUTRAL).lerp(T1, a / 0.35);
    else if (a < 0.7) out.copy(T1).lerp(T2, (a - 0.35) / 0.35);
    else out.copy(T2).lerp(T3, (a - 0.7) / 0.3);
  } else {
    if (a < 0.35) out.copy(NEUTRAL).lerp(B1, a / 0.35);
    else out.copy(B1).lerp(B2, Math.min(1, (a - 0.35) / 0.4));
  }
  return out;
}

export interface PlateState {
  /** 変形の倍率(0 = 元の形、1 = 既定の誇張) */
  def: number;
  /** 荷重の大きさ(左右に引く、上下に引く) */
  lx: number;
  ly: number;
  /** 色の濃さ(0 = 鋼の地色) */
  color: number;
  /** 要素の線・節点の見え方と、左から現れる割合 */
  lines: number;
  linesReveal: number;
  nodes: number;
  nodesReveal: number;
  /** 色の意味: 応力(既定)/ 動いた量(紫の濃淡。値は 0〜REF) */
  move?: boolean;
}

/** 穴あき板(4分の1 を解いて、映して全体を描く) */
export class PlateView {
  group = new THREE.Group();
  mesh!: PlateMesh;
  rx!: PlateResult;
  ry!: PlateResult;
  N = 0;
  fx = new Float64Array(0);
  fy = new Float64Array(0);
  src = new Int32Array(0);
  sgx = new Int8Array(0);
  sgy = new Int8Array(0);
  quads: number[] = [];
  /** 1 あたりの引く力で、いちばん動く量(変形の誇張の基準) */
  umax = 1;
  private surf!: THREE.Mesh;
  private walls!: THREE.Mesh;
  private lines!: THREE.LineSegments;
  private nodes!: THREE.InstancedMesh;
  private bEdges: [number, number][] = [];
  private edges: [number, number][] = [];
  private nodeOrder: number[] = [];
  private lineMat = new THREE.LineBasicMaterial({ color: '#1f2a44', transparent: true, opacity: 0.5 });
  private nodeMat = new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.5, transparent: true });
  private wx = new Float64Array(0);
  private wz = new Float64Array(0);
  st: PlateState = { def: 0, lx: 1, ly: 0, color: 0, lines: 0, linesReveal: 1, nodes: 0, nodesReveal: 1 };

  build(m: number, d: number) {
    this.group.clear();
    for (const o of [this.surf, this.walls, this.lines]) {
      if (o) o.geometry.dispose();
    }
    this.nodes?.dispose();
    const me = meshPlate(m, d);
    this.mesh = me;
    this.rx = solvePlate(me, 'x');
    this.ry = solvePlate(me, 'y');
    let um = 0;
    for (let i = 0; i < me.nNodes; i++) um = Math.max(um, Math.abs(this.rx.ux[i]));
    this.umax = um;
    // 4分の1 → 全体。対称の線の上の節点は1つにまとめる
    const onX0 = new Set(me.fixX);
    const onY0 = new Set(me.fixY);
    const map = new Map<number, number>();
    const fx: number[] = [];
    const fy: number[] = [];
    const src: number[] = [];
    const sgx: number[] = [];
    const sgy: number[] = [];
    const quads: number[] = [];
    for (const [sx, sy] of [
      [1, 1],
      [-1, 1],
      [-1, -1],
      [1, -1],
    ]) {
      const idx = (v: number) => {
        const ex = onX0.has(v) ? 1 : sx;
        const ey = onY0.has(v) ? 1 : sy;
        const key = v * 4 + (ex > 0 ? 0 : 1) + (ey > 0 ? 0 : 2);
        let f = map.get(key);
        if (f === undefined) {
          f = fx.length;
          map.set(key, f);
          fx.push(ex * me.x[v]);
          fy.push(ey * me.y[v]);
          src.push(v);
          sgx.push(ex);
          sgy.push(ey);
        }
        return f;
      };
      for (let e = 0; e < me.nElems; e++) {
        const q = [0, 1, 2, 3].map((k) => idx(me.quads[e * 4 + k]));
        if (sx * sy < 0) q.reverse();
        quads.push(...q);
      }
    }
    this.N = fx.length;
    this.fx = Float64Array.from(fx);
    this.fy = Float64Array.from(fy);
    this.src = Int32Array.from(src);
    this.sgx = Int8Array.from(sgx);
    this.sgy = Int8Array.from(sgy);
    this.quads = quads;
    this.wx = new Float64Array(this.N);
    this.wz = new Float64Array(this.N);
    // 辺: 1回だけ使われる辺が外周(穴の縁を含む)
    const cnt = new Map<string, [number, number, number]>();
    for (let e = 0; e < quads.length; e += 4) {
      for (let k = 0; k < 4; k++) {
        const a = quads[e + k];
        const b = quads[e + ((k + 1) & 3)];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        const c = cnt.get(key);
        if (c) c[2]++;
        else cnt.set(key, [a, b, 1]);
      }
    }
    this.edges = [...cnt.values()].map(([a, b]) => [a, b] as [number, number]);
    this.bEdges = [...cnt.values()].filter((c) => c[2] === 1).map(([a, b]) => [a, b] as [number, number]);
    this.edges.sort((p, q) => this.fx[p[0]] + this.fx[p[1]] - this.fx[q[0]] - this.fx[q[1]]);
    this.nodeOrder = [...Array(this.N).keys()].sort((a, b) => this.fx[a] - this.fx[b]);
    // 面(上と下)
    const N = this.N;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
    const ix: number[] = [];
    for (let e = 0; e < quads.length; e += 4) {
      const [a, b, c, dd] = quads.slice(e, e + 4);
      ix.push(a, b, c, a, c, dd);
      ix.push(N + a, N + c, N + b, N + a, N + dd, N + c);
    }
    geo.setIndex(ix);
    this.surf = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.5 }));
    this.surf.frustumCulled = false;
    // 縁の面(厚みを見せる濃い色)
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.bEdges.length * 6 * 3), 3));
    this.walls = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: C.edge, metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }));
    this.walls.frustumCulled = false;
    // 要素の線(上の面と下の面)
    // 辺ごとに [上の面の線, 下の面の線] を並べる(左から順に描けるように)
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.edges.length * 4 * 3), 3));
    this.lines = new THREE.LineSegments(lg, this.lineMat);
    this.lines.frustumCulled = false;
    // 節点
    this.nodes = new THREE.InstancedMesh(new THREE.SphereGeometry(0.02, 10, 8), this.nodeMat, N);
    this.nodes.frustumCulled = false;
    this.group.add(this.surf, this.walls, this.lines, this.nodes);
    this.apply();
  }

  /** 引く前の網目(上の面の高さ、点線)。動かない基準として重ねる */
  ghostLines(mat: THREE.LineDashedMaterial) {
    const y = PY + T / 2 + 0.006;
    const pts: number[] = [];
    for (const [a, b] of this.edges) pts.push(this.fx[a], y, -this.fy[a], this.fx[b], y, -this.fy[b]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    const l = new THREE.LineSegments(g, mat);
    l.computeLineDistances();
    l.frustumCulled = false;
    return l;
  }

  /** 変形後の位置(絵の座標)。x は右、z は手前(板の y は奥向き) */
  worldX(i: number) {
    return this.wx[i];
  }
  worldZ(i: number) {
    return this.wz[i];
  }
  /** 変形の誇張(1 あたりの引く力で、いちばん動く所が 0.16 動く) */
  get k() {
    return (0.16 / this.umax) * this.st.def;
  }
  /** 節点の σx(引く力の和で) */
  sxAt(i: number) {
    const v = this.src[i];
    return this.st.lx * this.rx.sx[v] + this.st.ly * this.ry.sx[v];
  }

  apply() {
    const st = this.st;
    const N = this.N;
    const k = this.k;
    for (let i = 0; i < N; i++) {
      const v = this.src[i];
      const ux = this.sgx[i] * (st.lx * this.rx.ux[v] + st.ly * this.ry.ux[v]);
      const uy = this.sgy[i] * (st.lx * this.rx.uy[v] + st.ly * this.ry.uy[v]);
      this.wx[i] = this.fx[i] + ux * k;
      this.wz[i] = -(this.fy[i] + uy * k);
    }
    const pos = this.surf.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.surf.geometry.attributes.color as THREE.BufferAttribute;
    const pa = pos.array as Float32Array;
    const ca = col.array as Float32Array;
    for (let i = 0; i < N; i++) {
      const s = this.sxAt(i) / REF;
      if (st.move) TMP.copy(NEUTRAL).lerp(MOVE_C, Math.max(0, Math.min(1, s)));
      else stressColor(s, TMP);
      TMP.lerp(STEEL, 1 - st.color);
      for (const [o, y] of [
        [i, PY + T / 2],
        [N + i, PY - T / 2],
      ]) {
        pa[o * 3] = this.wx[i];
        pa[o * 3 + 1] = y;
        pa[o * 3 + 2] = this.wz[i];
        ca[o * 3] = TMP.r;
        ca[o * 3 + 1] = TMP.g;
        ca[o * 3 + 2] = TMP.b;
      }
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.surf.geometry.computeVertexNormals();
    const wp = this.walls.geometry.attributes.position as THREE.BufferAttribute;
    const wa = wp.array as Float32Array;
    let o = 0;
    const put = (i: number, y: number) => {
      wa[o++] = this.wx[i];
      wa[o++] = y;
      wa[o++] = this.wz[i];
    };
    for (const [a, b] of this.bEdges) {
      put(a, PY + T / 2);
      put(b, PY + T / 2);
      put(b, PY - T / 2);
      put(a, PY + T / 2);
      put(b, PY - T / 2);
      put(a, PY - T / 2);
    }
    wp.needsUpdate = true;
    this.walls.geometry.computeVertexNormals();
    // 線
    this.lines.visible = st.lines > 0.01;
    this.lineMat.opacity = 0.55 * st.lines;
    if (this.lines.visible) {
      const lp = this.lines.geometry.attributes.position as THREE.BufferAttribute;
      const la = lp.array as Float32Array;
      let p = 0;
      for (const [a, b] of this.edges) {
        for (const y of [PY + T / 2 + 0.003, PY - T / 2 - 0.003]) {
          for (const i of [a, b]) {
            la[p++] = this.wx[i];
            la[p++] = y;
            la[p++] = this.wz[i];
          }
        }
      }
      lp.needsUpdate = true;
      const n = Math.floor(this.edges.length * Math.max(0, Math.min(1, st.linesReveal)));
      this.lines.geometry.setDrawRange(0, n * 4);
    }
    // 節点
    this.nodes.visible = st.nodes > 0.01;
    this.nodeMat.opacity = st.nodes;
    if (this.nodes.visible) {
      const n = Math.floor(N * Math.max(0, Math.min(1, st.nodesReveal)));
      const m4 = new THREE.Matrix4();
      for (let j = 0; j < n; j++) {
        const i = this.nodeOrder[j];
        m4.makeTranslation(this.wx[i], PY + T / 2 + 0.02, this.wz[i]);
        this.nodes.setMatrixAt(j, m4);
      }
      this.nodes.count = n;
      this.nodes.instanceMatrix.needsUpdate = true;
    }
  }

  /** 全体の K の、0 でない所の模様(節点を左から順に並べた番号で)を描いた画像 */
  sparsity(px = 512): HTMLCanvasElement {
    const cv = document.createElement('canvas');
    cv.width = cv.height = px;
    const g = cv.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, px, px);
    const rank = new Int32Array(this.N);
    this.nodeOrder.forEach((i, r) => (rank[i] = r));
    const n = this.N * 2;
    const s = px / n;
    g.strokeStyle = '#1f2a44';
    g.lineWidth = 6;
    g.strokeRect(3, 3, px - 6, px - 6);
    g.fillStyle = '#4c1d95';
    for (let e = 0; e < this.quads.length; e += 4) {
      for (let a = 0; a < 4; a++)
        for (let b = 0; b < 4; b++) {
          const r = rank[this.quads[e + a]] * 2;
          const c = rank[this.quads[e + b]] * 2;
          g.fillRect(c * s, r * s, Math.max(2.5, 2 * s), Math.max(2.5, 2 * s));
        }
    }
    return cv;
  }
}

/** 断面の応力の柱(穴を通る断面 x = 0 と、穴から離れた断面) */
export class SectionBars {
  group = new THREE.Group();
  /** 穴を通る断面の柱(高さは 1 あたり HS) */
  hole = new THREE.Group();
  /** 穴から離れた断面: 手計算の平均(どこも 1) */
  avg = new THREE.Group();
  peakTag = tag('', C.tens, 0.7);
  avgTag = tag('手計算: 力 ÷ 面積 = 平均', C.load, 0.6);
  static HS = 0.3;
  private peak = 1;

  constructor() {
    this.group.add(this.hole, this.avg, this.peakTag, this.avgTag);
  }

  build(pv: PlateView, avgX = -1.75) {
    for (const g of [this.hole, this.avg]) {
      g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      g.clear();
    }
    const me = pv.mesh;
    const ids = me.fixX.slice().sort((i, j) => me.y[i] - me.y[j]);
    const ys = ids.map((i) => me.y[i]);
    const ss = ids.map((i) => pv.rx.sx[i]);
    const at = (y: number) => {
      let k = 0;
      while (k + 2 < ys.length && ys[k + 1] < y) k++;
      const t = (y - ys[k]) / (ys[k + 1] - ys[k]);
      return ss[k] + (ss[k + 1] - ss[k]) * Math.max(0, Math.min(1, t));
    };
    this.peak = ss[0];
    const mat = new THREE.MeshStandardMaterial({ color: C.tens, emissive: C.tens, emissiveIntensity: 0.35, roughness: 0.5 });
    const n = 12;
    const pts: THREE.Vector3[] = [];
    const ptsN: THREE.Vector3[] = [];
    for (let k = 0; k <= n; k++) {
      const y = me.a + ((me.H - me.a) * k) / n;
      const v = at(y);
      for (const sg of [1, -1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, v, 0.035), mat);
        b.position.set(0, v / 2, -sg * y);
        this.hole.add(b);
      }
      pts.push(new THREE.Vector3(0, v, -y));
      ptsN.push(new THREE.Vector3(0, v, y));
    }
    this.hole.add(tube(pts, 0.02, C.tens, 0.6), tube(ptsN, 0.02, C.tens, 0.6));
    const matA = new THREE.MeshStandardMaterial({ color: '#fb923c', emissive: '#fb923c', emissiveIntensity: 0.3, roughness: 0.5 });
    for (let k = 0; k <= 12; k++) {
      const y = -me.H + (2 * me.H * k) / 12;
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1, 0.035), matA);
      b.position.set(avgX, 0.5, y);
      this.avg.add(b);
    }
    this.avg.add(
      tube(
        [new THREE.Vector3(avgX, 1, -me.H), new THREE.Vector3(avgX, 1, 0), new THREE.Vector3(avgX, 1, me.H)],
        0.02,
        '#fb923c',
        0.5,
      ),
    );
    this.avgX = avgX;
  }
  private avgX = -1.75;

  /** hole・avg: 柱の高さの倍率(0 で見えない)。load: 引く力の大きさ */
  update(hole: number, avg: number, load: number, pv: PlateView, peakText?: string) {
    const y0 = PY + T / 2;
    const HS = SectionBars.HS;
    this.hole.visible = hole > 0.01;
    this.hole.position.set(0, y0, 0);
    this.hole.scale.set(1, Math.max(1e-3, hole * load * HS), 1);
    this.avg.visible = avg > 0.01;
    this.avg.position.y = y0;
    this.avg.scale.set(1, Math.max(1e-3, avg * load * HS), 1);
    this.peakTag.visible = hole > 0.6 && !!peakText;
    if (peakText) retag(this.peakTag, peakText, C.tens, 0.7);
    this.peakTag.position.set(0.15, y0 + this.peak * hole * load * HS + 0.22, -pv.mesh.a - 0.05);
    this.avgTag.visible = avg > 0.6;
    this.avgTag.position.set(this.avgX, y0 + avg * load * HS + 0.2, -pv.mesh.H - 0.1);
  }
}

// ───────────────────────── 段付きの棒(要素 = バネ) ─────────────────────────

/** 棒の節点の位置(x)、要素の太さ(断面積の比)、棒の高さ */
const NX = [-2.4, -0.8, 0.8, 2.4];
const AREA = [3, 2, 1];
const BY = 2.35;
/** 変位(P/k₀ を 1 として): 手計算と同じ。u = (0, 1/3, 5/6, 11/6) */
export const U = [0, 1 / 3, 5 / 6, 11 / 6];
/** 変位の誇張: 先端が 0.9 動く */
const UK = 0.9 / U[3];


export function springGeometry(turns = 8, wire = 0.085): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const n = turns * 32;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const a = u * turns * Math.PI * 2;
    // 両端は軸の上へ寄せる(節点の玉につながるように)
    const r = Math.min(1, u * 14, (1 - u) * 14);
    pts.push(new THREE.Vector3(Math.cos(a) * 0.5 * r, u, Math.sin(a) * 0.5 * r));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, wire, 8);
}

/** 縦に積む箱(K の表のマス目に置く1枚) */
interface Tile {
  mesh: THREE.Mesh;
  e: number;
  r: number;
  c: number;
  v: number;
  /** 同じマスで先に積まれた高さ(正の値だけ積む) */
  below: number;
}

class BarModel {
  group = new THREE.Group();
  wall: THREE.Mesh;
  boxes: THREE.Mesh[] = [];
  boxMats: THREE.MeshStandardMaterial[] = [];
  springs: THREE.Mesh[] = [];
  nodes: THREE.Mesh[] = [];
  nodeTags: THREE.Sprite[] = [];
  elTags: THREE.Sprite[] = [];
  kTags: THREE.Sprite[] = [];
  cuts: THREE.Mesh[] = [];
  tip = arrow(C.load);
  react = arrow(C.react);
  tipTag = tag('引く力 P', C.load, 0.6);
  reactTag = tag('反力 R', C.react, 0.6);
  /** 要素③ を伸ばして見せるときの、両端で引き戻す力 */
  backL = arrow(C.back);
  backR = arrow(C.back);
  backTag = tag('戻す力 = k × 伸び', C.back, 0.58);
  stretchDim = new THREE.Group();
  stretchTag = tag('伸び', C.mark, 0.55);
  /** 変位の寸法(節点ごと) */
  uDims: THREE.Group[] = [];
  uTags: THREE.Sprite[] = [];
  /** 要素の伸びの寸法 */
  eDims: THREE.Group[] = [];
  eTags: THREE.Sprite[] = [];
  /** 応力の柱 */
  sBars: THREE.Mesh[] = [];
  sTags: THREE.Sprite[] = [];
  /** 節点を押さえる金具と、節点に要る力の矢印(K の列を作る実験) */
  clamps: THREE.Mesh[] = [];
  fArrows: THREE.Group[] = [];
  fTags: THREE.Sprite[] = [];
  clampTag = tag('押さえる', C.react, 0.75);
  /** バネの中を伝わる力(どのバネも同じ P)。要素ごとに両端の青い矢印 */
  tArrows: THREE.Group[] = [];
  tTags: THREE.Sprite[] = [];
  /** 節点の変位を、要素の伸びの積み重ねで見せる帯(節点1 に1本、節点2 に2本、節点3 に3本) */
  segs: THREE.Mesh[][] = [];
  segTags: THREE.Sprite[] = [];
  /** 札を持ち上げる量(応力の柱と重ならないように) */
  tagLift = 0;

  constructor() {
    this.wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 1.1), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.55 }));
    this.wall.position.set(NX[0] - 0.15, BY, 0);
    this.group.add(this.wall);
    const sg = springGeometry();
    for (let e = 0; e < 3; e++) {
      const side = 0.3 * Math.sqrt(AREA[e]);
      const m = new THREE.MeshStandardMaterial({ color: '#aeb9ca', metalness: 0.55, roughness: 0.35, transparent: true });
      const b = new THREE.Mesh(new THREE.BoxGeometry(1, side, side), m);
      this.boxes.push(b);
      this.boxMats.push(m);
      const s = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ color: EC[e], emissive: EC[e], emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.4, transparent: true }));
      s.rotation.z = -Math.PI / 2;
      this.springs.push(s);
      const et = tag(['①', '②', '③'][e], EC[e], 0.85);
      this.elTags.push(et);
      const kt = tag(`k = ${AREA[e]}`, EC[e], 0.85);
      this.kTags.push(kt);
      this.group.add(b, s, et, kt);
    }
    for (let i = 0; i < 4; i++) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.35, roughness: 0.3, transparent: true }));
      this.nodes.push(n);
      const t = tag(`節点${i}`, C.mark, 0.72);
      this.nodeTags.push(t);
      const c = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 48), new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, toneMapped: false }));
      c.rotation.y = Math.PI / 2;
      this.cuts.push(c);
      this.group.add(n, t, c);
      // 変位の寸法(紫): 元の位置からの矢印
      const d = this.dim(C.mark);
      this.uDims.push(d);
      const ut = tag('', C.mark, 0.55);
      this.uTags.push(ut);
      this.group.add(d, ut);
    }
    for (let e = 0; e < 3; e++) {
      const d = this.dim(EC[e]);
      this.eDims.push(d);
      const t = tag('', EC[e], 0.52);
      this.eTags.push(t);
      const sb = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.1), new THREE.MeshStandardMaterial({ color: C.tens, emissive: C.tens, emissiveIntensity: 0.35, roughness: 0.5, transparent: true }));
      this.sBars.push(sb);
      const st = tag('', C.tens, 0.6);
      this.sTags.push(st);
      this.group.add(d, t, sb, st);
    }
    this.tip.scale.set(1.3, 1, 1.3);
    this.react.scale.set(1.3, 1, 1.3);
    this.group.add(this.tip, this.react, this.tipTag, this.reactTag, this.backL, this.backR, this.backTag);
    this.stretchDim = this.dim(C.mark);
    this.group.add(this.stretchDim, this.stretchTag);
    const cm = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.4, roughness: 0.5, transparent: true });
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.62), cm);
      this.clamps.push(c);
      const a = arrow(C.load);
      a.scale.set(1.2, 1, 1.2);
      this.fArrows.push(a);
      const t = tag('', C.load, 0.6);
      this.fTags.push(t);
      this.group.add(c, a, t);
    }
    this.group.add(this.clampTag);
    for (let e = 0; e < 3; e++) {
      for (let k = 0; k < 2; k++) {
        const a = arrow(C.back);
        a.scale.set(1.1, 1, 1.1);
        this.tArrows.push(a);
        this.group.add(a);
      }
      const t = tag('力 P', C.back, 0.7);
      this.tTags.push(t);
      this.group.add(t);
    }
    for (let i = 0; i < 4; i++) {
      const row: THREE.Mesh[] = [];
      for (let e = 0; e < i; e++) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: EC[e], toneMapped: false, transparent: true }));
        row.push(m);
        this.group.add(m);
      }
      this.segs.push(row);
      const t = tag('', C.mark, 0.62);
      this.segTags.push(t);
      this.group.add(t);
    }
  }

  /** 節点 i の変位を、要素の伸びの帯の積み重ねで置く。del: 各要素の伸び(絵の単位) */
  stack(x: number[], del: number[], a: number, y: number, text: (i: number) => string) {
    for (let i = 1; i < 4; i++) {
      let x0 = NX[i];
      this.segs[i].forEach((m, e) => {
        m.scale.x = Math.max(0.001, del[e] - 0.01);
        m.position.set(x0 + del[e] / 2, y, 0);
        fade(m, a);
        x0 += del[e];
      });
      const t = this.segTags[i];
      retag(t, text(i), C.mark, 0.62);
      t.visible = a > 0.6;
      t.position.set((NX[i] + x[i]) / 2 + (i === 3 ? 0.35 : 0), y - (i % 2 === 0 ? 0.6 : 0.32), 0);
    }
  }

  /**
   * 節点ごとに、押さえる金具と、要る力の矢印を置く。
   * x: 節点の位置、held: 押さえる節点か、f: 要る力(k₀ を 1)、a: 見え方
   */
  forces(x: number[], held: boolean[], f: number[], a: number, label?: (i: number) => string) {
    for (let i = 0; i < 4; i++) {
      const c = this.clamps[i];
      c.position.set(x[i], BY, 0);
      fade(c, held[i] ? a : 0);
      // 矢印は棒の下に、節点から力の向きへ
      const ar = this.fArrows[i];
      const len = f[i] * 0.14 * a;
      const yA = BY - 0.5;
      ar.rotation.set(0, 0, 0);
      placeArrow(ar, x[i] + Math.sign(f[i]) * 0.04, yA, 0.0, len, 0);
      ar.visible = Math.abs(f[i]) > 0.01 && a > 0.05;
      const t = this.fTags[i];
      const txt = label ? label(i) : f[i] > 0 ? `+${f[i]}` : `${f[i]}`;
      retag(t, txt, C.load, 1.0);
      t.visible = ar.visible && a > 0.6;
      t.position.set(x[i] + Math.sign(f[i]) * (0.04 + Math.abs(len) / 2), yA - (held[i] ? 0.32 : 0.62), 0);
    }
    const first = held.indexOf(true);
    this.clampTag.visible = first >= 0 && a > 0.6;
    if (first >= 0) this.clampTag.position.set(x[first], BY + 0.62, 0);
  }

  /** 寸法の線(両端に小さな縦線)。setDim で置く */
  dim(color: string): THREE.Group {
    const g = new THREE.Group();
    const m = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.03), m);
    bar.name = 'bar';
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.03), m);
    a.name = 'a';
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.03), m);
    b.name = 'b';
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 12), m);
    head.name = 'head';
    head.rotation.z = -Math.PI / 2;
    g.add(bar, a, b, head);
    return g;
  }
  setDim(g: THREE.Group, x0: number, x1: number, y: number, z = 0, alpha = 1, withHead = true) {
    const len = x1 - x0;
    g.visible = alpha > 0.01 && Math.abs(len) > 0.01;
    if (!g.visible) return;
    const bar = g.getObjectByName('bar')!;
    bar.scale.x = Math.abs(len);
    bar.position.set((x0 + x1) / 2, y, z);
    g.getObjectByName('a')!.position.set(x0, y, z);
    g.getObjectByName('b')!.position.set(x1, y, z);
    const head = g.getObjectByName('head')!;
    head.visible = withHead;
    head.position.set(x1 - 0.08 * Math.sign(len), y, z);
    head.rotation.z = len > 0 ? -Math.PI / 2 : Math.PI / 2;
    fade(g, alpha);
  }

  /**
   * 棒の形を置く。
   * u: 各節点の変位(絵の単位)、shift: 全体のずれ(支えがないときの動き)、
   * box/spring: 箱(鋼の棒)とバネの見え方、stressMix: 箱の応力の色の濃さ
   */
  pose(o: { u: number[]; shift?: number; box: number; spring: number; nodes: number; stress?: number[]; stressMix?: number; hiE?: number; ext?: { e: number; dy: number; dz: number; extra: number } }) {
    const sh = o.shift ?? 0;
    const x = NX.map((v, i) => v + o.u[i] + sh);
    for (let e = 0; e < 3; e++) {
      const len = x[e + 1] - x[e];
      const b = this.boxes[e];
      b.scale.x = len;
      b.position.set((x[e] + x[e + 1]) / 2, BY, 0);
      fade(b, o.box);
      stressColor(o.stress?.[e] ?? 0, TMP);
      this.boxMats[e].color.copy(STEEL).lerp(TMP, o.stressMix ?? 0);
      const s = this.springs[e];
      const ex = o.ext && o.ext.e === e ? o.ext : null;
      s.position.set(x[e], BY + (ex ? ex.dy : 0), ex ? ex.dz : 0);
      const r = 0.3 * Math.sqrt(AREA[e]) * 1.15;
      const dim = o.hiE === undefined || o.hiE === e ? 1 : 0.25;
      s.scale.set(r, len + (ex ? ex.extra : 0), r);
      fade(s, o.spring * dim);
      this.elTags[e].position.set((x[e] + x[e + 1]) / 2, BY + 1.05 + this.tagLift, 0);
      this.kTags[e].position.set((x[e] + x[e + 1]) / 2, BY + 0.68 + this.tagLift, 0);
    }
    for (let i = 0; i < 4; i++) {
      this.nodes[i].position.set(x[i], BY, 0);
      fade(this.nodes[i], o.nodes);
      this.nodeTags[i].position.set(x[i], BY + 0.42, 0.35);
    }
    return x;
  }
}

/** バネ1本(K の 2×2 の表を作る実験)。両端の節点 a・b */
class OneSpring {
  group = new THREE.Group();
  spring: THREE.Mesh;
  nodes: THREE.Mesh[] = [];
  names: THREE.Sprite[] = [];
  clamps: THREE.Mesh[] = [];
  arrows = [arrow(C.load), arrow(C.load)];
  ftags = [tag('', C.load, 0.62), tag('', C.load, 0.62)];
  dims: THREE.Group[] = [];
  dimTags = [tag('1', C.mark, 0.6), tag('1', C.mark, 0.6)];
  clampTag = tag('押さえる', C.react, 0.55);
  kTag = tag('硬さ k', EC[1], 0.62);
  static XA = -1.0;
  static XB = 1.0;
  constructor(dim: (c: string) => THREE.Group) {
    this.spring = new THREE.Mesh(springGeometry(7, 0.05), new THREE.MeshStandardMaterial({ color: EC[1], emissive: EC[1], emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.4 }));
    this.spring.rotation.z = -Math.PI / 2;
    this.group.add(this.spring, this.clampTag, this.kTag);
    const cm = new THREE.MeshStandardMaterial({ color: '#64748b', metalness: 0.4, roughness: 0.5, transparent: true });
    for (let i = 0; i < 2; i++) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.3, roughness: 0.3 }));
      this.nodes.push(n);
      const nm = tag(i === 0 ? '節点 a' : '節点 b', C.mark, 0.6);
      this.names.push(nm);
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.66, 0.66), cm);
      this.clamps.push(c);
      this.arrows[i].scale.set(1.3, 1, 1.3);
      const d = dim(C.mark);
      this.dims.push(d);
      this.group.add(n, nm, c, this.arrows[i], this.ftags[i], d, this.dimTags[i]);
    }
  }
}

/** K の表(4×4 のマス目)。正の値は上へ、負の値は下へ積む箱 */
class MatrixGrid {
  group = new THREE.Group();
  tiles: Tile[] = [];
  vals: THREE.Sprite[][] = [];
  heads: THREE.Sprite[] = [];
  cross: THREE.Mesh[] = [];
  panel: THREE.Mesh;
  title = tag('全体の剛性 K', C.mark, 0.7);
  static Y = 0.95;
  static CELL = 0.64;
  static HS = 0.17;
  static Z0 = 0.95;

  constructor() {
    const CELL = MatrixGrid.CELL;
    this.panel = new THREE.Mesh(
      new THREE.BoxGeometry(CELL * 4 + 0.16, 0.03, CELL * 4 + 0.16),
      new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, roughness: 0.2, metalness: 0.1 }),
    );
    this.panel.position.set(0, MatrixGrid.Y, MatrixGrid.Z0 + 1.5 * CELL);
    this.group.add(this.panel);
    // マス目の線
    const lm = new THREE.LineBasicMaterial({ color: '#94a3b8' });
    for (let k = 0; k <= 4; k++) {
      const a = -2 * CELL + k * CELL;
      const z0 = MatrixGrid.Z0 - CELL / 2;
      for (const [p, q] of [
        [new THREE.Vector3(a, MatrixGrid.Y + 0.02, z0), new THREE.Vector3(a, MatrixGrid.Y + 0.02, z0 + 4 * CELL)],
        [new THREE.Vector3(-2 * CELL, MatrixGrid.Y + 0.02, z0 + k * CELL), new THREE.Vector3(2 * CELL, MatrixGrid.Y + 0.02, z0 + k * CELL)],
      ])
        this.group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([p, q]), lm));
    }
    // 列と行の見出し(節点の番号)
    for (let i = 0; i < 4; i++) {
      const c = tag(`${i}`, C.mark, 0.6);
      c.position.set(this.cx(i), MatrixGrid.Y + 0.1, MatrixGrid.Z0 - CELL * 0.95);
      const r = tag(`${i}`, C.mark, 0.6);
      r.position.set(-2 * CELL - 0.3, MatrixGrid.Y + 0.1, this.cz(i));
      this.heads.push(c, r);
      this.group.add(c, r);
    }
    this.title.position.set(0, MatrixGrid.Y + 0.1, MatrixGrid.Z0 - CELL * 1.6);
    this.group.add(this.title);
    // 要素ごとの4枚の箱
    const geo = new THREE.BoxGeometry(CELL * 0.82, 1, CELL * 0.82);
    for (let e = 0; e < 3; e++) {
      const k = AREA[e];
      for (const [r, c, v] of [
        [e, e, k],
        [e, e + 1, -k],
        [e + 1, e, -k],
        [e + 1, e + 1, k],
      ] as [number, number, number][]) {
        const mat = new THREE.MeshStandardMaterial({ color: EC[e], emissive: EC[e], emissiveIntensity: 0.25, roughness: 0.45, transparent: true });
        const mesh = new THREE.Mesh(geo, mat);
        this.group.add(mesh);
        const below = r === c && e > 0 && r === e ? AREA[e - 1] : 0;
        this.tiles.push({ mesh, e, r, c, v, below });
      }
    }
    // マスの値(K の数字)
    for (let r = 0; r < 4; r++) {
      this.vals[r] = [];
      for (let c = 0; c < 4; c++) {
        const s = tag('', '#1b2740', 0.6);
        this.vals[r][c] = s;
        this.group.add(s);
      }
    }
    // 支えの行と列(節点0)に敷く赤い帯
    for (let k = 0; k < 2; k++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(k === 0 ? CELL * 4 : CELL * 0.96, 0.012, k === 0 ? CELL * 0.96 : CELL * 4),
        new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false, transparent: true }),
      );
      m.position.set(k === 0 ? 0 : this.cx(0), MatrixGrid.Y + 0.025, k === 0 ? this.cz(0) : MatrixGrid.Z0 + 1.5 * CELL);
      this.cross.push(m);
      this.group.add(m);
    }
  }
  cx(c: number) {
    return (c - 1.5) * MatrixGrid.CELL;
  }
  cz(r: number) {
    return MatrixGrid.Z0 + r * MatrixGrid.CELL;
  }

  /**
   * landOf(t): 箱がマス目へ動く割合(0 = 出どころ、1 = マス目)。appearOf(t): 見え方。fromOf(t): 出どころ(絵の座標)。
   * dimSupport: 支えの行と列を薄くする割合(0〜1)。values[c]: 列 c の数字を出す割合
   */
  update(landOf: (t: Tile) => number, appearOf: (t: Tile) => number, fromOf: (t: Tile) => THREE.Vector3, dimSupport: number, values: number[]) {
    const HS = MatrixGrid.HS;
    for (const t of this.tiles) {
      const p = landOf(t);
      const h = Math.abs(t.v) * HS;
      const base = MatrixGrid.Y + (t.v > 0 ? t.below * HS + h / 2 : -h / 2);
      const tx = this.cx(t.c);
      const tz = this.cz(t.r);
      const f = this.group.worldToLocal(fromOf(t).clone());
      const q = smooth(p);
      const sc = 0.45 + 0.55 * q;
      t.mesh.position.set(f.x + (tx - f.x) * q, f.y + (base - f.y) * q + Math.sin(q * Math.PI) * 0.6, f.z + (tz - f.z) * q);
      t.mesh.scale.set(sc, Math.max(0.02, h * sc), sc);
      const supp = t.r === 0 || t.c === 0 ? 1 - 0.8 * dimSupport : 1;
      fade(t.mesh, appearOf(t) * supp);
    }
    // 数字
    const K = [
      [3, -3, 0, 0],
      [-3, 5, -2, 0],
      [0, -2, 3, -1],
      [0, 0, -1, 1],
    ];
    for (let r = 0; r < 4; r++)
      for (let c = 0; c < 4; c++) {
        const s = this.vals[r][c];
        const v = K[r][c];
        const txt = v === 0 ? '0' : `${v}`;
        retag(s, txt, v === 0 ? '#94a3b8' : '#1b2740', 0.6);
        const top = v > 0 ? MatrixGrid.Y + v * HS + 0.2 : MatrixGrid.Y + 0.16;
        s.position.set(this.cx(c), top, this.cz(r) + 0.08);
        const supp = r === 0 || c === 0 ? 1 - 0.75 * dimSupport : 1;
        fade(s, values[c] * supp);
      }
    for (const m of this.cross) fade(m, 0.45 * dimSupport);
  }
}

// ───────────────────────── 映像1 ─────────────────────────

export interface Lab1 {
  m: number;
  d: number;
  load: number;
}

/**
 * 力の通り道(第1主応力の向きをたどった線)を、板の上の細い帯で描く。
 * 4分の1 で求めた線を映して全体に。両端(引かれている所)から真ん中へ向けて現れる。
 */
class FlowRibbons {
  group = new THREE.Group();
  private lines: { x: number[]; y: number[]; ux: number[]; uy: number[]; sx: number; sy: number }[] = [];
  private meshes: THREE.Mesh[] = [];
  private mat = new THREE.MeshBasicMaterial({ color: '#1e3a8a', transparent: true, opacity: 0.9, toneMapped: false, side: THREE.DoubleSide });
  private key = '';
  build(pv: PlateView) {
    const key = `${pv.mesh.m},${pv.mesh.a}`;
    if (key === this.key) return;
    this.key = key;
    for (const m of this.meshes) m.geometry.dispose();
    this.group.clear();
    this.meshes = [];
    this.lines = [];
    const q = flowLines(pv.mesh, pv.rx, 6);
    for (const l of q) {
      // 点を間引く(3つに1つ)
      const pick = (a: number[]) => a.filter((_, i) => i % 3 === 0 || i === a.length - 1);
      const base = { x: pick(l.x), y: pick(l.y), ux: pick(l.ux), uy: pick(l.uy) };
      for (const [sx, sy] of [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ]) {
        this.lines.push({ ...base, sx, sy });
        const n = base.x.length;
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
        const ix: number[] = [];
        for (let i = 0; i < n - 1; i++) ix.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
        g.setIndex(ix);
        const m = new THREE.Mesh(g, this.mat);
        m.frustumCulled = false;
        this.meshes.push(m);
        this.group.add(m);
      }
    }
  }
  /** reveal: 0〜1 で両端から現れる。k: 変形の誇張。w: 帯の幅 */
  update(reveal: number, k: number, opacity = 0.9, w = 0.022) {
    this.group.visible = reveal > 0.001 && opacity > 0.01;
    if (!this.group.visible) return;
    this.mat.opacity = opacity;
    const y = PY + T / 2 + 0.008;
    this.lines.forEach((l, j) => {
      const n = l.x.length;
      const px = (i: number) => l.sx * (l.x[i] + l.ux[i] * k);
      const pz = (i: number) => -l.sy * (l.y[i] + l.uy[i] * k);
      const pos = this.meshes[j].geometry.attributes.position as THREE.BufferAttribute;
      const a = pos.array as Float32Array;
      for (let i = 0; i < n; i++) {
        const i0 = Math.max(0, i - 1);
        const i1 = Math.min(n - 1, i + 1);
        let tx = px(i1) - px(i0);
        let tz = pz(i1) - pz(i0);
        const tl = Math.hypot(tx, tz) || 1;
        tx /= tl;
        tz /= tl;
        const ox = -tz * w * 0.5;
        const oz = tx * w * 0.5;
        a.set([px(i) + ox, y, pz(i) + oz, px(i) - ox, y, pz(i) - oz], i * 6);
      }
      pos.needsUpdate = true;
      const m = Math.max(0, Math.floor((n - 1) * Math.min(1, reveal)));
      this.meshes[j].geometry.setDrawRange(0, m * 6);
    });
  }
}

export class Stage1Show extends ShowBase {
  plate = new PlateView();
  bars = new SectionBars();
  bar = new BarModel();
  grid = new MatrixGrid();
  one: OneSpring;
  /** 板を引く矢印(左右と上下) */
  private pullX: THREE.Group[] = [];
  private pullY: THREE.Group[] = [];
  private pullTag = tag('引く力', C.load, 0.45);
  /** 細かく切る場面で、1つの要素を取り出して見せる */
  private hiQuad: THREE.Mesh;
  private hiNodes: THREE.Mesh[] = [];
  private hiTag = tag('要素', C.mark, 0.17);
  private hiNodeTag = tag('節点', C.mark, 0.15);
  private hiEdges: THREE.LineSegments;
  /** 板の節点1つの2方向の動き */
  private dofX = arrow(C.mark);
  private dofY = arrow(C.mark);
  private dofTag = tag('横と縦の2方向', C.mark, 0.6);
  /** 力の通り道と、穴の縁の節点の動き(横と縦) */
  private flow = new FlowRibbons();
  private holeArrows: THREE.Group[] = [];
  private holeNodes: number[] = [];
  private flowTag = tag('力の通り道', '#1e3a8a', 0.5);
  private moveTag = tag('節点の動き(横と縦)', C.mark, 0.5);
  /** 棒の場面: 材料の限界(降伏)の線 */
  private limits: THREE.Mesh[] = [];
  private limitTag = tag('降伏 235 N/mm²', C.red, 0.55);
  /** 応力の柱の 0 の線(どのバネも同じ高さから測る) */
  private zeroLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: '#64748b', toneMapped: false }));
  /** 取り出したバネの両端と、左端を押さえる金具 */
  private exEnds = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.5 })));
  private exGrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: '#6f7d94', metalness: 0.4, roughness: 0.5 }));
  private exTag = tag('③ を取り出す', C.mark, 0.55);
  private gripTag = tag('押さえる', '#475569', 0.45);
  /** ① 入れるもの: 形・材料・支え・荷重の札 */
  private inTags = [0, 1, 2].map(() => tag('', C.mark, 0.72));
  private lenTag = tag('長さ 1 m ずつ', C.mark, 0.72);
  private matTag = tag('鋼: E = 205,000 N/mm²・降伏 235 N/mm²', '#334155', 0.72);
  private supTag = tag('支え: 左端は動かない', '#475569', 0.72);
  /** 板の場面: 斜めの動きと、その横・縦の分かれ */
  private diag = arrow(C.mark);
  private compX = arrow('#a78bfa');
  private compZ = arrow('#a78bfa');
  private compTags = [tag('横', '#7c3aed', 0.6), tag('縦', '#7c3aed', 0.6)];
  /** 寄って見る節点(穴の右上の近く)と、元の位置の輪 */
  private focusNode = 0;
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.013, 0.021, 28), new THREE.MeshBasicMaterial({ color: '#1f2a44', side: THREE.DoubleSide, toneMapped: false }));
  private origTag = tag('元の位置', '#1f2a44', 0.13);
  private nowTag = tag('動いた後', C.mark, 0.13);
  /** 引く前の網目(点線の灰色) */
  private ghost: THREE.LineSegments | null = null;
  private ghostMat = new THREE.LineDashedMaterial({ color: '#38bdf8', dashSize: 0.012, gapSize: 0.008, transparent: true, opacity: 0.9, toneMapped: false });
  private nowDot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 18, 14), new THREE.MeshStandardMaterial({ color: C.mark, emissive: C.mark, emissiveIntensity: 0.6 }));
  /** ④ の反復: いま動かしている節点の目印(棒は1つ、板は対称の4つ) */
  private relaxMarks = [0, 1, 2, 3].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.07, 18, 14), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.8 })));

  /** K の模様の板 */
  private kPanel: THREE.Mesh;
  private kTag = tag('', C.mark, 0.45);
  private outline: THREE.LineLoop[] = [];
  /** 重ねる式のカードの段階と、画面に出す値 */
  info = { phase: -1, peak: 0, elems: 0, nodes: 0, dof: 0, load: 1, iter: 0 };
  lab: Lab1 = { m: 8, d: 0.2, load: 1 };
  /**
   * 見せる場面の番号 → 中の場面の番号。映像(やさしい版)は [0, 1, 2, 6, 7, 8, 9]、
   * 補足「仕組みをくわしく」の図は [3, 4, 5](バネ1本の表・全体の表 K・支えて解く)
   */
  map: number[] | null = null;
  /** いまの中の場面の番号 */
  get inner() {
    return this.map ? (this.map[this.sceneIndex] ?? 0) : this.sceneIndex;
  }
  private labKey = '';

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.02);
    this.plate.build(8, 0.2);
    this.bars.build(this.plate);
    this.one = new OneSpring((c) => this.bar.dim(c));
    this.scene.add(this.plate.group, this.bars.group, this.bar.group, this.grid.group, this.one.group);
    for (let k = 0; k < 10; k++) {
      const a = arrow(C.load);
      a.scale.set(0.8, 1, 0.8);
      this.pullX.push(a);
      const b = arrow(C.load);
      b.scale.set(0.8, 1, 0.8);
      this.pullY.push(b);
      this.scene.add(a, b);
    }
    this.scene.add(this.pullTag);
    // 取り出す1つの要素
    const qg = new THREE.BufferGeometry();
    qg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    qg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hiQuad = new THREE.Mesh(qg, new THREE.MeshBasicMaterial({ color: C.mark, transparent: true, opacity: 0.35, side: THREE.DoubleSide, toneMapped: false }));
    this.hiQuad.frustumCulled = false;
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3));
    this.hiEdges = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: C.mark, toneMapped: false }));
    this.hiEdges.frustumCulled = false;
    this.scene.add(this.hiQuad, this.hiEdges, this.hiTag, this.hiNodeTag);
    for (let k = 0; k < 4; k++) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: C.mark, emissiveIntensity: 0.6 }));
      this.hiNodes.push(n);
      this.scene.add(n);
    }
    for (const a of [this.dofX, this.dofY]) a.scale.set(1.3, 1, 1.3);
    this.scene.add(this.dofX, this.dofY, this.dofTag);
    this.flow.build(this.plate);
    this.scene.add(this.flow.group, this.flowTag, this.moveTag);
    for (let k = 0; k < 8; k++) {
      const a = arrow(C.mark);
      a.scale.set(0.5, 1, 0.5);
      this.holeArrows.push(a);
      this.scene.add(a);
    }
    this.pickHoleNodes();
    this.buildGhost();
    for (let e = 0; e < 3; e++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 0.025, 0.025), new THREE.MeshBasicMaterial({ color: C.red, toneMapped: false }));
      this.limits.push(m);
      this.scene.add(m);
    }
    this.scene.add(this.limitTag, this.zeroLine, ...this.exEnds, this.exGrip, this.exTag, this.gripTag);
    for (const a of [this.diag, this.compX, this.compZ]) a.scale.set(0.5, 1, 0.5);
    this.scene.add(this.diag, this.compX, this.compZ, ...this.compTags);
    this.scene.add(...this.inTags, this.lenTag, this.matTag, this.supTag, ...this.relaxMarks, this.ring, this.origTag, this.nowTag, this.nowDot);
    this.ring.rotation.x = -Math.PI / 2;
    this.kPanel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }));
    this.kPanel.position.set(0.4, 1.95, -2.0);
    this.scene.add(this.kPanel, this.kTag);
    this.setKPanel();
    // 元の形の輪郭(足し合わせの場面で、変形の前の形を点線で)
    this.buildOutline();
    this.setScene(0);
  }

  private buildGhost() {
    if (this.ghost) {
      this.ghost.geometry.dispose();
      this.scene.remove(this.ghost);
    }
    this.ghost = this.plate.ghostLines(this.ghostMat);
    this.ghost.visible = false;
    this.scene.add(this.ghost);
  }

  /** 穴の縁の節点を、角度が等間隔になるよう 8 個選ぶ */
  private pickHoleNodes() {
    const pv = this.plate;
    const a = pv.mesh.a;
    this.holeNodes = [];
    for (let k = 0; k < 8; k++) {
      const th = (k / 8) * Math.PI * 2;
      let best = -1;
      let bd = 1e9;
      for (let i = 0; i < pv.N; i++) {
        const r = Math.hypot(pv.fx[i], pv.fy[i]);
        if (Math.abs(r - a) > 1e-6) continue;
        const d = Math.abs(Math.atan2(Math.sin(Math.atan2(pv.fy[i], pv.fx[i]) - th), Math.cos(Math.atan2(pv.fy[i], pv.fx[i]) - th)));
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      this.holeNodes.push(best);
    }
    const me = pv.mesh;
    void me;
    // 寄って見る節点: 穴の右上(要素が見分けられる、穴から少し離れた所)
    let fb = 0;
    let fd = 1e9;
    for (let i = 0; i < pv.N; i++) {
      const d = Math.hypot(pv.fx[i] - 0.25, pv.fy[i] - 0.4);
      if (d < fd) {
        fd = d;
        fb = i;
      }
    }
    this.focusNode = fb;
  }

  private setKPanel() {
    const tex = new THREE.CanvasTexture(this.plate.sparsity());
    tex.colorSpace = THREE.SRGBColorSpace;
    const m = this.kPanel.material as THREE.MeshBasicMaterial;
    m.map?.dispose();
    m.map = tex;
    m.needsUpdate = true;
    retag(this.kTag, `K: ${(this.plate.N * 2).toLocaleString()} × ${(this.plate.N * 2).toLocaleString()}`, C.mark, 0.45);
    this.kTag.position.set(0, 3.62, -2.3);
  }

  private buildOutline() {
    for (const o of this.outline) {
      o.geometry.dispose();
      this.scene.remove(o);
    }
    this.outline = [];
    const me = this.plate.mesh;
    const mat = new THREE.LineDashedMaterial({ color: '#334155', dashSize: 0.06, gapSize: 0.05, toneMapped: false });
    const y = PY + T / 2 + 0.01;
    const rect = [
      [-me.Lx, -me.H],
      [me.Lx, -me.H],
      [me.Lx, me.H],
      [-me.Lx, me.H],
    ].map(([x, yy]) => new THREE.Vector3(x, y, -yy));
    const circ: THREE.Vector3[] = [];
    for (let k = 0; k < 48; k++) circ.push(new THREE.Vector3(me.a * Math.cos((k / 48) * Math.PI * 2), y, me.a * Math.sin((k / 48) * Math.PI * 2)));
    for (const pts of [rect, circ]) {
      const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
      l.computeLineDistances();
      l.visible = false;
      this.outline.push(l);
      this.scene.add(l);
    }
  }

  protected onScene(i: number) {
    this.info.phase = -1;
    if ((this.map ? this.map[i] : i) === 9) this.labKey = '';
    else if (this.plate.mesh.m !== 8 || this.plate.mesh.a !== 0.2) this.rebuild(8, 0.2);
  }

  private rebuild(m: number, d: number) {
    this.plate.build(m, d);
    this.bars.build(this.plate);
    this.flow.build(this.plate);
    this.pickHoleNodes();
    this.buildGhost();
    this.setKPanel();
    this.buildOutline();
  }

  /** 板を引く矢印を置く */
  private pulls(lx: number, ly: number, def: number) {
    const me = this.plate.mesh;
    const y = PY;
    const k = (0.16 / this.plate.umax) * def;
    let ex = 0;
    let ey = 0;
    for (let i = 0; i < me.nNodes; i++) {
      ex = Math.max(ex, Math.abs(lx * this.plate.rx.ux[i] + ly * this.plate.ry.ux[i]));
      ey = Math.max(ey, Math.abs(lx * this.plate.rx.uy[i] + ly * this.plate.ry.uy[i]));
    }
    for (let j = 0; j < 5; j++) {
      const z = -me.H + 0.2 + ((2 * me.H - 0.4) * j) / 4;
      const L = 0.75 * lx;
      const xr = me.Lx + ex * k + 0.06;
      this.pullX[j].visible = lx > 0.02;
      this.pullX[j + 5].visible = lx > 0.02;
      if (lx > 0.02) {
        this.pullX[j].rotation.set(0, 0, 0);
        placeArrow(this.pullX[j], xr, y, z, L, 0);
        this.pullX[j].rotation.x = 0;
        placeArrow(this.pullX[j + 5], -xr, y, z, -L, 0);
      }
      const x = -me.Lx + 0.4 + ((2 * me.Lx - 0.8) * j) / 4;
      const zt = me.H + ey * k + 0.06;
      const Ly = 0.75 * ly;
      this.pullY[j].visible = ly > 0.02;
      this.pullY[j + 5].visible = ly > 0.02;
      if (ly > 0.02) {
        // z の向きの矢印: xy 面で置いてから x 軸まわりに回す
        this.pullY[j].position.set(x, y, -zt);
        this.pullY[j].rotation.set(-Math.PI / 2, 0, 0);
        setArrowLen(this.pullY[j], Ly);
        this.pullY[j + 5].position.set(x, y, zt);
        this.pullY[j + 5].rotation.set(Math.PI / 2, 0, 0);
        setArrowLen(this.pullY[j + 5], Ly);
      }
    }
    this.pullTag.visible = lx > 0.3;
    this.pullTag.position.set(me.Lx + 0.55, y + 0.45, -me.H - 0.1);
  }

  private hidePlateExtras() {
    for (const a of [...this.pullX, ...this.pullY]) a.visible = false;
    this.pullTag.visible = false;
    this.hiQuad.visible = false;
    this.hiEdges.visible = false;
    this.hiTag.visible = false;
    this.hiNodeTag.visible = false;
    for (const n of this.hiNodes) n.visible = false;
    this.dofX.visible = this.dofY.visible = this.dofTag.visible = false;
    this.kPanel.visible = this.kTag.visible = false;
    for (const o of this.outline) o.visible = false;
    this.bars.update(0, 0, 1, this.plate);
    this.flow.group.visible = false;
    for (const a of this.holeArrows) a.visible = false;
    this.flowTag.visible = this.moveTag.visible = false;
    for (const m of this.limits) m.visible = false;
    this.limitTag.visible = false;
    for (const m of this.relaxMarks) m.visible = false;
    this.ring.visible = this.origTag.visible = this.nowTag.visible = this.nowDot.visible = false;
    if (this.ghost) this.ghost.visible = false;
    this.zeroLine.visible = false;
    for (const o of [...this.exEnds, this.exGrip, this.exTag, this.gripTag, this.diag, this.compX, this.compZ, ...this.compTags, ...this.inTags, this.lenTag, this.matTag, this.supTag]) o.visible = false;
  }

  private hideBarExtras() {
    const b = this.bar;
    for (const o of [b.tip, b.react, b.tipTag, b.reactTag, b.backL, b.backR, b.backTag, b.stretchDim, b.stretchTag, b.wall, b.clampTag, ...b.uDims, ...b.uTags, ...b.eDims, ...b.eTags, ...b.sBars, ...b.sTags, ...b.cuts, ...b.kTags, ...b.elTags, ...b.nodeTags, ...b.clamps, ...b.fArrows, ...b.fTags, ...b.tArrows, ...b.tTags, ...b.segs.flat(), ...b.segTags]) {
      // 前の場面で薄くしたままの透明度を戻してから隠す(場面の途中で離れると 0 のまま残るため)
      fade(o, 1);
      o.visible = false;
    }
    for (const n of b.nodes) fade(n, 1);
    b.tagLift = 0;
  }

  protected tick() {
    const s = this.inner;
    const c = this.clock;
    // 中の場面 10 = ① 入れるもの、11 = ④ 一度に解く、12 = ② 切る(どれも棒)
    const plateScene = s <= 1 || (s >= 7 && s <= 9);
    this.plate.group.visible = plateScene;
    this.bars.group.visible = plateScene;
    this.bar.group.visible = !plateScene && s !== 3;
    this.one.group.visible = s === 3;
    this.hidePlateExtras();
    this.hideBarExtras();
    // ①・②・④ の場面では荷重・反力の札に数字を入れる。ほかの場面では元の文字に戻す
    if (s !== 10 && s !== 11 && s !== 12) {
      retag(this.bar.tipTag, '引く力 P', C.load, 0.6);
      retag(this.bar.reactTag, '反力 R', C.react, 0.6);
    }
    const narrow = this.aspect < 1.2;
    // 支えて解く場面の後半(なぜこの値か)は、表を消して棒を大きく
    this.layoutGrid(s === 4 || s === 5, narrow, s === 5 ? 1 - ramp(this.clock % 40, 17, 19) : 1);
    if (s === 0) this.tickWhy(this.cyc(30, c), narrow);
    else if (s === 10) this.tickInput(this.cyc(20, c), narrow);
    else if (s === 11) this.tickSolveSimple(this.cyc(24, c), narrow);
    else if (s === 12) this.tickCutBar(this.cyc(15, c), narrow);
    else if (s === 1) this.tickCut(this.cyc(22, c), narrow);
    else if (s === 2) this.tickSpring(this.cyc(22, c), narrow);
    else if (s === 3) this.tickOne(this.cyc(33, c), narrow);
    else if (s === 4) this.tickAssemble(this.cyc(36, c), narrow);
    else if (s === 5) this.tickSolve(this.cyc(40, c), narrow);
    else if (s === 6) this.tickStress(this.cyc(34, c), narrow);
    else if (s === 7) this.tickPlate(this.cyc(39, c), narrow);
    else if (s === 8) this.tickLinear(this.cyc(32, c), narrow);
    else this.tickLab(narrow);
    if (plateScene) this.plate.apply();
  }

  private setPlate(p: Partial<PlateState>) {
    Object.assign(this.plate.st, { def: 0, lx: 1, ly: 0, color: 0, lines: 0, linesReveal: 1, nodes: 0, nodesReveal: 1, move: false }, p);
  }

  /** 板の構図。カードを避けて少し右を見せる(cx を負へ) */
  private lookPlate(narrow: boolean, az = 8, el = 40, zoom = 1) {
    if (narrow) this.look(-0.4, 0.7, 3.1 * zoom, 2.1 * zoom, az, el);
    else this.look(-0.15, 0.75, 3.2 * zoom, 1.8 * zoom, az, el);
  }

  // 0 なぜ FEM か
  private tickWhy(t: number, narrow: boolean) {
    const pull = ramp(t, 0.5, 2.5);
    const col = ramp(t, 9, 11.5);
    this.setPlate({ lx: pull, color: col, def: 0 });
    this.pulls(pull, 0, 0);
    const avg = ramp(t, 4, 6) * (1 - ramp(t, 17.5, 19.5));
    const hole = ramp(t, 10, 13) * (1 - ramp(t, 17.5, 19.5));
    this.bars.update(hole, avg, 1, this.plate, `穴の縁: 約${this.plate.rx.peak.toFixed(1)}倍`);
    this.info.phase = t < 4 ? 0 : t < 9.5 ? 1 : t < 15 ? 2 : t < 19.5 ? 3 : t < 24.5 ? 4 : 5;
    this.info.peak = this.plate.rx.peak;
    this.caption =
      t < 4
        ? '穴のあいた鋼の板を、左右に引っ張る'
        : t < 9.5
          ? '手計算なら「力 ÷ 面積」。どこも平均の値になるはず'
          : t < 15
            ? '実際は、穴の縁に力が集まる。平均の約3倍'
            : t < 19.5
              ? '形が複雑だと、手計算では分からない'
              : t < 24.5
                ? 'FEM で知りたいのは「どこが、どれだけ、きついか」'
                : 'その答えを、7つの手順で出す。まず単純な棒で見る';
    // 断面の柱は板の幅の向きに並ぶので、斜めから見る
    const side = ramp(t, 3.5, 6) * (1 - ramp(t, 18, 19.8));
    this.lookPlate(narrow, 8 + 44 * side, 40 - 12 * side, 1 + 0.08 * side);
  }

  // 1 細かく切る
  private tickCut(t: number, narrow: boolean) {
    const lines = ramp(t, 0.5, 5);
    const nodes = ramp(t, 5.5, 8.5);
    const pv = this.plate;
    this.setPlate({ lx: 0, lines: 1, linesReveal: lines, nodes: 1, nodesReveal: nodes });
    pv.st.lines = t > 0.3 ? 1 : 0;
    // 1つの要素を取り出す(穴の右上の外寄り)
    const me = pv.mesh;
    const nB = (me.nElems - 2 * me.m * me.m) / me.m;
    const e = 2 * me.m * me.m + (me.m - 2) * nB + 1;
    const q = [0, 1, 2, 3].map((k) => me.quads[e * 4 + k]);
    const hi = ramp(t, 9, 10.5) * (1 - ramp(t, 20.5, 21.8));
    const wob = ramp(t, 11.5, 12.5) * (1 - ramp(t, 16.5, 17.5));
    const ph = [0, 1.7, 3.1, 4.6];
    const yTop = PY + T / 2 + 0.01 + 0.1 * hi;
    const pts: [number, number, number][] = q.map((v, k) => [
      me.x[v] + wob * 0.025 * Math.cos(t * 3 + ph[k]),
      yTop,
      -(me.y[v] + wob * 0.025 * Math.sin(t * 2.6 + ph[k] * 1.3)),
    ]);
    this.hiQuad.visible = this.hiEdges.visible = hi > 0.01;
    if (hi > 0.01) {
      const qp = this.hiQuad.geometry.attributes.position as THREE.BufferAttribute;
      pts.forEach((p, k) => qp.setXYZ(k, ...p));
      qp.needsUpdate = true;
      (this.hiQuad.material as THREE.MeshBasicMaterial).opacity = 0.4 * hi;
      const ep = this.hiEdges.geometry.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < 4; k++) {
        ep.setXYZ(2 * k, ...pts[k]);
        ep.setXYZ(2 * k + 1, ...pts[(k + 1) & 3]);
      }
      ep.needsUpdate = true;
      pts.forEach((p, k) => {
        this.hiNodes[k].visible = true;
        this.hiNodes[k].position.set(...p);
        this.hiNodes[k].scale.setScalar(0.4 + 0.6 * hi);
      });
      const cx = pts.reduce((a, p) => a + p[0], 0) / 4;
      const cz = pts.reduce((a, p) => a + p[2], 0) / 4;
      this.hiTag.visible = hi > 0.5;
      this.hiTag.position.set(cx, yTop + 0.1, cz);
      this.hiNodeTag.visible = hi > 0.5;
      this.hiNodeTag.position.set(pts[2][0] + 0.1, yTop + 0.06, pts[2][2] - 0.02);
    }
    this.info.phase = t < 5.3 ? 0 : t < 9 ? 1 : t < 17.5 ? 2 : 3;
    this.info.elems = pv.quads.length / 4;
    this.info.nodes = pv.N;
    this.caption =
      t < 5.3
        ? '小さなマス目に切り分ける。1つ1つが「要素」'
        : t < 9
          ? 'マス目の角が「節点」'
          : t < 13.5
            ? '要素の形は、角の4つの節点の動きで決まる'
            : t < 17.5
              ? 'バネに当たるのは、この四角い板の小片まるごと。線はさかい目で、線1本ずつがバネではない'
              : '求めるのは、すべての節点がどれだけ動くか';
    // 要素に寄って、また引く
    const zin = ramp(t, 9, 11) * (1 - ramp(t, 17.5, 19.5));
    // 寄っている間は、ほかの節点を薄く
    pv.st.nodes = (t > 5.3 ? 1 : 0) * (1 - 0.75 * zin);
    if (zin > 0.01) {
      const cx = (me.x[q[0]] + me.x[q[2]]) / 2;
      const cz = -(me.y[q[0]] + me.y[q[2]]) / 2;
      const base = narrow ? { cx: -0.4, hw: 3.1, hh: 2.1, cy: 0.7 } : { cx: -0.55, hw: 3.6, hh: 1.8, cy: 0.75 };
      const k = smooth(zin);
      // カードを避けて、要素を画面の右寄りに
      const tx = cx - (narrow ? 0.15 : 0.3);
      this.look(base.cx + (tx - base.cx) * k, base.cy + (PY + 0.2 - base.cy) * k, base.hw + (0.6 - base.hw) * k, base.hh + (0.42 - base.hh) * k, 8 + 12 * k, 40 + 15 * k, cz * k);
    } else this.lookPlate(narrow, 8, 40);
  }

  /** K の表の場面: 棒と表を小さくして、画面の右寄りに上下に並べる */
  private layoutGrid(on: boolean, narrow: boolean, amt = 1) {
    const bg = this.bar.group;
    const gg = this.grid.group;
    const k = on ? smooth(amt) : 0;
    bg.scale.setScalar(1 - 0.24 * k);
    bg.position.set((narrow ? 0.15 : 1.05) * k, (2.05 - BY * 0.76) * k, -0.9 * k);
    gg.scale.setScalar(0.72);
    gg.position.set(narrow ? 0.2 : 1.05, 0, -0.35);
    gg.visible = on && k > 0.02;
    if (on) {
      fade(gg, k);
      (this.grid.panel.material as THREE.MeshStandardMaterial).opacity = 0.55 * k;
    }
    bg.updateMatrixWorld(true);
    gg.updateMatrixWorld(true);
  }
  /** 棒のバネの真ん中(絵の座標) */
  private springMid(x: number[]) {
    return [0, 1, 2].map((e) => this.bar.group.localToWorld(new THREE.Vector3((x[e] + x[e + 1]) / 2, BY, 0)));
  }

  /** 棒の構図(カードを避けて右寄り) */
  private lookBar(narrow: boolean, withGrid: boolean, cyOff = 0.7) {
    if (withGrid) {
      if (narrow) this.look(-0.45, 1.3, 2.75, 1.95, 0, 36, 0.3);
      else this.look(0.4, 1.4, 3.1, 1.5, 0, 36, 0.3);
    } else if (narrow) this.look(0.45, BY + cyOff + 0.2, 4.2, 2.3, 8, 16);
    else this.look(0.25, BY + cyOff, 4.4, 1.7, 8, 16);
  }

  // 2 要素 = バネ
  private tickSpring(t: number, narrow: boolean) {
    const b = this.bar;
    // ② で切った状態から始める
    const cut = 1;
    const morph = ramp(t, 1, 3.5);
    // ③ を鎖から取り出し(手前の下へ)、左端を押さえて右端だけを引く。終わったら戻す
    const out = ramp(t, 8, 9.5) * (1 - ramp(t, 16, 17.5));
    const stretch = ramp(t, 10, 11.5) * (1 - ramp(t, 14.5, 15.5));
    const EDY = -1.05 * out;
    const EDZ = 0.55 * out;
    const EX = 0.55 * stretch;
    const x = b.pose({ u: [0, 0, 0, 0], box: 1 - morph, spring: morph, nodes: cut, hiE: out > 0.01 ? 2 : undefined, ext: { e: 2, dy: EDY, dz: EDZ, extra: EX } });
    if (out > 0.01) {
      const yy = BY + EDY;
      this.exEnds[0].position.set(x[2], yy, EDZ);
      this.exEnds[1].position.set(x[3] + EX, yy, EDZ);
      for (const m of this.exEnds) {
        m.visible = true;
        fade(m, out);
      }
      this.exGrip.visible = true;
      fade(this.exGrip, out);
      this.exGrip.position.set(x[2] - 0.08, yy, EDZ);
      this.exTag.visible = out > 0.6 && stretch < 0.05;
      this.exTag.position.set((x[2] + x[3]) / 2, yy - 0.5, EDZ);
      this.gripTag.visible = out > 0.6;
      this.gripTag.position.set(x[2] - 0.15, yy - 0.42, EDZ);
    }
    b.wall.visible = true;
    // 引く力(③ の場面では出さない。取り出したバネを引く矢印は下で)
    const P = 0;
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0 * P);
    b.tipTag.visible = P > 0.5;
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    // 切れ目の輪
    for (let i = 0; i < 4; i++) {
      const cr = b.cuts[i];
      cr.position.set(x[i], BY, 0);
      fade(cr, cut * (1 - morph));
      fade(b.nodeTags[i], cut);
    }
    for (let e = 0; e < 3; e++) fade(b.elTags[e], cut);
    // 取り出した③ を伸ばすと、両端で引き戻す
    if (stretch > 0.01) {
      const yy = BY + EDY;
      const bl = 0.8 * stretch;
      setArrowX(b.backL, x[2] + 0.15, yy - 0.42, EDZ, bl);
      setArrowX(b.backR, x[3] + EX - 0.15, yy - 0.42, EDZ, -bl);
      fade(b.backL, stretch);
      fade(b.backR, stretch);
      b.backTag.visible = stretch > 0.6;
      b.backTag.position.set((x[2] + x[3] + EX) / 2, yy - 0.85, EDZ);
      b.setDim(b.stretchDim, x[3], x[3] + EX, yy + 0.45, EDZ, stretch);
      b.stretchTag.visible = stretch > 0.6;
      b.stretchTag.position.set(x[3] + EX / 2 + 0.15, yy + 0.75, EDZ);
      setArrowX(b.tip, x[3] + EX + 0.12, yy, EDZ, 0.8 * stretch);
    }
    const kShow = ramp(t, 4, 5.5);
    for (let e = 0; e < 3; e++) fade(b.kTags[e], kShow);
    this.info.phase = t < 4 ? 0 : t < 8 ? 1 : t < 17.5 ? 2 : 3;
    this.caption =
      t < 4
        ? '1つの要素は、1本のバネと考える'
        : t < 8
          ? 'バネの硬さは、ソフトが形と材料から計算する'
          : t < 10
            ? 'バネ1本の性質を見るため、③ だけを取り出す'
            : t < 16
              ? '左端を押さえて右端を引く。伸ばした分に比例して引き戻す'
              : '太いほど硬い。この棒のバネの硬さは 3 : 2 : 1';
    // 取り出したバネが下の操作ボタンにかからないよう、スマホでは視点をさらに下げる
    this.lookBar(narrow, false, 0.7 - (narrow ? 1.0 : 0.55) * out);
  }

  // ① 入れるもの: 形・材料・支え・荷重(人が入れる)
  private tickInput(t: number, narrow: boolean) {
    const b = this.bar;
    const x = b.pose({ u: [0, 0, 0, 0], box: 1, spring: 0, nodes: 0 });
    // 形: 長さと断面積
    const shape = ramp(t, 0.5, 1.5);
    const A = ['3000', '2000', '1000'];
    for (let e = 0; e < 3; e++) {
      const tg = this.inTags[e];
      retag(tg, `${A[e]} mm²`, C.mark, 0.72);
      tg.visible = shape > 0.5;
      tg.position.set((x[e] + x[e + 1]) / 2, BY + 0.25 + 0.15 * Math.sqrt(AREA[e]), 0.1);
    }
    this.lenTag.visible = shape > 0.5;
    this.lenTag.position.set(0, BY - 0.75, 0.1);
    // 材料
    this.matTag.visible = t > 4;
    // スマホでは長い数値は下のカードに任せ、札は短く
    retag(this.matTag, narrow ? '鋼: 硬さ E と降伏の応力' : '鋼: E = 205,000 N/mm²・降伏 235 N/mm²', '#334155', 0.72);
    this.matTag.position.set(0.3, narrow ? BY - 1.6 : BY - 1.25, 0.1);
    // 支え
    const wall = ramp(t, 8, 9.5);
    b.wall.visible = wall > 0.01;
    fade(b.wall, wall);
    b.wall.position.x = NX[0] - 0.15 - (1 - wall) * 0.6;
    this.supTag.visible = wall > 0.6;
    // スマホでは長さの札と重ならないよう、壁の上に
    this.supTag.position.set(NX[0] - 0.2, narrow ? BY + 1.0 : BY - 0.75, 0.2);
    // 荷重
    const P = ramp(t, 11.5, 13);
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0 * P);
    b.tipTag.visible = P > 0.5;
    retag(b.tipTag, '荷重: 100 kN で引く', C.load, 0.7);
    b.tipTag.position.set(x[3] + 0.9, BY + 0.42, 0);
    this.info.phase = t < 4 ? 0 : t < 8 ? 1 : t < 11.5 ? 2 : t < 15 ? 3 : 4;
    this.caption =
      t < 4
        ? '① 形: 長さ 1 m ずつ、断面積の違う3段の鋼の棒'
        : t < 8
          ? '① 材料: 鋼の硬さ E と、降伏の応力'
          : t < 11.5
            ? '① 支え: 左端は動かない'
            : t < 15
              ? '① 荷重: 右端を 100 kN で引く'
              : '人が入れるのはこの4つ。バネの硬さは入れない';
    // 棒に寄る(札が読めるように)
    if (narrow) this.look(0.25, BY + 0.55, 3.4, 2.0, 8, 14);
    else this.look(0.2, BY + 0.35, 3.8, 1.45, 8, 14);
  }

  // ② 切る: つなぎ目が節点。要素どうしは節点を共有してつながる
  private tickCutBar(t: number, narrow: boolean) {
    const b = this.bar;
    const cut = ramp(t, 1, 3);
    const x = b.pose({ u: [0, 0, 0, 0], box: 1, spring: 0, nodes: ramp(t, 3, 4.5) });
    b.wall.visible = true;
    for (let i = 0; i < 4; i++) {
      const cr = b.cuts[i];
      cr.position.set(x[i], BY, 0);
      fade(cr, cut);
      b.nodeTags[i].visible = t > 4;
      fade(b.nodeTags[i], ramp(t, 4, 5));
    }
    for (let e = 0; e < 3; e++) {
      b.elTags[e].visible = t > 6;
      fade(b.elTags[e], ramp(t, 6, 7));
    }
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0);
    b.tipTag.visible = true;
    retag(b.tipTag, '荷重 100 kN', C.load, 0.55);
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    this.info.phase = t < 4 ? 0 : t < 9 ? 1 : 2;
    this.caption =
      t < 4
        ? '② 形を、要素に切り分ける(ここでは3つ)'
        : t < 9
          ? 'つなぎ目が節点。隣の要素は、同じ節点を共有してつながる'
          : 'どこまで細かく切るかは、人が決める';
    this.lookBar(narrow, false, 0.3);
  }

  // ④ 一度に解く: 支えがないと決まらない → 支えを入れて、全部の釣り合いを解く → 変位と反力
  private tickSolveSimple(t: number, narrow: boolean) {
    const b = this.bar;
    const slide = t < 6.5 ? smooth(ramp(t, 1.5, 5.5)) * 1.0 * (1 - ramp(t, 5.8, 6.5)) : 0;
    const wall = ramp(t, 7, 8.5);
    // 11〜14.5 秒: 全部の節点が止まる位置へ、まとめて動く(一度に解いた答え)
    const solve = ramp(t, 11, 14.5);
    const u = U.map((v) => v * UK * solve);
    const x = b.pose({ u, shift: slide, box: 0, spring: 1, nodes: 1 });
    this.info.iter = 0;
    for (let i = 0; i < 4; i++) b.nodeTags[i].visible = true;
    for (let e = 0; e < 3; e++) {
      b.elTags[e].visible = true;
      b.kTags[e].visible = true;
    }
    b.wall.visible = wall > 0.01;
    fade(b.wall, wall);
    b.wall.position.x = NX[0] - 0.15 - (1 - wall) * 0.6;
    const P = t < 6.5 ? ramp(t, 0.5, 1.5) * (1 - ramp(t, 5.8, 6.5)) : ramp(t, 9.5, 11);
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0 * P);
    b.tipTag.visible = P > 0.5;
    retag(b.tipTag, '荷重 100 kN', C.load, 0.55);
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    // 反力(壁が支える)
    const R = ramp(t, 15, 16.5);
    setArrowX(b.react, NX[0] - 0.35, BY, 0, -1.0 * R);
    b.reactTag.visible = R > 0.5;
    retag(b.reactTag, '反力 100 kN', C.react, 0.62);
    b.reactTag.position.set(NX[0] - 0.95, BY + 0.38, 0);
    // 節点の変位
    const mm = ['', '0.16', '0.41', '0.89'];
    for (let i = 1; i < 4; i++) {
      const a = ramp(t, 15 + i * 0.6, 16 + i * 0.6);
      b.setDim(b.uDims[i], NX[i], x[i], BY - 0.55, 0, a);
      retag(b.uTags[i], `${mm[i]} mm`, C.mark, 0.62);
      b.uTags[i].visible = a > 0.5;
      b.uTags[i].position.set((NX[i] + x[i]) / 2, BY - 0.85, 0);
    }
    this.info.phase = t < 6.5 ? 0 : t < 11 ? 1 : t < 15 ? 2 : 4;
    this.caption =
      t < 6.5
        ? '支えがないと、棒ごと動けて答えが1つに決まらない'
        : t < 11
          ? '① で入れた支えが、ここで効く'
          : t < 15
            ? '④ どの節点も「左右から引く力が同じ」になって止まる位置を、まとめて求める'
            : '答え: 節点の変位(動いた量)と、支えの反力';
    this.lookBar(narrow, false, 0.15);
  }

  // 3 バネ1本の表(2×2): 片方を押さえて、もう片方だけを 1 動かす実験で、表の1列ずつを埋める
  private tickOne(t: number, narrow: boolean) {
    const o = this.one;
    const D = 0.55; // 「1」動かす量(絵の単位)
    // 実験1(3〜12秒): a を押さえて b を 1 → 列 b。実験2(13〜22秒): b を押さえて a を 1 → 列 a。
    // 両方(23〜33秒): a を 0.3、b を 1 動かす → 2つの実験を足したもの
    let ua = 0;
    let ub = 0;
    let held = [false, false];
    let fa = 0;
    let fb = 0;
    let fA = 0; // 矢印の見え方
    let dimA = 0;
    let dimB = 0;
    if (t >= 3 && t < 12.5) {
      held = [true, false];
      ub = ramp(t, 5, 7) * (1 - ramp(t, 11.5, 12.5));
      fA = ramp(t, 7, 8.5) * (1 - ramp(t, 11.3, 12));
      fa = -1;
      fb = 1;
      dimB = ramp(t, 5.5, 6.5) * (1 - ramp(t, 11.3, 12));
    } else if (t >= 12.5 && t < 22.5) {
      held = [false, true];
      ua = ramp(t, 15, 17) * (1 - ramp(t, 21.5, 22.5));
      fA = ramp(t, 17, 18.5) * (1 - ramp(t, 21.3, 22));
      fa = 1;
      fb = -1;
      dimA = ramp(t, 15.5, 16.5) * (1 - ramp(t, 21.3, 22));
    } else if (t >= 22.5) {
      const m = ramp(t, 23.5, 26);
      ua = 0.3 * m;
      ub = 1 * m;
      fA = ramp(t, 26, 27.5);
      fa = -0.7;
      fb = 0.7;
      dimA = dimB = ramp(t, 24, 25);
    }
    const holdA = held[0] ? ramp(t, 3, 4.2) * (1 - ramp(t, 12, 12.5)) : 0;
    const holdB = held[1] ? ramp(t, 12.6, 13.8) * (1 - ramp(t, 22, 22.5)) : 0;
    const xa = OneSpring.XA + ua * D;
    const xb = OneSpring.XB + ub * D;
    const y = BY;
    o.spring.position.set(xa, y, 0);
    o.spring.scale.set(0.55, xb - xa, 0.55);
    [xa, xb].forEach((x, i) => {
      o.nodes[i].position.set(x, y, 0);
      o.names[i].position.set(x, y + 0.62, 0);
      const c = o.clamps[i];
      c.position.set(x, y, 0);
      fade(c, i === 0 ? holdA : holdB);
    });
    o.clampTag.visible = holdA > 0.6 || holdB > 0.6;
    o.clampTag.position.set(holdA > 0.6 ? xa : xb, y + 1.0, 0);
    o.kTag.position.set((xa + xb) / 2, y - 0.62, 0);
    // 要る力(外から節点に加える力)
    const fs = [fa, fb];
    [xa, xb].forEach((x, i) => {
      // 矢印はバネの外側に置く(a は左、b は右)。外へ引く力は節点から外へ、押す力は外から節点へ
      const ar = o.arrows[i];
      const f = fs[i];
      const len = 0.8 * f * fA;
      const side = i === 0 ? -1 : 1;
      const out = Math.sign(f) === side;
      const x0 = out ? x + side * 0.18 : x + side * (0.18 + Math.abs(len));
      ar.rotation.set(0, 0, 0);
      placeArrow(ar, x0, y, 0, len, 0);
      ar.visible = fA > 0.03 && Math.abs(f) > 0;
      const txt = Math.abs(Math.abs(f) - 1) < 1e-6 ? (f > 0 ? '+k' : '−k') : f > 0 ? `+${f}k` : `−${-f}k`;
      retag(o.ftags[i], txt, C.load, 0.62);
      o.ftags[i].visible = fA > 0.6;
      o.ftags[i].position.set(x + side * (0.18 + Math.abs(len) / 2), y - 0.42, 0);
    });
    // 動かした量(紫の寸法)
    const dims: [number, number, number, string][] = [
      [OneSpring.XA, xa, dimA, t >= 22.5 ? '0.3' : '1'],
      [OneSpring.XB, xb, dimB, '1'],
    ];
    dims.forEach(([x0, x1, a2, txt], i) => {
      this.bar.setDim(o.dims[i], x0, x1, y + 0.42, 0, a2);
      retag(o.dimTags[i], txt, C.mark, 0.6);
      o.dimTags[i].visible = a2 > 0.6;
      o.dimTags[i].position.set((x0 + x1) / 2, y + 0.75, 0);
    });
    o.kTag.visible = true;
    this.info.phase = t < 3 ? 0 : t < 7 ? 1 : t < 12.5 ? 2 : t < 17 ? 3 : t < 22.5 ? 4 : t < 29 ? 5 : 6;
    this.caption =
      t < 3
        ? 'バネ1本。両端の節点を a・b とする'
        : t < 7
          ? 'a を押さえて、b だけを 1 動かす'
          : t < 12.5
            ? 'b には +k の力が要る。押さえた a は −k(逆向き)'
            : t < 17
              ? '今度は b を押さえて、a だけを 1 動かす'
              : t < 22.5
                ? 'a には +k、b には −k'
                : t < 29
                  ? '両方動いたら、2つの実験を足すだけ'
                  : 'この 2×2 の表が、バネ1本の硬さの表';
    if (narrow) this.look(0.15, BY + 0.62, 2.75, 1.75, 6, 14);
    else this.look(-0.1, BY + 0.25, 2.8, 1.3, 6, 14);
  }

  // 4 全体の表 K: 節点を1つずつ「それだけ 1 動かす」実験で、K の列を埋める
  private tickAssemble(t: number, narrow: boolean) {
    const b = this.bar;
    // 列の実験の順番: 節点1 → 0 → 2 → 3。[動かす節点, 始まり, 終わり, 箱が飛ぶ始まり, 終わり]
    const EXP: [number, number, number, number, number][] = [
      [1, 3, 11.5, 7.5, 10.5],
      [0, 12, 17, 14, 16],
      [2, 17.5, 22, 19.2, 21.2],
      [3, 22.5, 26, 23.8, 25.5],
    ];
    const KCOL = [
      [3, -3, 0, 0],
      [-3, 5, -2, 0],
      [0, -2, 3, -1],
      [0, 0, -1, 1],
    ];
    const cur = EXP.find(([, a0, a1]) => t >= a0 && t < a1);
    const u = [0, 0, 0, 0];
    let fA = 0;
    if (cur) {
      const [j, a0, a1] = cur;
      u[j] = 0.35 * ramp(t, a0 + 0.6, a0 + 2) * (1 - ramp(t, a1 - 0.7, a1));
      fA = ramp(t, a0 + 2, a0 + 3.2) * (1 - ramp(t, a1 - 0.9, a1 - 0.3));
    }
    const x = b.pose({ u, box: 0, spring: 1, nodes: 1 });
    for (let i = 0; i < 4; i++) b.nodeTags[i].visible = true;
    for (let e = 0; e < 3; e++) {
      b.elTags[e].visible = true;
      b.kTags[e].visible = true;
    }
    if (cur) {
      const j = cur[0];
      const f = [0, 1, 2, 3].map((r) => KCOL[r][j]);
      const held = [0, 1, 2, 3].map((r) => r !== j);
      b.forces(x, held, f, fA, (i) => (i === 1 && j === 1 ? '+5 = 3 + 2' : i === 2 && j === 2 ? '+3 = 2 + 1' : f[i] > 0 ? `+${f[i]}` : `${f[i]}`));
    }
    // 箱: 列 c の箱は、その実験で力が出た節点(行 r)の矢印から、マス目へ飛ぶ
    const land = (tl: Tile) => {
      const e = EXP.find((q) => q[0] === tl.c)!;
      return ramp(t, e[3], e[4]);
    };
    const appear = (tl: Tile) => {
      const e = EXP.find((q) => q[0] === tl.c)!;
      return ramp(t, e[3] - 0.6, e[3]);
    };
    const from = (tl: Tile) => b.group.localToWorld(new THREE.Vector3(x[tl.r], BY - 0.55, 0));
    const vals = [0, 1, 2, 3].map((c) => {
      const e = EXP.find((q) => q[0] === c)!;
      return ramp(t, e[4] - 0.3, e[4] + 0.5);
    });
    this.grid.update(land, appear, from, 0, vals);
    // F と u
    const fu = ramp(t, 31, 32.5);
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0 * fu);
    b.tipTag.visible = fu > 0.5;
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    this.info.phase = t < 3 ? 0 : t < 6.5 ? 1 : t < 12 ? 2 : t < 17.5 ? 3 : t < 22.5 ? 4 : t < 26.5 ? 5 : t < 31 ? 6 : 7;
    this.caption =
      t < 3
        ? 'K を作るための実験。3本つないだ棒で'
        : t < 6.5
          ? '節点1 だけを 1 動かす(ほかは押さえる)'
          : t < 12
            ? '① も ② も伸び縮みする。節点1 には 3 + 2 = 5'
            : t < 17.5
              ? '節点0 だけ動かす。力が要るのは節点0 と 1 だけ'
              : t < 22.5
                ? '節点2 では ② と ③ で、2 + 1 = 3'
                : t < 26.5
                  ? '節点3 は ③ だけ'
                  : t < 31
                    ? 'これが全体の剛性 K。つながらない所は 0'
                    : 'K × 変位 = 力。これが FEM で解く式';
    this.lookBar(narrow, true);
  }

  // 4 支えて解く
  private tickSolve(t: number, narrow: boolean) {
    const b = this.bar;
    // 支えがないと棒ごと動く
    const slide = t < 6.5 ? smooth(ramp(t, 1.5, 5.5)) * 1.0 * (1 - ramp(t, 5.8, 6.5)) : 0;
    const wall = ramp(t, 7, 8.5);
    const solve = ramp(t, 11.5, 15);
    const u = U.map((v) => v * UK * solve);
    const x = b.pose({ u, shift: slide, box: 0, spring: 1, nodes: 1 });
    for (let i = 0; i < 4; i++) b.nodeTags[i].visible = true;
    for (let e = 0; e < 3; e++) {
      b.elTags[e].visible = true;
      b.kTags[e].visible = true;
    }
    b.wall.visible = wall > 0.01;
    fade(b.wall, wall);
    b.wall.position.x = NX[0] - 0.15 - (1 - wall) * 0.6;
    const P = t < 6.5 ? ramp(t, 0.5, 1.5) * (1 - ramp(t, 5.8, 6.5)) : ramp(t, 10, 11.5);
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0 * P);
    b.tipTag.visible = P > 0.5;
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    // 反力(壁が支える)
    const R = ramp(t, 15, 16.5);
    setArrowX(b.react, NX[0] - 0.35, BY, 0, -1.0 * R);
    b.reactTag.visible = R > 0.5;
    b.reactTag.position.set(NX[0] - 0.9, BY + 0.38, 0);
    // 解いた変位の寸法(なぜの場面に入るまで)
    const uShow = 1 - ramp(t, 17, 18);
    for (let i = 1; i < 4; i++) {
      const a = ramp(t, 13.5 + i * 0.6, 14.5 + i * 0.6) * uShow;
      b.setDim(b.uDims[i], NX[i], x[i], BY - 0.55, 0, a);
      retag(b.uTags[i], `u${i} = ${['', '1/3', '5/6', '11/6'][i]}`, C.mark, 0.55);
      b.uTags[i].visible = a > 0.5;
      b.uTags[i].position.set((NX[i] + x[i]) / 2, BY - 0.85, 0);
    }
    // なぜこの値か(17〜40秒): どのバネも同じ力 P → 伸び = P ÷ k → 足し上げると変位
    const force = ramp(t, 19, 20.5) * (1 - ramp(t, 25.5, 26.5));
    for (let e = 0; e < 3; e++) {
      const l = 0.45 * force;
      // バネは両端の節点を内向きに引く(引張)。どのバネも同じ長さの矢印
      setArrowX(b.tArrows[2 * e], x[e] + 0.14, BY - 0.48, 0, l);
      setArrowX(b.tArrows[2 * e + 1], x[e + 1] - 0.14, BY - 0.48, 0, -l);
      fade(b.tArrows[2 * e], force);
      fade(b.tArrows[2 * e + 1], force);
      b.tTags[e].visible = force > 0.6;
      b.tTags[e].position.set((x[e] + x[e + 1]) / 2, BY - 0.85, 0);
    }
    const ext = ramp(t, 26.5, 28) * (1 - ramp(t, 31, 32));
    const el = ['P ÷ 3 = 1/3', 'P ÷ 2 = 1/2', 'P ÷ 1 = 1'];
    const del = [0, 1, 2].map((e) => x[e + 1] - x[e] - (NX[e + 1] - NX[e]));
    for (let e = 0; e < 3; e++) {
      const x0 = x[e] + (NX[e + 1] - NX[e]);
      b.setDim(b.eDims[e], x0, x[e + 1], BY - 0.55, 0, ext);
      retag(b.eTags[e], `伸び ${el[e]}`, EC[e], 0.6);
      b.eTags[e].visible = ext > 0.6;
      b.eTags[e].position.set((x[e] + x[e + 1]) / 2, BY - (e === 1 ? 1.15 : 0.88), 0);
    }
    const sum = ramp(t, 32, 33.5);
    b.stack(x, del, sum, BY - 0.55, (i) => ['', 'u1 = 1/3', 'u2 = 1/3 + 1/2 = 5/6', 'u3 = 5/6 + 1 = 11/6'][i]);
    const mids = this.springMid(x);
    this.grid.update(
      () => 1,
      () => 1,
      (tl) => mids[tl.e],
      ramp(t, 8, 10),
      [1, 1, 1, 1],
    );
    this.info.phase = t < 7 ? 0 : t < 11 ? 1 : t < 17 ? 2 : t < 19 ? 3 : t < 26.5 ? 4 : t < 32 ? 5 : t < 37 ? 6 : 7;
    this.caption =
      t < 7
        ? '支えがないと棒ごと動き、答えが決まらない'
        : t < 11
          ? '支え「節点0 は動かない」。その行と列を外す'
          : t < 15
            ? '解くと、節点の動き(変位)が出る'
            : t < 17
              ? '支えの力(反力)も、後から求まる'
              : t < 19
                ? 'なぜ、この値になるのか'
                : t < 26.5
                  ? 'バネは1列につながっている。どのバネにも同じ力 P'
                  : t < 32
                    ? '伸び = 力 ÷ 硬さ。硬いバネほど伸びない'
                    : t < 37
                      ? '壁から順に伸びを足すと、各節点の変位'
                      : 'K u = F を解いた答えと同じ';
    const why = ramp(t, 17, 19);
    if (why > 0.5) this.lookBar(narrow, false, 0.1);
    else this.lookBar(narrow, true);
  }

  // 5 変位 → 伸び → 応力 → 限界と比べる(答え)
  private tickStress(t: number, narrow: boolean) {
    const b = this.bar;
    const u = U.map((v) => v * UK);
    const toBar = ramp(t, 13, 15.5);
    const sig = [1 / 3, 1 / 2, 1];
    const val = ['33', '50', '100'];
    b.tagLift = 1.0 * ramp(t, 15.5, 18);
    const x = b.pose({ u, box: toBar, spring: 1 - toBar, nodes: 1, stress: sig.map((v) => v * 0.62), stressMix: toBar });
    b.wall.visible = true;
    for (let i = 0; i < 4; i++) b.nodeTags[i].visible = true;
    for (let e = 0; e < 3; e++) {
      b.elTags[e].visible = true;
      b.kTags[e].visible = true;
    }
    setArrowX(b.tip, x[3] + 0.12, BY, 0, 1.0);
    b.tipTag.visible = true;
    b.tipTag.position.set(x[3] + 0.75, BY + 0.38, 0);
    // 節点の変位(紫): 伸びを見せる間も残す
    for (let i = 1; i < 4; i++) {
      const a = 1 - ramp(t, 12.5, 13.5);
      b.setDim(b.uDims[i], NX[i], x[i], BY - 0.5, 0, a);
      retag(b.uTags[i], `u${i} = ${['', '1/3', '5/6', '11/6'][i]}`, C.mark, 0.55);
      b.uTags[i].visible = a > 0.5;
      b.uTags[i].position.set((NX[i] + x[i]) / 2, BY - 0.76, 0);
    }
    // 要素ごとの伸び
    const el = ['1/3', '1/2', '1'];
    for (let e = 0; e < 3; e++) {
      const a = ramp(t, 3 + e * 1.2, 4 + e * 1.2) * (1 - ramp(t, 12.5, 13.5));
      // 伸び = 要素の右の節点の動き − 左の節点の動き。元の長さの右端から伸びた分を示す
      const x0 = x[e] + (NX[e + 1] - NX[e]);
      b.setDim(b.eDims[e], x0, x[e + 1], BY - 1.1, 0, a);
      retag(b.eTags[e], `伸び ${el[e]}`, EC[e], 0.6);
      b.eTags[e].visible = a > 0.5;
      b.eTags[e].position.set((x[e] + x[e + 1]) / 2, BY - 1.4, 0);
    }
    // 応力の柱(100 N/mm² を 0.6 の高さ)と、降伏の線(235 N/mm²)
    const H100 = 0.6;
    const BASE0 = BY + (0.3 * Math.sqrt(AREA[0])) / 2 + 0.03;
    const sb = ramp(t, 15.5, 18);
    const lim = ramp(t, 20, 21.5);
    for (let e = 0; e < 3; e++) {
      const h = sig[e] * H100 * sb;
      const bar = b.sBars[e];
      const w = x[e + 1] - x[e] - 0.12;
      // どのバネも、芯から同じ高さを 0 として測る(限界の線と比べられるように)
      const base = BASE0;
      bar.scale.set(w, Math.max(0.001, h), 1);
      bar.position.set((x[e] + x[e + 1]) / 2, base + h / 2, 0);
      fade(bar, sb);
      retag(b.sTags[e], `${val[e]} N/mm²`, e === 2 && t > 27 ? C.red : C.tens, 0.6);
      b.sTags[e].visible = sb > 0.6;
      b.sTags[e].position.set((x[e] + x[e + 1]) / 2, base + h + 0.22, 0);
      this.limits[e].visible = false;
    }
    // 0 の線と、降伏の線(1本の通しの線)
    const span = x[3] - x[0];
    this.zeroLine.visible = sb > 0.02;
    this.zeroLine.scale.set(span, 1, 1);
    this.zeroLine.position.set((x[0] + x[3]) / 2, BASE0, 0);
    const L = this.limits[0];
    L.visible = lim > 0.02;
    L.scale.set(span * lim, 1, 1);
    L.position.set(x[0] + (span * lim) / 2, BASE0 + 2.35 * H100, 0);
    this.limitTag.visible = lim > 0.6;
    this.limitTag.position.set(x[3] + 0.75, BASE0 + 2.35 * H100, 0);
    this.info.phase = t < 3 ? 0 : t < 8 ? 1 : t < 13 ? 2 : t < 20 ? 3 : t < 27 ? 4 : 5;
    this.caption =
      t < 3
        ? 'FEM がまず出すのは、節点の動き(変位)'
        : t < 8
          ? '隣どうしの動きの差 = その要素の伸び'
          : t < 13
            ? '伸びを、応力(面積あたりの力)に直す'
            : t < 20
              ? '細い ③ ほど応力が大きい'
              : t < 27
                ? '材料の限界(降伏)と比べる'
                : '答え: いちばんきついのは ③。限界の 43%';
    this.lookBar(narrow, false, 0.15 + 0.35 * lim);
  }

  // 6 板に戻る: 2方向に動くと、何が分かるか
  private tickPlate(t: number, narrow: boolean) {
    const pv = this.plate;
    // 寄る(7〜8.5 秒)→ 引く前の位置だけを見せる(〜9.5 秒)→ 引っぱって動く(9.5〜12 秒、8 倍の誇張)
    // → 動いた後(12 秒〜)→ 横と縦に分ける(13〜)→ 引いて元へ(17〜18.5 秒)
    const near = ramp(t, 7, 8.5) * (1 - ramp(t, 17, 18.5));
    const def = 8 * ramp(t, 9.5, 12) * (1 - ramp(t, 17, 18.5)) + ramp(t, 18, 19.5);
    const col = ramp(t, 24, 26.5);
    this.setPlate({ lx: 1, lines: 0.18 + 0.6 * near + 0.4 * ramp(t, 18, 19) * (1 - ramp(t, 23, 24)), nodes: near > 0.05 ? 0 : ramp(t, 18, 19) * (1 - ramp(t, 23, 24)), def, color: col });
    // 引く前は矢印(荷重)も出さない
    this.pulls(t < 7 || t >= 9.5 ? 1 : 0, 0, def);
    // 力の通り道
    this.flow.update(ramp(t, 1.5, 6), pv.k, (0.9 - 0.3 * col) * (1 - near), 0.03);
    this.flowTag.visible = t > 4 && t < 7;
    this.flowTag.position.set(-1.05, PY + 0.22, -0.5);
    // 1つの節点に寄る: 元の位置(輪)→ 動いた後。矢印 = 節点の動き、横と縦に分ける
    const i = this.focusNode;
    const v = pv.src[i];
    const k = pv.k;
    const x0 = pv.fx[i];
    const z0 = -pv.fy[i];
    const dx = pv.sgx[i] * pv.rx.ux[v] * k;
    const dz = -pv.sgy[i] * pv.rx.uy[v] * k;
    const y = PY + T / 2 + 0.012;
    const sc = 0.32;
    const show = near > 0.6 && t > 9.6;
    this.ring.visible = near > 0.3;
    this.ring.position.set(x0, y, z0);
    // 引く前の網目を点線で残す(動かない基準)。動いた後の網目は濃い線
    if (this.ghost) {
      this.ghost.visible = near > 0.3;
      this.ghostMat.opacity = 0.9 * near;
    }
    this.origTag.visible = near > 0.6;
    retag(this.origTag, t < 9.5 ? '引く前の位置' : '元の位置', '#1f2a44', 0.13);
    this.origTag.position.set(x0 - 0.15, y + 0.04, z0 - 0.06);
    // 紫の点(動いた後)は、引きはじめてから
    this.nowDot.visible = near > 0.3 && t > 9.5;
    this.nowDot.position.set(x0 + dx, y + 0.008, z0 + dz);
    if (show && Math.hypot(dx, dz) > 0.01) {
      aimArrow(this.diag, x0, y + 0.004, z0, dx / sc, 0, dz / sc);
      this.diag.scale.set(sc * 0.75, sc, sc * 0.75);
      // 動いている間は頭のない細い線(軌跡)だけ。止まってから矢印の頭を付ける
      const head = this.diag.getObjectByName('head')!;
      const shaft = this.diag.getObjectByName('shaft')!;
      if (t < 12) {
        const a = Math.hypot(dx, dz) / sc;
        head.visible = false;
        shaft.scale.y = Math.max(0.01, a);
        shaft.position.y = Math.max(0.01, a) / 2;
        this.diag.scale.set(sc * 0.45, sc, sc * 0.45);
      } else head.visible = true;
      const c = ramp(t, 13, 14);
      aimArrow(this.compX, x0, y + 0.006, z0, (dx / sc) * c, 0, 0);
      this.compX.scale.set(sc * 0.4, sc, sc * 0.4);
      aimArrow(this.compZ, x0 + dx, y + 0.006, z0, 0, 0, (dz / sc) * c);
      this.compZ.scale.set(sc * 0.4, sc, sc * 0.4);
      retag(this.compTags[0], '横の動き', '#7c3aed', 0.13);
      retag(this.compTags[1], '縦の動き', '#7c3aed', 0.13);
      this.compTags[0].visible = c > 0.6;
      this.compTags[0].position.set(x0 + dx / 2, y + 0.04, z0 - 0.06);
      this.compTags[1].visible = c > 0.6;
      this.compTags[1].position.set(x0 + dx + 0.14, y + 0.04, z0 + dz / 2);
      this.nowTag.visible = t > 12;
      this.nowTag.position.set(x0 + dx + 0.04, y + 0.04, z0 + dz + 0.07);
    }
    this.bars.update(ramp(t, 31, 33.5), 0, 1, pv, `穴の縁: ${pv.rx.peak.toFixed(1)}倍`);
    // 0 力の通り道 / 1 引く前の位置 / 2 動いた / 3 横と縦 / 4 未知数 / 5 要素の形 / 6 答え
    this.info.phase = t < 7 ? 0 : t < 9.5 ? 1 : t < 13 ? 2 : t < 18 ? 3 : t < 24 ? 4 : t < 30.5 ? 5 : 6;
    this.info.nodes = pv.N;
    this.info.dof = pv.N * 2;
    this.info.elems = pv.quads.length / 4;
    this.info.peak = pv.rx.peak;
    this.caption =
      t < 4
        ? '棒では、力の通り道は1本。板では、力は面の中を流れる'
        : t < 7
          ? '穴があると、力は穴をよけて流れる(紺の線)'
          : t < 9.5
            ? '1つの節点に寄る。白い輪が、引く前の位置'
            : t < 13
              ? '引っぱると、節点は輪から動く(動きは誇張)'
              : t < 18
                ? '節点の動きは「横の動き」と「縦の動き」の2つの数で表せる'
                : t < 24
                  ? 'だから未知数は 節点 × 2。それでも解き方は棒と同じ'
                  : t < 30.5
                    ? '要素ごとに、伸び・縮み・ゆがみ → 応力(色)'
                    : '答え: 穴の上下の縁がいちばんきつい。平均の約3倍';
    // カメラ: 全体 ⇄ 1つの節点(寄るときは、その節点を中心より少し右に)
    const side = ramp(t, 30.5, 33);
    const full = narrow ? [-0.4, 0.7, 3.1, 2.1] : [-0.55, 0.75, 3.6, 1.8];
    const zoomF = 1 + 0.08 * side - 0.42 * (1 - ramp(t, 29.5, 32));
    // カメラは引く前の位置に固定する(動く点を追うと、画面では輪の方が動いて見える)。
    // 中心は、引く前の位置と、いちばん動いたときの位置の中ほど(どちらも画面に入るように)
    const kMax = (0.16 / pv.umax) * 8;
    const dxMax = pv.sgx[i] * pv.rx.ux[v] * kMax;
    const dzMax = -pv.sgy[i] * pv.rx.uy[v] * kMax;
    const nx = x0 + dxMax / 2 - (narrow ? 0.26 : 0.14);
    const close = narrow ? [nx, PY, 0.55, 0.55] : [nx, PY, 0.85, 0.48];
    const L = (a: number, b: number) => a + (b - a) * near;
    this.look(L(full[0], close[0]), L(full[1], close[1]), L(full[2] * zoomF, close[2]), L(full[3] * zoomF, close[3]), L(4 + 40 * side, 8), L(64 - 34 * side, 62), L(0, z0 + dzMax / 2));
  }

  // 7 線形の約束(どの動きも、点線の元の形から始める)
  private tickLinear(t: number, narrow: boolean) {
    const pv = this.plate;
    // 荷重: 0(元の形)→ 1 → 2 → 0(元の形に戻す)
    const L = ramp(t, 1.5, 3) * (1 + ramp(t, 3.5, 6.5)) * (1 - ramp(t, 15.5, 17));
    // 足し合わせ: 17〜21 A(左右)→ 元に戻す → 22〜25 B(上下)→ 元に戻す → 26〜 A + B
    const sup = t >= 17;
    let lx = L;
    let ly = 0;
    if (sup) {
      lx = t < 21.8 ? ramp(t, 17.8, 19.5) * (1 - ramp(t, 21, 21.8)) : ramp(t, 26, 27.7);
      ly = t < 25.8 ? ramp(t, 22, 23.7) * (1 - ramp(t, 25, 25.8)) : ramp(t, 26, 27.7);
    }
    // 足し合わせの間は色を消し、変形(誇張を大きく)と元の形の点線で見せる
    this.setPlate({ lx, ly, def: sup ? 2.2 : 1, color: sup ? 0 : 1, lines: sup ? 0.8 : 0.35 });
    this.pulls(lx, ly, sup ? 2.2 : 1);
    this.bars.update(sup ? 0 : ramp(t, 1.5, 2.5), 0, L, pv, `穴の縁の応力 ×${L.toFixed(1)}`);
    // 元の形(点線)は、場面のあいだずっと出す
    for (const o of this.outline) o.visible = true;
    this.info.load = L;
    this.info.peak = pv.rx.peak;
    this.info.phase = t < 1.5 ? -1 : t < 7 ? 0 : t < 9.5 ? 1 : t < 12 ? 2 : t < 14.5 ? 3 : t < 17 ? 4 : t < 21.8 ? 5 : t < 25.8 ? 6 : 7;
    const back = (t >= 21 && t < 22) || (t >= 25 && t < 26);
    this.caption =
      t < 1.5
        ? '点線 = 元の形。ここから引っぱる'
        : t < 7
          ? '引く力が2倍なら、変位も応力もぴったり2倍'
          : t < 15.5
            ? 'そうなるのは、この約束で解いているから'
            : t < 17.8
              ? 'いったん元の形に戻す'
              : back
                ? 'いったん元の形に戻す'
                : t < 21
                  ? 'ケースA: 左右に引く(点線 = 元の形。変形は誇張)'
                  : t < 25
                    ? 'ケースB: 上下に引く'
                    : '両方かけた答え = A + B(線形なら足せる)';
    if (sup) this.lookPlate(narrow, 10, 52, 1.05);
    else this.lookPlate(narrow, 42, 32, 1.08);
  }

  // 8 実験室
  private tickLab(narrow: boolean) {
    const k = `${this.lab.m},${this.lab.d}`;
    if (k !== this.labKey) {
      this.labKey = k;
      this.rebuild(this.lab.m, this.lab.d);
    }
    const L = this.lab.load;
    this.setPlate({ lx: L, def: 1, color: 1, lines: 0.8 });
    this.pulls(L, 0, 1);
    this.bars.update(1, 0, L, this.plate, `穴の縁: ${this.plate.rx.peak.toFixed(2)}倍`);
    this.info.phase = -1;
    this.caption = '';
    this.lookPlate(narrow, 42, 32, 1.08);
  }
}

/** x の向きの矢印(len が負なら左向き)。根元が (x, y, z) */
function setArrowX(g: THREE.Group, x: number, y: number, z: number, len: number) {
  g.rotation.set(0, 0, 0);
  placeArrow(g, x, y, z, len, 0);
}
/** 回転を決めた矢印の長さだけ変える(根元はそのまま) */
function setArrowLen(g: THREE.Group, len: number) {
  const pos = g.position.clone();
  const rot = g.rotation.clone();
  setArrow(g, pos.x, pos.y, Math.abs(len), pos.z);
  g.rotation.copy(rot);
  g.position.copy(pos);
}
