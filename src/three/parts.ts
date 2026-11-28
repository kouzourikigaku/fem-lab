import * as THREE from 'three';
import { label, LABEL_K } from './kit.ts';

/** 力や目印の色(全映像で共通。座屈ラボと同じ意味) */
export const C = {
  load: '#1f2a44',
  react: '#64748b',
  tens: '#ea580c',
  back: '#0284c7',
  mark: '#6d28d9',
  red: '#e11d48',
  green: '#16a34a',
  edge: '#2b3a55',
};

export const autoWide = (t: string) => Math.max(1, (t.length * 80 + 40) / 512);

/** 札(文字の長さに合わせて幅を決める)。size は大きさの倍率 */
export function tag(text: string, color: string, size = 0.5, wide?: number) {
  const s = label(text, color, wide ?? autoWide(text));
  s.scale.multiplyScalar(size);
  s.userData.text = text;
  return s;
}

/** 札の文字を差し替える(同じ文なら何もしない) */
export function retag(s: THREE.Sprite, text: string, color: string, size = 0.5) {
  if (s.userData.text === text) return;
  s.userData.text = text;
  const w = autoWide(text);
  const n = label(text, color, w);
  const old = s.material as THREE.SpriteMaterial;
  old.map?.dispose();
  old.dispose();
  s.material = n.material;
  s.scale.set(1.5 * w * size * LABEL_K, 0.375 * size * LABEL_K, 1);
}

/** 物の透け具合を変える(0 で消す)。中の材質をすべて透明にする */
export const fade = (o: THREE.Object3D, a: number) => {
  o.visible = a > 0.01;
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const mm of Array.isArray(m) ? m : m ? [m] : []) {
      if ('opacity' in mm) {
        mm.transparent = true;
        mm.opacity = a;
      }
    }
  });
};
