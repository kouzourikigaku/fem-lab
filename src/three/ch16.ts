import * as THREE from 'three';
import { CASE, caseDefl, caseGeneral } from '../physics/case.ts';
import { hSection } from '../physics/stage.ts';
import { DB, Girder, HB, LB, Y0 } from './ch00.ts';
import { ShowBase, ramp } from './kit.ts';
import { C, retag, tag } from './parts.ts';

/**
 * 16章「レビュー演習」: 通しの事例(架空の報告書。doc/CaseReport.tsx)を、0章の桁で通しで読む。
 * 曲げ・応力・たわみは case.ts(梁の式)の計算値。荷重点の集中は模式図。
 *  0 報告書の模型(両端固定・機器だけ・1点の荷重)→ 85 N/mm² ≦ 156 → OK
 *  1 問1 目的: 起こりうる壊れ方を並べる
 *  2 問2 模型: 支えをピンへ(171)→ 既設の重さを足す(185)→ 許容値を超える
 *  3 問3 確かめ: 反力の合計・手計算と一致(解き方は正しい)、細かさの比べがない
 *  4 問4 使い方: 荷重点のピーク(細かさで変わる)→ 台座の範囲にかけて、ウェブの局部を照査
 *  5 結論が入れ替わる → 再解析の依頼 / 6 実験室(支えの硬さ・既設の重さ)
 */

const { Z } = hSection({ H: CASE.H, B: CASE.B, tw: CASE.tw, tf: CASE.tf });
/** 許容値に当たる曲げ(kN·m) */
const M_ALLOW = (CASE.allow * Z) / 1e6;
/** 絵のたわみの基準: ピン・機器だけの真ん中のたわみを 0.34 に */
const D_REF = caseDefl(0.5, { alpha: 0, dead: false });
/** 0〜1 の割合 → 端の回転の硬さ α(対数で 0.05〜2000) */
export const alphaF = (f: number) => (f <= 0 ? 0 : f >= 1 ? Infinity : 0.05 * Math.pow(2000 / 0.05, f));

export interface Lab16 {
  /** 端の回転の硬さの割合(0 = ピン、1 = 固定) */
  fix: number;
  dead: boolean;
}

