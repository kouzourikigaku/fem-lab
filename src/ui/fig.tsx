import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { FigShow } from '../three/fig.ts';

/** 図に重ねる HTML の部品(札・押せる数値・つかむ点・求め方の窓)。はじめて・くわしくで共通 */
/** 図の中の数値を押したときに出す「求め方」。記号は使わず、言葉と数だけで書く */
export interface How {
  title: string;
  /** 与えた値(計算していない値)か */
  given?: boolean;
  steps: [string, string][];
  note?: string;
  /** 窓の左上の言葉(既定は「求め方」「与えた値」) */
  label?: string;
}

/** 図の点に付いて動く札。show の anchors[id] の位置に、毎フレーム合わせる(place) */
export function At({ id, dx = 0, dy = 0, children, className = '' }: { id: string; dx?: number; dy?: number; children: ReactNode; className?: string }) {
  return (
    <div data-at={id} data-dx={dx} data-dy={dy} className={`absolute left-0 top-0 whitespace-nowrap ${className}`} style={{ visibility: 'hidden' }}>
      {children}
    </div>
  );
}
export function place(root: HTMLElement | null, show: FigShow) {
  if (!root) return;
  const W = root.clientWidth;
  const H = root.clientHeight;
  for (const el of root.querySelectorAll<HTMLElement>('[data-at]')) {
    const a = show.anchors[el.dataset.at!];
    const p = a && show.toScreen(a);
    if (!p) {
      el.style.visibility = 'hidden';
      continue;
    }
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    // 札の真ん中を点に合わせ、dx・dy(px)だけずらす。画面の外にはみ出さない
    const x = Math.max(6, Math.min(W - w - 6, p.x - w / 2 + Number(el.dataset.dx)));
    const y = Math.max(6, Math.min(H - h - 38, p.y - h / 2 + Number(el.dataset.dy)));
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    el.style.visibility = 'visible';
  }
  const grip = root.querySelector<HTMLElement>('[data-grip]');
  const hd = show.handle;
  if (grip) {
    const p = hd && show.toScreen(hd.p ?? hd.a.clone().lerp(hd.b, hd.t));
    if (p) {
      grip.style.transform = `translate(${(p.x - 26).toFixed(1)}px, ${(p.y - 26).toFixed(1)}px)`;
      grip.style.visibility = 'visible';
      // 「つかんで動かす」が画面の端で切れないように寄せる
      const hint = grip.querySelector<HTMLElement>('[data-hint]');
      if (hint) hint.style.marginLeft = `${(Math.max(hint.offsetWidth / 2 + 6, Math.min(W - hint.offsetWidth / 2 - 6, p.x)) - p.x).toFixed(1)}px`;
    } else grip.style.visibility = 'hidden';
  }
  const track = root.querySelector<SVGLineElement>('[data-track]');
  if (track) {
    const a = hd && show.toScreen(hd.a);
    const b = hd && show.toScreen(hd.b);
    if (a && b) for (const [k, n] of [['x1', a.x], ['y1', a.y], ['x2', b.x], ['y2', b.y]] as const) track.setAttribute(k, n.toFixed(1));
    track.style.visibility = a && b ? 'visible' : 'hidden';
  }
}

const TONE: Record<string, string> = {
  ink: 'border-ink/40 text-ink',
  comp: 'border-comp text-comp',
  tens: 'border-tens text-tens',
  yield: 'border-yield text-yield',
  dim: 'border-studio-600 text-ink-dim',
};
/** 押すと求め方が出る数値 */
export function Num({ h, tone = 'ink', big, children, ask }: { h: How; tone?: string; big?: boolean; children: ReactNode; ask: (h: How) => void }) {
  return (
    <button
      data-num
      onClick={() => ask(h)}
      className={`num pointer-events-auto rounded-full border bg-white/95 font-bold shadow-sm ${big ? 'px-3 py-1 text-[17px] sm:text-[19px]' : 'px-2.5 py-0.5 text-[14px] sm:text-[15px]'} ${TONE[tone]}`}
    >
      <span className="border-b border-dotted border-current">{children}</span>
    </button>
  );
}
export const Tag = ({ children, tone = 'dim' }: { children: ReactNode; tone?: string }) => (
  <span className={`rounded-md bg-white/90 px-2 py-0.5 text-[13px] font-bold sm:text-[14px] ${TONE[tone]}`}>{children}</span>
);

