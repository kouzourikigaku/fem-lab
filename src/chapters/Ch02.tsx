import { CHAPTERS } from '../chapters.ts';
import { SCENES1, SEG1 } from '../stages/Stage1.tsx';
import { ChapterStory } from './ChapterStory.tsx';

/** 02章 FEM の基本原理(旧映像1 の場面 + 新しい場面) */
export default function Ch02() {
  return (
    <ChapterStory
      ch={CHAPTERS[1]}
      segments={[SEG1]}
      scenes={SCENES1.slice(0, 9).map((text, at) => ({ text, seg: 0, at, cond: '弾性・小さな変形(線形静的)' }))}
      lab={{ seg: 0, at: 9, text: SCENES1[9], cond: '弾性・小さな変形(線形静的)' }}
      hint="変形は見やすく誇張しています(色と倍率は計算値)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="(仮)"
    />
  );
}
