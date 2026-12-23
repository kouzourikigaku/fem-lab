import { useSyncExternalStore } from 'react';
import { ORDER, TOPICS, type TopicId } from './more/topics.ts';

/**
 * 画面の行き先は URL の # で表す(場面ごとに共有・しおりができ、ブラウザの「戻る」も効く)。
 *  #top          トップ(# なしも同じ)
 *  #start-3      はじめて の場面 3
 *  #more         くわしく の一覧
 *  #more-buckling-2  くわしく の題(座屈の2つ目の図)
 *  #pick-elem-2  くわしく の選択肢の題(どの要素で解くか の2段目。mesh = どのくらい細かく切るか)
 *  #ch-8-10      章の映像(8章の10場面目)
 *  #doc-点検表    補足のタブ
 * 埋め込みのページでは「/」の入った # が使えないので、「-」でつなぐ。
 */
export type PickId = 'elem' | 'mesh';
export type Route = { page: 'top' } | { page: 'start'; scene: number } | { page: 'more'; topic?: TopicId; fig: number } | { page: 'pick'; id: PickId; step: number } | { page: 'ch'; ch: number; scene: number } | { page: 'doc'; tab: string };


export function parseRoute(hash: string): Route {
  const [page, a, b] = hash.replace(/^#/, '').split('-');
  const num = (s: string | undefined, d: number) => (s !== undefined && /^\d+$/.test(s) ? Number(s) : d);
  if (page === 'start') return { page, scene: Math.max(1, Math.min(8, num(a, 1))) };
  if (page === 'more') {
    const topic = ORDER.find((x) => x === a);
    return topic ? { page, topic, fig: Math.max(1, Math.min(TOPICS[topic].figs.length, num(b, 1))) } : { page, fig: 1 };
  }
  if (page === 'pick') return { page, id: a === 'mesh' ? 'mesh' : 'elem', step: Math.max(1, Math.min(5, num(b, 1))) };
  if (page === 'ch') return { page, ch: Math.max(0, Math.min(16, num(a, 0))), scene: Math.max(1, num(b, 1)) };
  if (page === 'doc') {
    try {
      return { page, tab: decodeURIComponent(hash.replace(/^#doc-?/, '')) };
    } catch {
      return { page, tab: '' };
    }
  }
  return { page: 'top' };
}

/** 行き先へ移る(履歴に残る) */
export function go(path: string) {
  window.location.hash = path;
}
/** 画面が知っている、いまの URL の #。これと違えば、移動の途中(まだ画面に伝わっていない) */
let known = typeof window === 'undefined' ? '' : window.location.hash;
/** 履歴を増やさずに、いまの場所だけを URL に書く。移動の途中なら、行き先を上書きしないように何もしない */
export function mark(path: string) {
  if (window.location.hash !== known || known === `#${path}`) return;
  try {
    window.history.replaceState(null, '', `#${path}`);
  } catch {
    return; // 埋め込みの中など、書けない所では何もしない
  }
  known = window.location.hash;
}

const subscribe = (f: () => void) => {
  const on = () => {
    known = window.location.hash;
    f();
  };
  window.addEventListener('hashchange', on);
  return () => window.removeEventListener('hashchange', on);
};
export const useHash = () => useSyncExternalStore(subscribe, () => window.location.hash);