export class Ch16Show extends ShowBase {
  info = { phase: -1, sigma: 0, fix: 1, dead: false, ok: true, pad: false };
  lab: Lab16 = { fix: 0, dead: true };
  private g = new Girder();
  private tags = [0, 1, 2, 3, 4, 5].map(() => tag('', C.mark, 0.4));
  private marks = [0, 1, 2, 3, 4].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.6 })));

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    this.addFloor(-0.35);
    this.scene.add(this.g.group, ...this.tags, ...this.marks);
    this.setScene(0);
  }

  protected onScene() {
    this.info.phase = -1;
  }

  /** 条件(回転の硬さの割合 f・既設の重さ)で桁を置き、応力(N/mm²)を返す */
  private model(f: number, dead: number, o: { pad?: number; hot?: number; react?: number; mesh?: number } = {}) {
    const a = alphaF(f);
    // 既設の重さは 0〜1 で効かせ方を動かす(絵の動きのため。値は 0 か 1 で読む)
    const r0 = caseGeneral({ alpha: a, dead: false });
    const r1 = caseGeneral({ alpha: a, dead: true });
    const mix = (x: number, y: number) => x + (y - x) * dead;
    const k = Number.isFinite(a) ? a / (a + 2) : 1;
    const L = CASE.L / 1000;
    const Mend = (CASE.P * L) / 8 * k + dead * ((CASE.w * L * L) / 12) * k;
    const mom = (u: number) => ((CASE.P * L) / 2 * Math.min(u, 1 - u) + dead * (CASE.w * L * L * u * (1 - u)) / 2 - Mend) / M_ALLOW;
    const vfun = (u: number) => (0.34 * mix(caseDefl(u, { alpha: a, dead: false }), caseDefl(u, { alpha: a, dead: true }))) / D_REF;
    this.g.pose({
      lam: 1,
      sup: f <= 0.001 ? 'pin' : 'fix',
      fixK: f,
      color: 1,
      mesh: o.mesh ?? 0.45,
      nodes: 0,
      load: true,
      react: o.react ?? 0,
      mom,
      vfun,
      dist: dead,
      pad: o.pad ?? 0,
      hot: o.hot ?? 0,
      over: true,
    });
    const sigma = mix(r0.sigma, r1.sigma);
    this.info.sigma = sigma;
    this.info.fix = f;
    this.info.dead = dead > 0.5;
    this.info.ok = sigma <= CASE.allow;
    this.info.pad = (o.pad ?? 0) > 0.5;
    return sigma;
  }

  private say(i: number, on: boolean, text: string, color: string, x: number, y: number, z = 0.3, size = 0.36) {
    const t = this.tags[i];
    t.visible = on;
    if (!on) return;
    retag(t, text, color, size);
    t.position.set(x, y, z);
  }

  protected tick() {
    for (const o of [...this.tags, ...this.marks]) o.visible = false;
    const narrow = this.aspect < 1.2;
    const s = this.sceneIndex;
    if (s === 0) this.tickReport(this.cyc(24), narrow);
    else if (s === 1) this.tickModes(this.cyc(30), narrow);
    else if (s === 2) this.tickModel(this.cyc(30), narrow);
    else if (s === 3) this.tickCheck(this.cyc(26), narrow);
    else if (s === 4) this.tickUse(this.cyc(26), narrow);
    else if (s === 5) this.tickEnd(this.cyc(26), narrow);
    else this.tickLab(narrow);
    if (narrow) this.look(0, 1.0, 2.9, 2.3, 12, 12);
    else this.look(0, 1.05, 2.95, 1.5, 12, 12);
  }

  private tickReport(t: number, narrow: boolean) {
    const sg = this.model(1, 0, { hot: ramp(t, 9, 10) });
    this.say(0, t > 2, narrow ? '報告書: 両端固定・機器だけ' : '報告書の模型: 両端固定・機器の重さだけ・1点に集中', '#1f2a44', 0, 2.55);
    this.say(1, t > 9, '荷重点のピーク 310(除外)', C.red, 1.2, 1.95);
    this.say(2, t > 14, `下フランジ ${sg.toFixed(0)} N/mm² ≦ 許容 ${CASE.allow.toFixed(0)} → OK`, '#15803d', 0, -0.15);
    this.info.phase = t < 14 ? 0 : 1;
    this.caption =
      t < 9
        ? '架空の報告書の模型。既設の梁の真ん中に機器(450 kN)を載せる。両端は固定、荷重は真ん中の1点'
        : t < 14
          ? '荷重点の真下には大きな応力の集中。報告書は「応力集中」として評価から外している'
          : `結論は「下フランジ ${sg.toFixed(0)} N/mm² は許容応力 ${CASE.allow.toFixed(0)} N/mm² の内。補強は不要」。これを4つの問いで読む`;
  }

  private tickModes(t: number, narrow: boolean) {
    this.model(1, 0);
    const k = Math.min(4, Math.floor(Math.max(0, t - 1) / 5.5));
    const L = this.g.v(0.5);
    const spots: [string, number, number, number, number, number][] = [
      // 札, 札の x, y, 印の x, y, z
      ['曲げ: 下フランジの応力', 1.3, -0.2, 0.5, Y0 - HB / 2 - L, DB / 2],
      ['横倒れ座屈: 上フランジが横へ', -1.4, 2.35, -0.9, Y0 + HB / 2 - this.g.v(0.32), 0],
      ['荷重点: ウェブの局部の降伏・座屈', 1.4, 2.35, 0, Y0 + HB / 2 - L - 0.05, DB / 2],
      ['接合部: ボルト・プレート', -2.2, -0.2, -LB / 2 + 0.05, Y0, DB / 2],
      ['たわみ・振動(使用性)', 2.3, 0.55, LB / 2 - 0.6, Y0 - HB / 2 - this.g.v(0.38), DB / 2],
    ];
    spots.forEach(([txt, tx, ty, mx, my, mz], i) => {
      const on = i <= k;
      this.say(i, on, narrow ? txt.split(':')[0] : txt, i === k ? C.red : C.mark, tx, ty, 0.3, narrow ? 0.3 : 0.34);
      const m = this.marks[i];
      m.visible = on;
      m.position.set(mx, my, mz + 0.04);
    });
    this.info.phase = k;
    this.caption = [
      '問1 目的: 報告書が確かめたのは、下フランジの曲げの応力だけ',
      '上フランジが横に止められていなければ、横倒れ座屈が先に来ることがある(8章)',
      '1点に集中する荷重の真下では、ウェブが局部的に降伏・座屈することがある(13章)',
      '端の接合部(ボルト・プレート)も壊れ方の1つ。模型では固定にしていて、確かめていない',
      'たわみや揺れの限界(使用性)もある。どれを解析で扱い、どれを別の照査にするかを最初に決めてもらう',
    ][k];
  }

  private tickModel(t: number, narrow: boolean) {
    // 0〜3 固定 → 3〜11 ピンへ → 13〜20 既設の重さ → 20〜 NG
    const f = 1 - ramp(t, 3, 11);
    const dead = ramp(t, 13, 17);
    const sg = this.model(f, dead);
    this.say(0, true, `支え: ${f >= 0.999 ? '固定(報告書)' : f <= 0.001 ? 'ピン(実物の接合に近い)' : '回転ばね'}`, f <= 0.001 ? C.mark : '#1f2a44', narrow ? -1.2 : -1.8, 2.35);
    this.say(1, t > 13, narrow ? '+ 既設の重さ' : '+ 既設の床と梁の重さ 12 kN/m', '#475569', narrow ? 1.2 : 1.6, 2.35);
    this.say(2, true, `下フランジ ${sg.toFixed(0)} N/mm²(許容 ${CASE.allow.toFixed(0)})`, sg > CASE.allow ? C.red : '#15803d', 0, -0.15, 0.3, 0.4);
    this.info.phase = t < 3 ? 0 : t < 13 ? 1 : t < 20 ? 2 : 3;
    this.caption =
      t < 3
        ? '問2 模型: 報告書の接合は「ウェブだけのボルト接合」。回転をほとんど止めない'
        : t < 13
          ? '支えを実物に近いピンにすると、真ん中の曲げは 2 倍。応力は 85 → 171 N/mm²'
          : t < 20
            ? '抜けていた既設の床と梁の重さも足す(線形なので足し合わせてよい)'
            : '185 N/mm² で許容応力 156 N/mm² を超える。赤い所が超えた範囲。仮定を直しただけで結論が入れ替わる';
  }

  private tickCheck(t: number, narrow: boolean) {
    this.model(1, 0, { react: ramp(t, 2, 4) });
    // 固定の模型では反力の矢印は出ない(Girder はピンのときだけ)ので、札で
    this.say(0, t > 3, narrow ? '反力の合計 450 kN ✓' : '反力の合計 = 450 kN(荷重と一致)✓', '#15803d', 0, -0.15);
    this.say(1, t > 9, narrow ? '手計算 PL/8÷Z = 85 ✓' : '手計算: PL/8 ÷ Z = 85 N/mm²(報告書と一致)✓', '#15803d', 0, 2.5);
    this.say(2, t > 16, narrow ? '細かさの比べ: なし ✗' : '要素の細かさを変えた比べ: なし ✗', C.red, narrow ? 1.2 : 1.6, 1.95);
    this.info.phase = t < 9 ? 0 : t < 16 ? 1 : 2;
    this.caption =
      t < 9
        ? '問3 確かめ: 反力の合計が荷重と合う。荷重の入れ間違い・支えの抜けはない'
        : t < 16
          ? '梁の式の手計算とも合う。つまり「解き方」は正しい。問題は「仮定」の方にある'
          : '照査に使う値で、要素の細かさを変えて落ち着くことを示していない。求める(6章)';
  }

  private tickUse(t: number, narrow: boolean) {
    const pad = ramp(t, 12, 13);
    this.model(1, 0, { hot: 1 - pad, pad, mesh: 0.8 });
    this.say(0, t < 12, narrow ? '1点の荷重: ピークは細かさしだい' : '1点の荷重: 荷重点のピークは、細かくするほど大きくなる', C.red, 0, 2.5);
    this.say(1, t >= 12, narrow ? '台座の範囲にかける' : '機器の台座の範囲にかける → ウェブの局部を照査', C.mark, 0, 2.5);
    this.say(2, t > 18, narrow ? '色の図だけで判定しない' : '照査は色の図ではなく、断面力と縁の応力で', '#1f2a44', 0, -0.15);
    this.info.phase = t < 12 ? 0 : t < 18 ? 1 : 2;
    this.caption =
      t < 12
        ? '問4 使い方: 荷重点の 310 N/mm² は、要素の大きさで変わる値(特異点)。それ自体に意味はない'
        : t < 18
          ? '「除外」で終わらず、実物どおり台座の範囲に分けてかけ、ウェブの局部の降伏・座屈を確かめてもらう'
          : 'どの値(どの出力・どの位置)を、何(どの許容値・どの壊れ方)と比べたかを、報告書に書いてもらう';
  }

  private tickEnd(t: number, narrow: boolean) {
    const go = ramp(t, 3, 10);
    const sg = this.model(1 - go, go);
    this.say(0, true, `報告書 85 N/mm² OK → 直した条件 ${sg.toFixed(0)} N/mm² ${sg > CASE.allow ? 'NG' : 'OK'}`, sg > CASE.allow ? C.red : '#15803d', 0, 2.5, 0.3, narrow ? 0.32 : 0.38);
    this.say(1, t > 12, narrow ? '解き方は正しい。仮定で結論が変わる' : 'FEM の解き方は正しい。仮定で結論が入れ替わる', '#1f2a44', 0, -0.15);
    this.info.phase = t < 12 ? 0 : 1;
    this.caption =
      t < 12
        ? '仮定を実物に近づけると、「補強は不要」が「補強が要る(または詳しい検討が要る)」に入れ替わる'
        : '4つの問いで読んで、再解析の依頼を出す。依頼の文の例は横の欄と、補足「通しの事例」のまとめに';
  }

  private tickLab(_narrow: boolean) {
    const sg = this.model(this.lab.fix, this.lab.dead ? 1 : 0);
    this.say(0, true, `下フランジ ${sg.toFixed(0)} N/mm²(許容 ${CASE.allow.toFixed(0)})→ ${sg > CASE.allow ? 'NG' : 'OK'}`, sg > CASE.allow ? C.red : '#15803d', 0, 2.5, 0.3, 0.4);
    this.info.phase = 0;
    this.caption = '支えの硬さと既設の重さを変えて、結論がどこで入れ替わるかを確かめる(感度の確かめ。15章)';
  }
}
