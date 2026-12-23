import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { go } from '../route.ts';
import { resetView } from '../three/view.ts';
import { Key, useShow } from '../ui/Story.tsx';
import { P_MAX, P_MIN, StartShow, VALUES0, V_MAX, type Values } from './StartShow.ts';
import { how, type How } from './how.ts';
import { ALLOW, FY, LOAD, PLATE_M, P_ULT, R_NG, balance, maxStress, meshCount, plateStep, pushBack, stepAt, stressAt } from './model.ts';
import { loadSaved, save } from './saved.ts';
import { ASKS, PICKS, START } from './scenes.ts';

const N = START.length;
const f0 = (x: number) => Math.round(x).toLocaleString('ja-JP');

/** その場面の操作を終えたか */
function finished(scene: number, v: Values, opened: number[]) {
  if (scene === 1) return v.pick !== null;
  if (scene === 2) return v.nx >= 12;
  if (scene === 3) return Math.abs(v.v - balance(0)) < 0.03;
  // なぞった範囲に、真ん中か端(いちばん大きい所)が入った
  if (scene === 4) return !!v.seen && ((v.seen[0] <= 0.5 && v.seen[1] >= 0.5) || v.seen[0] < 0.02 || v.seen[1] > 0.98);
  if (scene === 5) return v.r > R_NG;
  if (scene === 6) return v.m >= 5;
  if (scene === 7) return v.P > P_ULT;
  return opened.length === ASKS.length;
}