/** つかむ点。図の中の線(handle の a〜b)に沿って動かす。矢印キーでも動く */
export function Grip(p: { show: RefObject<FigShow | null>; vertical?: boolean; label: string; text: string; t: number; hint: boolean; hintText?: string; onMove: (t: number) => void; onStep?: (dir: number) => void; onEnd?: () => void }) {
  const drag = useRef<{ x: number; y: number; t: number } | null>(null);
  const move = (e: { clientX: number; clientY: number }) => {
    const s = p.show.current;
    const d = drag.current;
    if (!s?.handle || !d) return;
    const a = s.toScreen(s.handle.a);
    const b = s.toScreen(s.handle.b);
    if (!a || !b) return;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    // 画面で短い線は、指を 90 px 動かして端まで。細かく合わせられるようにする
    const len = Math.max(1, Math.hypot(vx, vy));
    const reach = Math.max(90, len);
    const t = d.t + ((e.clientX - d.x) * vx + (e.clientY - d.y) * vy) / (len * reach);
    // 端の 5 px は、端に合わせる
    const near = 5 / reach;
    p.onMove(t < near ? 0 : t > 1 - near ? 1 : t);
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    p.onEnd?.();
  };
  return (
    <div
      data-grip
      role="slider"
      tabIndex={0}
      aria-label={p.label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p.t * 100)}
      aria-valuetext={p.text}
      aria-orientation={p.vertical ? 'vertical' : 'horizontal'}
      className="pointer-events-auto absolute left-0 top-0 z-20 flex h-[52px] w-[52px] cursor-grab touch-none select-none items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-gold/50 active:cursor-grabbing"
      style={{ visibility: 'hidden' }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, t: p.show.current?.handle?.t ?? p.t };
      }}
      onPointerMove={(e) => drag.current && move(e)}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        // 縦の点は上下、横の点は左右の矢印キー。画面で動く向きと合わせる
        const h = p.show.current?.handle;
        const [fwd, rev] = p.vertical ? ['ArrowDown', 'ArrowUp'] : ['ArrowRight', 'ArrowLeft'];
        const k = e.key === fwd ? 1 : e.key === rev ? -1 : 0;
        if (!k || !h) return;
        e.preventDefault();
        const dir = (p.vertical ? h.b.y > h.a.y : h.b.x < h.a.x) ? -k : k;
        if (p.onStep) p.onStep(dir);
        else p.onMove(Math.max(0, Math.min(1, h.t + dir * 0.05)));
        p.onEnd?.();
      }}
    >
      {p.hint && <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-gold/35 [animation-duration:1.6s] motion-reduce:animate-none" aria-hidden />}
      <span className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-white bg-gold text-[13px] font-bold leading-none text-white shadow-lg" aria-hidden>
        {p.vertical ? <span className="text-center text-[11px] leading-[0.95]">▲<br />▼</span> : '◀▶'}
      </span>
      {p.hint && <span data-hint className="pointer-events-none absolute left-1/2 top-[54px] -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-2.5 py-0.5 text-[13px] font-bold text-white">{p.hintText ?? 'つかんで動かす'}</span>}
    </div>
  );
}

export function HowSheet({ h, onClose }: { h: How; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      from?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={h.title} data-how className="telop max-h-[80dvh] w-full max-w-[520px] overflow-y-auto rounded-t-2xl bg-white px-5 pb-6 pt-4 shadow-2xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-[13px] font-bold text-gold">{h.label ?? (h.given ? '与えた値' : '求め方')}</p>
        <h2 className="num text-[20px] font-bold leading-snug">{h.title}</h2>
        <dl className="mt-3 space-y-2.5">
          {h.steps.map(([a, b]) => (
            <div key={a} className="border-l-4 border-studio-600 pl-3">
              <dt className="text-[13px] font-bold text-ink-dim">{a}</dt>
              <dd className="num text-[16px] leading-relaxed">{b}</dd>
            </div>
          ))}
        </dl>
        {h.note && <p className="mt-3 text-[14px] leading-relaxed text-ink-dim">{h.note}</p>}
        <button ref={ref} onClick={onClose} className="mt-4 h-11 w-full rounded-xl border border-studio-600 text-[15px] font-bold">
          閉じる
        </button>
      </div>
    </div>
  );
}
