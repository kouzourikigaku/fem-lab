import { CHAPTERS } from '../chapters.ts';
import { SCENES4, SEG4 } from '../stages/Stage4.tsx';
import { SCENES6, SEG6 } from '../stages/Stage5.tsx';
import { ChapterStory, type ChapterScene } from './ChapterStory.tsx';

const S4 = SCENES4;
const S6 = SCENES6;
const C4 = '片持ちの柱の二次解析の式(変形後の釣り合い、傾きは小さいとする)。弾性、降伏は入れていない';
const C6 = '簡略 GMNIA(真ん中の断面を繊維で解く)';
const C6_COL = '両端ピンの鋼の柱(H形の弱い向き)。曲がりは誇張';
const C6_LIN = '線形(弾性・微小変形)の応力だけ。座屈は計算に入っていない';
const C6_EIG = 'まっすぐで降伏しない理想の柱の計算。座屈の形の大きさは任意';
const C6_IMP = '弾性・大変形。はじめの曲がりは長さの 1/1000、残留応力は 0.3σy。曲がりは誇張';

const note = (t: string) => <p className="rounded-xl bg-studio-800 px-3 py-2 text-[12.5px] leading-snug">{t}</p>;

const scenes: ChapterScene[] = [
  { text: S4[0], seg: 0, at: 0, cond: C4 },
  { text: S4[1], seg: 0, at: 1, cond: C4, side: note('「押す力が根元を回す」は、この片持ちの柱の話です。両端を支えた柱や骨組みでは、押す力が部材の途中のたわみや骨組みの横のずれに掛かって、曲げを増やします。') },
  { text: S4[2], seg: 0, at: 2, cond: C4 },
  { text: S4[3], seg: 0, at: 3, cond: C4 },
  {
    text: {
      ...S4[4],
      head: '押された柱では、微小変位の解析は「小さく見積もる」',
    },
    seg: 0,
    at: 4,
    cond: C4,
    side: note('これは押す力がかかった柱の話です。引っぱられる部材や、大きくたわんで膜のように引っぱる板では、形の変化が逆に変形を抑えることもあります。「大変形にすれば必ず大きく出る」わけではありません。'),
  },
  {
    text: S4[5],
    seg: 0,
    at: 5,
    cond: C4,
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">P-Δ と P-δ</p>
        <p className="mt-0.5">P-Δ は骨組み全体(柱の頭)の横のずれ Δ による曲げ、P-δ は部材の途中のたわみ δ による曲げです。ビームの要素では、1部材を1要素にすると P-δ を取りこぼすことがあるので、要素の分け方と設定を確かめます。</p>
      </div>
    ),
  },
  { text: S6[0], seg: 1, at: 0, cond: C6_COL },
  { text: S6[1], seg: 1, at: 1, cond: C6_COL },
  { text: S6[2], seg: 1, at: 2, cond: C6_LIN },
  {
    text: S6[3],
    seg: 1,
    at: 3,
    cond: C6_EIG,
    side: note('線形固有値座屈の倍率は、理想化した模型(まっすぐ・弾性)で座屈が始まる倍率です。耐力でも、安全率でもなく、耐力の上限とも限りません(薄い板は座屈が始まった後も耐えることがある)。'),
  },
  {
    text: S6[4],
    seg: 1,
    at: 4,
    cond: C6_IMP,
    side: (
      <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
        <p className="font-bold">初期不整で聞くこと</p>
        <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
          <li>はじめの曲がりの形と大きさの根拠(作り方・実測・採用する基準)。ここでは長さの 1/1000 の正弦の形</li>
          <li>形を変えたら(座屈の形・ほかの向き)、大きさを変えたら、耐力がどれだけ変わるか</li>
          <li>残留応力の分布の根拠(溶接・圧延など作り方で違う)。はじめの曲がりの大きさに、残留応力の分も含めて見込んでいないか(二重に数える)</li>
        </ul>
      </div>
    ),
  },
  {
    text: S6[5],
    seg: 1,
    at: 5,
    cond: C6,
    side: note('頂上(耐力)の先を追うには、荷重ではなく変位で刻む、などの解き方が要ります(11章)。'),
  },
  { text: S6[6], seg: 1, at: 6, cond: C6 },
];

/** 08章 形の非線形と座屈(前の版の映像4・6 の場面を1本に) */
export default function Ch08({ start }: { start?: number }) {
  return (
    <ChapterStory
      ch={CHAPTERS[7]}
      segments={[SEG4, SEG6]}
      scenes={scenes}
      start={start}
      lab={{ seg: 1, at: 7, text: S6[7], cond: C6 }}
      hint="ずれ・曲がりは見やすく誇張しています(倍率・曲げ・押す力・耐力は計算値。色は真ん中の断面の計算からの近似)・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note="前半の柱: 根元固定・上は自由(片持ち)、曲げの硬さは一定の弾性。変形後の釣り合いを入れた梁柱の式(二次解析。傾きは小さいとする)で、大きな回転まで正確な解ではありません。上に横の力 H と押す力 P。ずれの倍率は f = 3(tan kL − kL)/(kL)³(kL = (π/2)√(P/Pcr))、根元の曲げは HL + PΔ、座屈の力は Pcr = π²EI/(4L²)。繰り返しの場面の数字は考え方を示す近似。後半の柱: 両端ピンの鋼の柱を、真ん中の断面を繊維で解く簡略 GMNIA で計算(はじめの曲がりは正弦の形、残留応力は 0.3σy の分布)。座屈の形・色は計算からの近似。"
    />
  );
}