/** 図の点に付いて動く札。show の anchors[id] の位置に、毎フレーム合わせる(place) */
function At({ id, dx = 0, dy = 0, children, className = '' }: { id: string; dx?: number; dy?: number; children: ReactNode; className?: string }) {
  return (
    <div data-at={id} data-dx={dx} data-dy={dy} className={`absolute left-0 top-0 whitespace-nowrap ${className}`} style={{ visibility: 'hidden' }}>
      {children}
    </div>
  );
}
function place(root: HTMLElement | null, show: StartShow) {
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
function Num({ h, tone = 'ink', big, children, ask }: { h: How; tone?: string; big?: boolean; children: ReactNode; ask: (h: How) => void }) {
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
const Tag = ({ children, tone = 'dim' }: { children: ReactNode; tone?: string }) => (
  <span className={`rounded-md bg-white/90 px-2 py-0.5 text-[13px] font-bold sm:text-[14px] ${TONE[tone]}`}>{children}</span>
);

/** つかむ点。図の中の線(handle の a〜b)に沿って動かす。矢印キーでも動く */
function Grip(p: { show: RefObject<StartShow | null>; vertical?: boolean; label: string; text: string; t: number; hint: boolean; hintText?: string; onMove: (t: number) => void; onStep?: (dir: number) => void; onEnd?: () => void }) {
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
    const t = d.t + ((e.clientX - d.x) * vx + (e.clientY - d.y) * vy) / Math.max(1, vx * vx + vy * vy);
    p.onMove(Math.max(0, Math.min(1, t)));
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
      {p.hint && <span className="absolute inset-0 animate-ping rounded-full bg-gold/35 [animation-duration:1.6s] motion-reduce:animate-none" aria-hidden />}
      <span className="flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-white bg-gold text-[13px] font-bold leading-none text-white shadow-lg" aria-hidden>
        {p.vertical ? <span className="text-center text-[11px] leading-[0.95]">▲<br />▼</span> : '◀▶'}
      </span>
      {p.hint && <span data-hint className="pointer-events-none absolute left-1/2 top-[54px] -translate-x-1/2 whitespace-nowrap rounded-full bg-gold px-2.5 py-0.5 text-[13px] font-bold text-white">{p.hintText ?? 'つかんで動かす'}</span>}
    </div>
  );
}

/** 応力の棒: いまの値と、比べる線 */
function Gauge({ value, limit, limitName, max, ask, h, hl, tone }: { value: number; limit: number; limitName: string; max: number; ask: (h: How) => void; h: How; hl: How; tone: string }) {
  const over = value > limit;
  return (
    <div className="w-full">
      <div className="flex items-baseline justify-between gap-2">
        <Num h={h} ask={ask} tone={over ? 'yield' : tone} big>
          {f0(value)} N/mm²
        </Num>
        <Num h={hl} ask={ask} tone="dim">
          {limitName} {limit}
        </Num>
      </div>
      <div className="relative mt-2 h-3.5 rounded-full bg-studio-700">
        <div className={`h-full rounded-full ${over ? 'bg-yield' : tone === 'comp' ? 'bg-comp' : 'bg-tens'}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
        <div className="absolute -inset-y-1 w-[3px] rounded bg-ink" style={{ left: `${(limit / max) * 100}%` }} />
      </div>
    </div>
  );
}

/** 細かさと穴の縁の値の記録(触った段だけ点を打つ) */
function Settle({ m, seen }: { m: number; seen: number[] }) {
  const w = 300;
  const h = 96;
  const X = (i: number) => 34 + (i / (PLATE_M.length - 1)) * (w - 52);
  const Y = (v: number) => h - 22 - ((v - 0.7) / 2.8) * (h - 32);
  const pts = [...seen].sort((a, b) => a - b);
  return (
    <div>
    <p className="text-[14px] font-bold text-tens">穴のふちは、まわりの何倍か</p>
    <svg viewBox={`0 0 ${w} ${h}`} className="block w-full max-w-[340px]" role="img" aria-label={`細かさを変えた記録。いまは ${plateStep(m).peak.toFixed(2)} 倍`}>
      {[1, 2, 3].map((v) => (
        <g key={v}>
          <line x1={34} x2={w - 8} y1={Y(v)} y2={Y(v)} stroke="#cbd5e3" />
          <text x={28} y={Y(v) + 4.5} textAnchor="end" fontSize={13} fill="#55637b">
            {v}倍
          </text>
        </g>
      ))}
      <polyline points={pts.map((i) => `${X(i)},${Y(plateStep(i).peak)}`).join(' ')} fill="none" stroke="#c2410c" strokeWidth={2.5} />
      {pts.map((i) => (
        <circle key={i} cx={X(i)} cy={Y(plateStep(i).peak)} r={i === m ? 6 : 3.5} fill={i === m ? '#6d28d9' : '#c2410c'} />
      ))}
      <text x={34} y={h - 3} fontSize={13} fill="#55637b">
        粗い
      </text>
      <text x={w - 8} y={h - 3} textAnchor="end" fontSize={13} fill="#55637b">
        細かい
      </text>
    </svg>
    </div>
  );
}

function HowSheet({ h, onClose }: { h: How; onClose: () => void }) {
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
        <p className="text-[13px] font-bold text-gold">{h.given ? '与えた値' : '求め方'}</p>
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

const btn = 'h-12 whitespace-nowrap rounded-xl px-5 text-[15px] font-bold';

export default function Start({ scene }: { scene: number }) {
  const [v, setV] = useState<Values>(() => ({ ...VALUES0, pick: null }));
  const [opened, setOpened] = useState<number[]>([]);
  const [steps, setSteps] = useState<number[]>([0]);
  const [touched, setTouched] = useState(false);
  const [got, setGot] = useState(false);
  const [sheet, setSheet] = useState<How | null>(null);
  const [saved, setSaved] = useState(loadSaved);
  const layer = useRef<HTMLDivElement>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const s = new StartShow(c);
      s.setScene(sceneRef.current);
      return s;
    },
    (s) => {
      place(layer.current, s);
      // 場面3で指を離した後は、舞台の側が値を動かす
      setV((o) => (Math.abs(o.v - s.v.v) > 0.004 || (!s.released && o.v !== s.v.v) ? { ...o, v: s.v.v } : o));
    },
  );
  useEffect(() => {
    resetView();
  }, []);

  // 場面が変わったら、操作を最初の状態へ
  useEffect(() => {
    const init: Values = { ...VALUES0, pick: scene === 1 ? null : loadSaved().pick };
    if (show.current) {
      show.current.v = { ...init };
      show.current.setScene(scene);
    }
    setV(init);
    setOpened([]);
    setSteps([0]);
    setTouched(false);
    setGot(false);
    setSheet(null);
    save({ last: scene });
    document.title = `${START[scene - 1].head} — FEMラボ はじめて ${scene}/${N}`;
  }, [scene, show]);

  const set = (p: Partial<Values>) => {
    setTouched(true);
    if (show.current) Object.assign(show.current.v, p);
    setV((o) => ({ ...o, ...p }));
  };

  /** 場面6: 細かさの段を変え、通った段を記録する */
  const refine = (to: number) => {
    const m = Math.max(0, Math.min(PLATE_M.length - 1, to));
    set({ m });
    setSteps((o) => {
      const next = new Set(o);
      for (let i = Math.min(m, v.m); i <= Math.max(m, v.m); i++) next.add(i);
      return next.size === o.length ? o : [...next];
    });
  };

  // 操作を終えたら、文を入れ替えて進みを残す。一度終えたら、その場面にいる間は戻さない
  const done = finished(scene, v, opened);
  useEffect(() => {
    if (!done || got) return;
    if (scene === 3 && show.current?.released) return; // 揺れている途中は待つ
    setGot(true);
    if (scene === 4 && show.current) {
      show.current.v.seen = [0, 1];
      setV((o) => ({ ...o, seen: [0, 1] }));
    }
    const d = loadSaved().done;
    if (!d.includes(scene)) save({ done: [...d, scene] });
    setSaved(loadSaved());
  }, [done, got, scene, show, v.v]);

  const sc = START[scene - 1];
  const ask = useCallback((h: How) => setSheet(h), []);
  const close = useCallback(() => setSheet(null), []);
  const text = got ? sc.got : scene === 6 && v.zoom ? sc.mid! : sc.ask;
  const s = stressAt(v.u, 0);
  const plate = plateStep(v.m);

  // 図の中の札
  let tags: ReactNode = null;
  let grip: ReactNode = null;
  let fig: ReactNode = null;
  if (scene === 1) {
    tags = (
      <>
        <At id="machine"><Num h={how.load()} ask={ask}>450 kN</Num></At>
        <At id="span" dy={-22}><Num h={how.span()} ask={ask} tone="dim">長さ 6 m</Num></At>
        {PICKS.map((n, i) => (
          <At key={n} id={`p${i}`} dy={18}>
            <button
              onClick={() => {
                set({ pick: i });
                save({ pick: i });
              }}
              aria-pressed={v.pick === i}
              className={`pointer-events-auto flex h-[52px] flex-col items-center justify-center rounded-2xl border-2 px-2.5 text-[13px] font-bold shadow sm:text-[14px] ${v.pick === i ? 'border-gold bg-gold text-white' : `border-gold bg-white/95 text-gold ${v.pick === null ? 'pick-pulse' : 'opacity-60'}`}`}
            >
              <span className="text-[16px] leading-none">{v.pick === i ? '✓' : '○'}</span>
              {n}
            </button>
          </At>
        ))}
      </>
    );
  } else if (scene === 2) {
    const m = meshCount(v.nx);
    tags = (
      <>
        <At id="elem"><Tag tone="ink">要素</Tag></At>
        <At id="node" dy={24}><Tag tone="comp">● 節点</Tag></At>
      </>
    );
    grip = <Grip show={show} label="切れ目の間隔" text={`長さの向きに ${v.nx} 個`} t={1 / v.nx} hint={!touched} onStep={(d) => set({ nx: Math.max(1, Math.min(24, v.nx - d * (v.nx >= 8 ? 2 : 1))) })} onMove={(t) => set({ nx: Math.max(1, Math.min(24, Math.round(1 / Math.max(0.03, t)))) })} />;
    fig = (
      <div className="flex items-baseline gap-3">
        <Num h={how.mesh(v.nx)} ask={ask} big>要素 {m.elems} 個</Num>
        <Num h={how.mesh(v.nx)} ask={ask} big tone="comp">節点 {m.nodes} 個</Num>
      </div>
    );
  } else if (scene === 3) {
    const F = pushBack(v.v);
    const word = got && Math.abs(v.v - balance(0)) < 0.03 ? 'つり合った' : F < LOAD ? 'まだ下がる' : '押し返しすぎ。戻る';
    tags = (
      <>
        <At id="load" dy={-16}><Num h={how.load()} ask={ask}>荷重 450 kN</Num></At>
        {F > 4 && <At id="back" dy={18}><Num h={how.back(v.v)} ask={ask} tone="comp">押し返す力 {f0(F)} kN</Num></At>}
        {v.v > 0.05 && <At id="v" dx={96}><Num h={how.defl(0)} ask={ask} tone="dim">{v.v.toFixed(1)} mm 下がった</Num></At>}
      </>
    );
    grip = (
      <Grip
        show={show}
        vertical
        label="真ん中を押し下げる量"
        text={`${v.v.toFixed(1)} mm、押し返す力 ${f0(F)} kN`}
        t={v.v / V_MAX}
        hint={!touched}
        onMove={(t) => {
          if (show.current) show.current.released = false;
          set({ v: t * V_MAX });
        }}
        onEnd={() => {
          if (show.current) show.current.released = true;
        }}
      />
    );
    fig = (
      <div className="w-full space-y-1.5">
        {([['荷重', LOAD, 'bg-ink'], ['押し返す力', F, 'bg-comp']] as const).map(([n, x, c]) => (
          <div key={n} className="flex items-center gap-2 text-[14px] font-bold">
            <span className="w-[84px] shrink-0">{n}</span>
            <span className="h-3.5 flex-1 rounded-full bg-studio-700">
              <span className={`block h-full rounded-full ${c}`} style={{ width: `${Math.min(100, (x / 900) * 100)}%` }} />
            </span>
          </div>
        ))}
        <p className={`text-[15px] font-bold ${word === 'つり合った' ? 'text-green-700' : 'text-ink-dim'}`}>{word === 'つり合った' ? '✓ ' : ''}{word}</p>
      </div>
    );
  } else if (scene === 4) {
    const a = Math.abs(s);
    const pk = v.pick;
    const hit = pk !== null && pk !== 1;
    tags = (
      <>
        <At id="load" dy={-16}><Num h={how.load()} ask={ask}>450 kN</Num></At>
        {touched && <At id="probe" dy={48}><Num h={how.stress(v.u)} ask={ask} tone={s > 0 ? 'tens' : 'comp'}>{f0(a)} N/mm²</Num></At>}
        {got && pk !== null && (
          <At id="pick" dx={pk === 2 ? 104 : 0} dy={-34}>
            <span className={`rounded-full border-2 px-2.5 py-1 text-[14px] font-bold ${hit ? 'border-green-700 bg-white text-green-700' : 'border-gold bg-white text-gold'}`}>
              あなたの予想: {hit ? '当たり' : 'ここは、ほぼ 0'}
            </span>
          </At>
        )}
      </>
    );
    grip = <Grip show={show} label="応力を見る場所" text={`左から ${(v.u * 6).toFixed(1)} m、${f0(a)} N/mm²`} t={v.u} hint={!touched} onMove={(t) => set({ u: t, seen: [Math.min(t, v.seen?.[0] ?? t, v.u), Math.max(t, v.seen?.[1] ?? t, v.u)] })} />;
    fig = <Gauge value={touched ? a : 0} limit={ALLOW} limitName="許す値" max={200} ask={ask} h={how.stress(v.u)} hl={how.allow()} tone={s > 0 ? 'tens' : 'comp'} />;
  } else if (scene === 5) {
    const x = maxStress(v.r);
    tags = (
      <>
        <At id="fix" dx={-10} dy={-42}><Tag tone={v.r < 0.04 ? 'ink' : 'dim'}>固定</Tag></At>
        <At id="pin" dx={44} dy={-20}><Tag tone={v.r > 0.96 ? 'ink' : 'dim'}>ピン</Tag></At>
        <At id="load" dy={-16}><Num h={how.load()} ask={ask}>450 kN</Num></At>
        <At id="joint"><Tag tone="ink">{v.r < 0.04 ? '上下の板も、柱につなぐ' : v.r < 0.96 ? '上下のつなぎを、弱くしていく' : '縦の板のボルトだけ'}</Tag></At>
        <At id="mid" dy={36}><Num h={how.defl(v.r)} ask={ask} tone="dim">たわみ {balance(v.r).toFixed(1)} mm</Num></At>
      </>
    );
    grip = <Grip show={show} label="端の回りやすさ" hintText="つかんで傾ける" text={`固定からピンへ ${Math.round(v.r * 100)}%、いちばん大きい応力 ${f0(x)} N/mm²`} t={v.r} hint={!touched} onMove={(t) => set({ r: t })} />;
    fig = (
      <>
        <Gauge value={x} limit={ALLOW} limitName="許す値" max={200} ask={ask} h={how.max(v.r)} hl={how.allow()} tone="tens" />
        <p className={`mt-1.5 text-[15px] font-bold ${x > ALLOW ? 'text-yield' : 'text-green-700'}`}>{x > ALLOW ? '✕ NG: 許す値を超えた' : '✓ OK: 許す値より小さい'}</p>
      </>
    );
  } else if (scene === 6) {
    if (!v.zoom)
      tags = (
        <>
          <At id="pull" dy={34}><Tag tone="tens">両側へ引っ張られる</Tag></At>
          <At id="hole">
            <button onClick={() => set({ zoom: true })} aria-label="直径 29 mm の穴に近づく" className="pick-pulse pointer-events-auto flex h-[52px] w-[52px] items-center justify-center rounded-full border-[3px] border-gold bg-transparent">
              <span className="absolute bottom-[56px] whitespace-nowrap rounded-full bg-gold px-3 py-1 text-[14px] font-bold text-white">直径 29 mm の穴に近づく</span>
            </button>
          </At>
        </>
      );
    else {
      tags = (
        <>
          <At id="peak" dy={-32} className="flex flex-col items-center">
            <Num h={how.peak(v.m)} ask={ask} tone="tens" big>穴のふち {plate.peak.toFixed(1)} 倍</Num>
            <span className="h-7 w-[3px] bg-tens" />
            <span className="-mt-0.5 block h-3 w-3 rounded-full border-2 border-white bg-tens" />
          </At>
          <At id="mean"><Num h={how.mean()} ask={ask} tone="dim">穴から離れた所 1 倍</Num></At>
        </>
      );
      grip = (
        <Grip
          show={show}
          label="穴のまわりの要素の角"
          text={`要素 ${plate.elems} 個、穴のふち ${plate.peak.toFixed(1)} 倍`}
          t={v.m / (PLATE_M.length - 1)}
          hint={v.m === 0 && steps.length === 1}
          hintText="穴へ寄せる"
          onStep={(d) => refine(v.m + d)}
          onMove={(t) => refine(stepAt(1 - t * 0.8))}
        />
      );
      fig = <Settle m={v.m} seen={steps} />;
    }
  } else if (scene === 7) {
    const x = maxStress(1, v.P);
    tags = (
      <>
        <At id="load" dy={v.P > 620 ? 40 : -40} dx={96}><Num h={how.load(v.P)} ask={ask}>荷重 {f0(v.P)} kN</Num></At>
        {v.P > 632 && <At id="linear" dy={-20}><Tag tone="ink">線形の答え</Tag></At>}
        {v.P > 632 && (
          <At id="real" dy={18}>
            <Num h={how.ult()} ask={ask} tone="yield">{v.P > P_ULT ? '降伏も入れると、もう持てない' : '降伏も入れた答え'}</Num>
          </At>
        )}
      </>
    );
    grip = <Grip show={show} vertical label="荷重の大きさ" text={`${f0(v.P)} kN、線形の応力 ${f0(x)} N/mm²`} t={(v.P - P_MIN) / (P_MAX - P_MIN)} hint={!touched} onMove={(t) => set({ P: P_MIN + t * (P_MAX - P_MIN) })} />;
    fig = (
      <>
        <Gauge value={x} limit={FY} limitName="降伏" max={400} ask={ask} h={how.linear(v.P)} hl={how.yield()} tone="tens" />
        <p className="mt-1.5 text-[14px] font-bold text-ink-dim">線形の答え(いちばん大きい応力)</p>
      </>
    );
  } else {
    tags = ASKS.map((a, i) => (
      <At key={a.name} id={`q${i}`}>
        <button
          onClick={() => {
            set({ q: i });
            setOpened((o) => (o.includes(i) ? o : [...o, i]));
          }}
          aria-pressed={v.q === i}
          className={`pointer-events-auto flex h-11 items-center gap-1.5 rounded-full border-2 px-3 text-[15px] font-bold shadow ${v.q === i ? 'border-gold bg-gold text-white' : opened.includes(i) ? 'border-gold/50 bg-white text-gold' : 'pick-pulse border-gold bg-white text-gold'}`}
        >
          <span className="num">{i + 1}</span>
          {a.name}
        </button>
      </At>
    ));
    const a = v.q !== null ? ASKS[v.q] : null;
    fig = a && (
      <div key={v.q} className="telop w-full rounded-xl border-l-4 border-gold bg-white px-3 py-2">
        <p className="text-[16px] font-bold leading-snug">
          {v.q! + 1}. {a.q}
        </p>
        <p className="mt-0.5 text-[14px] leading-snug text-ink-dim">{a.saw}</p>
      </div>
    );
  }

  return (
    <div className="start-page flex h-[100dvh] flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 px-2 sm:px-4">
        <button onClick={() => go('top')} aria-label="トップへ" className="h-10 whitespace-nowrap rounded-lg px-2 text-[14px] font-bold text-comp">
          ◀<span className="max-[380px]:hidden"> トップ</span>
        </button>
        <nav className="flex flex-1 items-center justify-center gap-0.5 sm:gap-1.5" aria-label="場面">
          {START.map((x, i) => {
            const n = i + 1;
            const on = n === scene;
            const ok = saved.done.includes(n);
            return (
              <button key={x.head} onClick={() => go(`start-${n}`)} aria-current={on ? 'step' : undefined} aria-label={`場面 ${n} ${x.head}${ok ? '(済み)' : ''}`} title={x.head} className="flex h-10 items-center px-0.5">
                <span className={`num flex h-7 items-center justify-center rounded-full text-[13px] font-bold ${on ? 'w-9 bg-comp text-white' : ok ? 'w-7 bg-comp/15 text-comp' : 'w-7 border border-studio-600 bg-white text-ink-dim'}`}>{n}</span>
              </button>
            );
          })}
        </nav>
        <span className="hidden w-[64px] text-right text-[13px] font-bold text-ink-dim sm:block">はじめて</span>
      </header>

      <div className="relative mx-0 min-h-0 flex-1 overflow-hidden border-y border-studio-600 sm:mx-4 sm:rounded-2xl sm:border">
        <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
        <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden">
          <svg className="absolute inset-0 h-full w-full" aria-hidden>
            <line data-track stroke="#6d28d9" strokeOpacity={scene === 3 || scene === 7 ? 0.45 : 0} strokeWidth={5} strokeLinecap="round" style={{ visibility: 'hidden' }} />
          </svg>
          {tags}
          {grip}
        </div>
        <p className="pointer-events-none absolute bottom-1 left-1.5 max-w-[72%] rounded-md bg-white/85 px-1.5 py-0.5 text-[13px] leading-tight text-ink-dim sm:left-2">{sc.cond}</p>
        {scene === 6 && v.zoom && (
          <button onClick={() => set({ zoom: false })} className="absolute right-1.5 top-1.5 h-9 rounded-lg border border-studio-600 bg-white/90 px-3 text-[13px] font-bold text-ink-dim">
            桁全体を見る
          </button>
        )}
        <button onClick={resetView} className="absolute bottom-1 right-1.5 h-9 rounded-lg bg-white/80 px-2 text-[13px] font-bold text-ink-dim" title="背景をなぞると回せます。元の向きに戻す">
          向きを戻す
        </button>
      </div>
      {/* 舞台の説明文は使わない(文は下の1か所だけ) */}
      <p ref={capRef} hidden />

      <section className="shrink-0 px-4 pb-[max(10px,env(safe-area-inset-bottom))] pt-2.5 sm:px-6 lg:grid lg:min-h-[148px] lg:grid-cols-[minmax(0,1fr)_340px_auto] lg:items-center lg:gap-8" data-panel>
        <div className="min-w-0">
          <h1 className="jp text-[20px] font-bold leading-snug sm:text-[24px]">{sc.head}</h1>
          <p key={`${scene}-${got}-${v.zoom}`} className="telop jp-text mt-0.5 min-h-[4.6em] text-[15.5px] leading-[1.55] sm:text-[17px] lg:min-h-[3.1em]" aria-live="polite">
            <Key text={text} />
          </p>
        </div>
        <div className="flex min-h-[72px] flex-col justify-center lg:min-h-[96px]">
          {fig}
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 lg:mt-0 lg:flex-col-reverse lg:items-stretch">
          {scene === N && got ? (
            <>
              <button onClick={() => go('doc-通しの事例')} className={`${btn} border border-comp bg-white text-comp`}>報告書を読む</button>
              <button onClick={() => go('ch-1-1')} className={`${btn} bg-comp text-white`}>くわしくへ ▶</button>
            </>
          ) : (
            <>
              <button onClick={() => go(scene === 1 ? 'top' : `start-${scene - 1}`)} className={`${btn} border border-studio-600 bg-white text-ink-dim`}>◀ 戻る</button>
              {scene < N && (
                <button onClick={() => go(`start-${scene + 1}`)} data-next data-done={got ? '1' : '0'} className={`${btn} px-8 ${got ? 'bg-comp text-white' : 'border border-comp bg-white text-comp'}`}>
                  次へ ▶
                </button>
              )}
            </>
          )}
        </div>
      </section>
      {sheet && <HowSheet h={sheet} onClose={close} />}
    </div>
  );
}
