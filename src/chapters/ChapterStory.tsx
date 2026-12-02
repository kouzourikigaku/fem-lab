import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import type { ShowBase } from '../three/kit.ts';
import type { Chapter } from '../chapters.ts';
import { CH_Q, CHAPTERS, FLOW, REVIEW_Q } from '../chapters.ts';
import { StoryShell, openDerivation, useShow, type SceneText } from '../ui/Story.tsx';
import { CASE_SEC, SECS } from '../doc/CaseReport.tsx';
import { Quiz } from '../ui/Quiz.tsx';

/**
 * 章の映像の共通部品。章は、いくつかの 3D の舞台(segment)の場面を並べて作る。
 * 前の版の映像の場面は、その映像の「アダプター」(Show の作り方・カード・横の欄・実験室)を通して呼ぶ。
 * 場面が別の舞台へ移るときは、キャンバスごと作り直す(前の舞台は useShow の後始末で止まる)。
 */

/** 3D の舞台と、その場面に重ねるカードなど。at はその舞台の場面の番号(前の版の映像なら、その映像の場面の順) */
export interface Segment<I = any> {
  make: (c: HTMLCanvasElement) => ShowBase & { info?: unknown; lab?: unknown };
  /** 舞台の場面を選ぶ(前の版の映像の場面の順 → 舞台の中の番号) */
  setScene: (s: ShowBase, at: number) => void;
  /** 舞台から画面の数字を読む */
  read: (s: ShowBase) => I;
  same: (a: I, b: I) => boolean;
  info0: I;
  overlay?: (at: number, info: I) => ReactNode;
  side?: (at: number, info: I) => ReactNode;
  /** 実験室(実験室の場面のときだけ使う)。show は舞台への参照 */
  Lab?: (props: { show: RefObject<ShowBase | null>; info: I }) => ReactNode;
}

export interface ChapterScene {
  text: SceneText;
  seg: number;
  at: number;
  /** 舞台の横の欄の前に足す物 */
  side?: ReactNode;
  /** 舞台の横の欄を出さない(章の文と合わない所を外す) */
  noSegSide?: boolean;
  cond?: string;
}

/** 章のはじめの場面の横に出す「この章で身につけること」 */
export function GoalCard({ ch }: { ch: Chapter }) {
  return (
    <div className="rounded-xl border border-studio-600 bg-white px-3 py-2">
      <p className="text-[13px] font-bold">この章で身につけること</p>
      <p className="mt-0.5 text-[13.5px] leading-snug">{ch.goal}</p>
    </div>
  );
}

/**
 * 章の頭の帯: 解析1本の流れ(6つの分野)の全体と、この章の現在地。0章の地図につなぐ
 */
