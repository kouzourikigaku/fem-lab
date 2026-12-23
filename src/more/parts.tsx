import katex from 'katex';
import { useEffect, useMemo, useRef, useState, type ReactNode, useLayoutEffect } from 'react';
import type { How } from '../ui/fig.tsx';

/** くわしく の題で共通の部品 */

/** 図とグラフの色: 圧縮・操作 = 青、引張 = 橙、限界 = 赤、つかむ点・目印 = 紫 */
export const COL = { comp: '#0b6fc2', tens: '#c2410c', red: '#e11d48', gold: '#6d28d9', dim: '#94a3b8' };

/** 数と単位のあいだで改行しないようにする */
export const nb = (t: string) => t.replace(/(\d) (?=倍|mm|kN|m\b)/g, '$1\u00a0').replace(/約 (?=\d)/g, '約\u00a0');

/** 記号を押すと説明が出る式。記号は \htmlData{sym=名前}{…} で囲む(s() を使う) */
export const s = (name: string, tex: string) => String.raw`\htmlData{sym=${name}}{${tex}}`;
export function SymTex({ tex, syms, ask }: { tex: string; syms: Record<string, How>; ask: (h: How) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // \qquad で並べた式は、狭い画面では1つずつ改行する。1つの式の途中では折らない
  const html = useMemo(() => {
    const one = (t: string) => katex.renderToString(t, { displayMode: false, throwOnError: false, strict: false, trust: (c) => c.command === '\\htmlData' });
    return tex.split('\\qquad').map((t) => `<span class="inline-block whitespace-nowrap px-3 py-1">${one(t)}</span>`).join('');
  }, [tex]);
  useEffect(() => {
    for (const el of ref.current?.querySelectorAll<HTMLElement>('[data-sym]') ?? []) {
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', `${syms[el.dataset.sym!]?.title} の説明`);
    }
  }, [html, syms]);
  const open = (e: { target: EventTarget }) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sym]');
    const h = el && syms[el.dataset.sym!];
    if (h) ask(h);
  };
  return (
    <div
      ref={ref}
      className="sym-tex my-2 overflow-x-auto rounded-xl bg-studio-800 px-1 py-2 text-center text-[19px] sm:text-[21px]"
      onClick={open}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        open(e);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/** 折りたたみ */
export function Fold({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <details id={id} className="group rounded-2xl border border-studio-600 bg-white">
      <summary className="flex min-h-[56px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 text-[17px] font-bold sm:px-6 [&::-webkit-details-marker]:hidden">
        <span className="jp">{title}</span>
        <span aria-hidden className="text-[15px] text-comp transition-transform group-open:rotate-180">▼</span>
      </summary>
      <div className="space-y-3 px-4 pb-5 text-[16px] leading-[1.8] sm:px-6">{children}</div>
    </details>
  );
}

export interface GraphLine {
  pts: [number, number][];
  color: string;
  width?: number;
  dash?: string;
  opacity?: number;
}
/** グラフの札。右ぞろえ・左ぞろえで置いて、左右へはみ出す分は内へ戻す */
function Placed({ x, y, right, w, children }: { x: number; y: number; right: boolean; w: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    const n = el.offsetWidth;
    el.style.left = `${Math.max(3, Math.min(w - n - 3, right ? x - n : x))}px`;
  });
  return <div ref={ref} className="absolute whitespace-nowrap" style={{ top: y }}>{children}</div>;
}
/** 図の右に重ねるグラフ。縦・横の題には、押せる数値を置ける */
export function Graph(p: {
  xMax: number;
  /** 横軸・縦軸の始まり(既定 0) */
  xMin?: number;
  yMin?: number;
  yMax: number;
  xTicks: [number, string][];
  yTicks: [number, string][];
  lines: GraphLine[];
  dots?: { at: [number, number]; color: string; r?: number }[];
  /** 点に付ける札。right = 札の右端を点に合わせる。dyLow = 背の低いグラフでの縦のずれ */
  marks?: { at: [number, number]; dx?: number; dy?: number; dyLow?: number; right?: boolean; node: ReactNode }[];
  yTitle: ReactNode;
  xTitle: ReactNode;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [[w, h], setSize] = useState([0, 0]);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setSize([el.clientWidth, el.clientHeight]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // 横長の所では、値を左の列に置いて、線の図を高く使う
  const wide = w > h * 1.7;
  const col = wide ? Math.min(210, Math.max(136, w * 0.33)) : 0;
  const [l, r, t, b] = wide ? [col + 36, 16, 14, 26] : [34, 14, 44, 64];
  const [x0, y0] = [p.xMin ?? 0, p.yMin ?? 0];
  const X = (x: number) => l + ((x - x0) / (p.xMax - x0)) * (w - l - r);
  const Y = (y: number) => h - b - ((y - y0) / (p.yMax - y0)) * (h - t - b);
  const clip = `g${p.label.length}`;
  return (
    <div ref={ref} className="absolute inset-0">
      {w > 60 && h > 100 && (
        <svg width={w} height={h} className="block" role="img" aria-label={p.label}>
          <clipPath id={clip}>
            <rect x={l - 6} y={t - 6} width={w - l - r + 12} height={h - t - b + 12} />
          </clipPath>
          {p.yTicks.map(([v, n]) => (
            <g key={n}>
              <line x1={l} x2={w - r} y1={Y(v)} y2={Y(v)} stroke="#cbd5e3" strokeWidth={v === 0 ? 1.5 : 1} />
              <text x={l - 7} y={Y(v) + 4.5} textAnchor="end" fontSize={13} fill="#55637b" className="num">{n}</text>
            </g>
          ))}
          {p.xTicks.map(([v, n]) => (
            <text key={n} x={X(v)} y={h - b + 18} textAnchor="middle" fontSize={13} fill="#55637b" className="num">{n}</text>
          ))}
          <line x1={l} x2={l} y1={t} y2={h - b} stroke="#94a3b8" strokeWidth={1.5} />
          <g clipPath={`url(#${clip})`}>
            {p.lines.map((q, i) => (
              <polyline key={i} points={q.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')} fill="none" stroke={q.color} strokeWidth={q.width ?? 3} strokeDasharray={q.dash} strokeOpacity={q.opacity ?? 1} strokeLinejoin="round" strokeLinecap="round" />
            ))}
          </g>
          {p.dots?.map((d, i) => (
            <circle key={i} cx={X(d.at[0])} cy={Y(d.at[1])} r={d.r ?? 6} fill={d.color} stroke="#fff" strokeWidth={2} />
          ))}
        </svg>
      )}
      <div className={wide ? 'absolute left-1.5 top-2.5 flex flex-col items-start gap-1.5 whitespace-nowrap' : 'contents'} style={wide ? { width: col } : undefined}>
        <div className={wide ? '' : 'absolute left-1 top-1.5'}>{p.yTitle}</div>
        <div className={wide ? '' : 'absolute bottom-1.5 right-2'}>{p.xTitle}</div>
      </div>
      {w > 60 &&
        p.marks?.map((m, i) => {
          const right = m.right ?? X(m.at[0]) > l + 0.55 * (w - l - r);
          const dy = (h - t - b < 130 ? m.dyLow : undefined) ?? m.dy ?? 0;
          return (
            <Placed key={i} x={X(m.at[0]) + (right && !m.right ? -(m.dx ?? 0) : (m.dx ?? 0))} y={Math.max(2, Y(m.at[1]) + dy)} right={right} w={w}>{m.node}</Placed>
          );
        })}
    </div>
  );
}
