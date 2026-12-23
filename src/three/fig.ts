import * as THREE from 'three';
import { ShowBase } from './kit.ts';

export interface Handle {
  a: THREE.Vector3;
  b: THREE.Vector3;
  /** a〜b のどこか(0〜1) */
  t: number;
  /** 点を描く所(a〜b の線から少し外れるとき) */
  p?: THREE.Vector3;
}

/** 札・つかむ点を HTML で重ねる 3D の図の土台。毎コマ、置く所(anchors・handle)だけを決める */
export abstract class FigShow extends ShowBase {
  /** 札・印を置く所(画面の側が HTML を重ねる) */
  anchors: Record<string, THREE.Vector3> = {};
  handle: Handle | null = null;
  protected tmp = new THREE.Vector3();
  /** 3D の点が画面のどこに映るか(キャンバスの左上から px)。カメラの後ろなら null */
  toScreen(p: THREE.Vector3): { x: number; y: number } | null {
    const q = this.tmp.copy(p).project(this.camera);
    if (q.z > 1) return null;
    return { x: ((q.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - q.y) / 2) * this.canvas.clientHeight };
  }
  protected at(id: string, x: number, y: number, z = 0) {
    this.anchors[id] = new THREE.Vector3(x, y, z);
  }
  protected clearMarks() {
    this.anchors = {};
    this.handle = null;
  }
}