export function WhereStrip({ ch }: { ch: Chapter }) {
  if (ch.no === 0) return null;
  return (
    <div data-where className="mt-1 flex flex-wrap items-center gap-x-0.5 gap-y-0.5 rounded-xl border border-studio-600 bg-white px-1.5 py-1 text-[11px] leading-tight sm:px-2 sm:text-[11.5px] lg:flex-nowrap">
      <button
        onClick={() => window.dispatchEvent(new CustomEvent('open-chapter', { detail: 0 }))}
        className="order-last ml-0.5 shrink-0 rounded-md border border-comp/50 px-1 py-0.5 font-bold text-comp sm:order-none sm:ml-0 sm:mr-1 sm:px-1.5"
        title="0章 FEM 解析の全体像"
      >
        <span className="hidden sm:inline">0章 </span>地図
      </button>
      {FLOW.map((f, n) => {
        const on = f.field === ch.field;
        return (
          <span key={f.field} className="flex shrink-0 items-center whitespace-nowrap">
            {n > 0 && <span className="hidden px-0.5 text-studio-600 sm:inline" aria-hidden>›</span>}
            <span title={f.what} aria-current={on ? 'step' : undefined} className={`rounded-md px-1 py-0.5 ${on ? 'bg-comp font-bold text-white' : 'text-ink-dim'}`}>
              {'①②③④⑤⑥'[n]} {f.verb}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** 語りの欄の下端の小さな行: この章が答えるレビューの問い・事例の報告書の節・確認問題 */
export function ChapterLinks({ ch }: { ch: Chapter }) {
  if (ch.no === 0) return null;
  const named = (CH_Q[ch.no] ?? []).filter((q) => q > 0).map((q) => REVIEW_Q[q - 1]);
  const sec = ch.no === 16 ? { id: 'cs', no: '§1〜§9' } : SECS.find((s) => s.id === CASE_SEC[ch.no]);
  const link = 'whitespace-nowrap font-bold text-comp underline';
  return (
    <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-1 text-xs">
      <span className="whitespace-nowrap text-ink-dim" title={named.map((q) => `問${q.no} ${q.q}`).join(' / ')}>
        答える問い: <b className="text-ink">{named.length ? named.map((q) => `問${q.no} ${q.short}`).join('・') : '土台(FEM の仕組み)'}</b>
      </span>
      {sec && (
        <button onClick={() => openDerivation(sec.id)} className={link}>
          事例の報告書 {sec.no} ›
        </button>
      )}
      <button onClick={() => document.getElementById('quiz')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className={link}>
        確認問題 ▼
      </button>
    </p>
  );
}

const numSame = (a: Record<string, unknown>, b: Record<string, unknown>) => {
  for (const k in a) {
    const x = a[k];
    const y = b[k];
    if (typeof x === 'number' && typeof y === 'number') {
      if (Math.abs(x - y) > 0.004 * Math.max(1, Math.abs(x))) return false;
    } else if (x !== y) return false;
  }
  return true;
};
/** 数字を少しの差なら同じとみなす比べ方(アダプターの same の既定に使う) */
export const nearlySame = (a: unknown, b: unknown) => numSame(a as Record<string, unknown>, b as Record<string, unknown>);

function Stage(props: {
  ch: Chapter;
  seg: Segment;
  scenes: ChapterScene[];
  scene: number;
  total: number;
  lab?: { seg: number; at: number; text: SceneText; cond?: string };
  go: (n: number) => void;
  hint: string;
  note: string;
}) {
  const { seg, scenes, scene, lab } = props;
  const isLab = !!lab && scene === props.total - 1;
  const cur = isLab ? { text: lab!.text, seg: lab!.seg, at: lab!.at, cond: lab!.cond } : scenes[scene];
  const [info, setInfo] = useState(seg.info0);
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const s = seg.make(c);
      seg.setScene(s, cur.at);
      return s;
    },
    (s) => {
      const i = seg.read(s);
      setInfo((o: unknown) => (seg.same(o, i) ? o : i));
    },
  );
  // 同じ舞台の中で場面が変わったら、舞台の場面を選び直す(最初の場面は make の中で選んでいる)
  useEffect(() => {
    if (show.current) seg.setScene(show.current, cur.at);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.at]);
  const sc = !isLab ? scenes[scene] : null;
  return (
    <>
    <WhereStrip ch={props.ch} />
    <StoryShell
      scene={scene}
      total={props.total}
      text={cur.text}
      onScene={props.go}
      canvasRef={canvasRef}
      capRef={capRef}
      cond={cur.cond}
      overlay={seg.overlay?.(cur.at, info)}
      hint={props.hint}
      note={props.note}
      last={props.ch.no === CHAPTERS[CHAPTERS.length - 1].no}
      foot={<ChapterLinks ch={props.ch} />}
      side={
        <>
          {scene === 0 && <GoalCard ch={props.ch} />}
          {sc?.side}
          {!sc?.noSegSide && seg.side?.(cur.at, info)}
        </>
      }
      // 章に実験室があれば、どの舞台の場面でも lab を渡す(ボタンの文と場面の点の印をそろえる)。中身は実験室の場面でだけ出る
      lab={lab ? isLab && seg.Lab ? <seg.Lab show={show} info={info} /> : <></> : undefined}
    />
    </>
  );
}

export function ChapterStory(props: {
  ch: Chapter;
  segments: Segment[];
  scenes: ChapterScene[];
  /** 最後の場面(実験室) */
  lab?: { seg: number; at: number; text: SceneText; cond?: string };
  hint: string;
  note: string;
  /** 最初に開く場面(補足のリンクから途中の場面へ飛ぶとき) */
  start?: number;
}) {
  const total = props.scenes.length + (props.lab ? 1 : 0);
  const [scene, setScene] = useState(Math.max(0, Math.min(total - 1, props.start ?? 0)));
  const go = (n: number) => setScene(Math.max(0, Math.min(total - 1, n)));
  const segNo = props.lab && scene === total - 1 ? props.lab.seg : props.scenes[scene].seg;
  // 舞台が変わるときはキャンバスごと作り直す
  return (
    <>
      <Stage key={segNo} {...props} seg={props.segments[segNo]} scene={scene} total={total} go={go} />
      <Quiz ch={props.ch.no} go={go} />
    </>
  );
}
