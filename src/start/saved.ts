/** 「はじめて」の進み(この端末に残す)。done = 操作を終えた場面の番号(1〜8)、last = 最後に開いた場面、pick = 場面1の予想 */
export interface Saved {
  done: number[];
  last: number;
  pick: number | null;
}
const KEY = 'fem-lab-start-v1';
export function loadSaved(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (v && Array.isArray(v.done))
      return {
        done: v.done.filter((n: unknown) => typeof n === 'number' && n >= 1 && n <= 8),
        last: Number.isInteger(v.last) ? Math.max(1, Math.min(8, v.last)) : 1,
        pick: [0, 1, 2].includes(v.pick) ? v.pick : null,
      };
  } catch {
    /* 読めなければ最初から */
  }
  return { done: [], last: 1, pick: null };
}
export function save(p: Partial<Saved>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadSaved(), ...p }));
  } catch {
    /* 保存できなくても進める */
  }
}
