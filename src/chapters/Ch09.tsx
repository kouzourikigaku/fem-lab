import { useState, type RefObject } from 'react';
import { CHAPTERS } from '../chapters.ts';
import { footingContact } from '../physics/footing.ts';
import { Ch09Show, E_LIFT, FOOT, bonded, type Lab9 } from '../three/ch09.ts';
import type { ShowBase } from '../three/kit.ts';
import { Card, LabMore, LabSlider, Readout, openDerivation } from '../ui/Story.tsx';
import { ChapterStory, nearlySame, type ChapterScene, type Segment } from './ChapterStory.tsx';

const card = 'rounded-xl border bg-white/92 px-2.5 py-1.5 shadow-sm backdrop-blur-sm';
const box = 'pointer-events-none absolute left-2 top-[var(--hdr,64px)] flex w-[46%] max-w-[300px] flex-col gap-1.5 sm:left-4';

type Info9 = { phase: number; e: number; ok: boolean; lift: number; rmax: number; rmin: number; tension: boolean; reason: string };

/** 反力の数字のカード(1本のばねあたり。kN) */
const Reaction = ({ i }: { i: Info9 }) => (
  <div className={box}>
    <div className={`${card} border-studio-600`}>
      <p className="text-[11px] font-bold text-ink">底の反力(計算値)</p>
      <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">浮き始めの偏心は一様な連続ばねで B/6 ≈ {(FOOT.B / 6).toFixed(3)} m、この図の {FOOT.n} 本では {E_LIFT.toFixed(3)} m。</p>
      <table className="mt-0.5 w-full text-[11.5px] leading-snug">
        <tbody className="num">
          <tr>
            <td>偏心 e / 幅 B</td>
            <td className="text-right font-bold">{(i.e / FOOT.B).toFixed(3)}</td>
          </tr>
          <tr className={i.tension && i.lift > 0 ? 'text-yield' : ''}>
            <td>{i.tension ? '引張の反力が出る幅' : '浮き上がった幅'}</td>
            <td className="text-right font-bold">{Math.round(i.lift * 100)}%</td>
          </tr>
          <tr>
            <td>いちばん大きい反力</td>
            <td className="text-right">{i.rmax.toFixed(1)} kN</td>
          </tr>
          <tr className={i.rmin < -1e-6 ? 'font-bold text-yield' : ''}>
            <td>いちばん小さい反力</td>
            <td className="text-right">{i.rmin.toFixed(1)} kN</td>
          </tr>
        </tbody>
      </table>
      <p className="mt-0.5 text-[10px] leading-tight text-ink-dim">幅 {FOOT.B} m の剛な長方形基礎、鉛直荷重 {FOOT.N} kN。反力はばね1本あたり。</p>
    </div>
  </div>
);

/** 実験室の初期値(舞台の初期値と同じ) */
const LAB9_0: Lab9 = { e: 0.2, tension: false };
function Lab9View({ show }: { show: RefObject<ShowBase | null> }) {
  // 舞台は場面を移っても作り直さないので、前に動かした値から始める(つまみと 3D をそろえる)
  const [lab, setLab] = useState<Lab9>(() => ({ ...((show.current as Ch09Show | null)?.lab ?? LAB9_0) }));
  const change = (p: Partial<Lab9>) => {
    const next = { ...lab, ...p };
    setLab(next);
    if (show.current) (show.current as Ch09Show).lab = next;
  };
  const M = FOOT.N * lab.e;
  const r = lab.tension ? { ...bonded(M), ok: true, reason: '' } : footingContact({ ...FOOT, M });
  const rmax = r.ok ? Math.max(...r.R) : 0;
  const rmin = r.ok ? Math.min(...r.R) : 0;
  const avg = FOOT.N / FOOT.n;
  return (
    <Card title="偏った荷重で基礎を押す" onReset={() => change(LAB9_0)}>
      <LabSlider label="荷重の偏り(偏心 e)" hint={`中心から。浮き始め 約 ${E_LIFT.toFixed(2)} m、端 ${FOOT.B / 2} m`} value={lab.e} min={0} max={1.1} step={0.01} show={`${lab.e.toFixed(2)} m`} color="#1f2a44" onChange={(v) => change({ e: v })} />
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {([false, true] as const).map((v) => (
          <button
            key={String(v)}
            onClick={() => change({ tension: v })}
            aria-pressed={lab.tension === v}
            className={`rounded-lg border px-2 py-1 text-[13px] font-bold ${lab.tension === v ? 'border-comp bg-comp text-white' : 'border-studio-600 text-ink-dim'}`}
          >
            {v ? 'くっついたまま' : '浮き上がる'}
          </button>
        ))}
      </div>
      {!r.ok ? (
        <p className="mt-2 rounded-lg bg-yield/10 px-2 py-1.5 text-[13px] font-bold leading-snug text-yield">
          {'reason' in r && r.reason === 'discrete'
            ? '合力は底面の内ですが、いちばん外のばねより外です。この飛び飛びのばねの模型では釣り合えません(連続の地盤なら端の近くで押し返せる)。'
            : '合力が底面の外です。押し返す力だけでは釣り合えません(基礎は倒れる)。'}
        </p>
      ) : (
        <Readout
          cols={3}
          items={[
            { label: '最大の反力', value: `${rmax.toFixed(2)} kN`, sub: `均等の ${(rmax / avg).toFixed(1)} 倍`, big: true },
            { label: '最小の反力', value: `${rmin.toFixed(2)} kN`, sub: rmin < -1e-6 ? '引張(実物では出ない)' : rmin < 1e-6 ? '浮いている' : '押している', color: rmin < -1e-6 ? '#c0392b' : undefined },
            { label: '押す力の合計', value: `${FOOT.N} kN`, sub: `ばね ${FOOT.n} 本` },
          ]}
        />
      )}
      <LabMore>
        <p>反力はばね1本あたり。均等に押すと {avg.toFixed(2)} kN。押す力の合計は条件を変えても {FOOT.N} kN のまま。</p>
        <p>
          {lab.tension
            ? '「くっついたまま」では、偏心が大きいと引張の反力(負の値)が出ます。実物の地盤は引っぱれないので、浮き上がる側の扱いが違います。'
            : `この ${FOOT.n} 本のばねモデルでは、偏心が約 ${E_LIFT.toFixed(3)} m を超えると片側が浮き上がり、反対側の反力が大きくなります。連続ばねなら B/6 ≈ ${(FOOT.B / 6).toFixed(3)} m。`}
        </p>
      </LabMore>
    </Card>
  );
}

const SEG_N: Segment<Info9> = {
  make: (c) => new Ch09Show(c),
  setScene: (s, at) => s.setScene(at),
  read: (s) => ({ ...(s as Ch09Show).info }),
  same: nearlySame,
  info0: { phase: -1, e: 0, ok: true, lift: 0, rmax: 0, rmin: 0, tension: false, reason: '' },
  overlay: (at, i) => (at <= 1 || at === 4) && i.phase >= -1 && i.rmax > 0 ? <Reaction i={i} /> : null,
  Lab: ({ show }) => <Lab9View show={show} />,
};

const CHECK = (
  <div className="rounded-xl border border-studio-600 bg-white px-3 py-2 text-[12.5px] leading-snug">
    <p className="font-bold">接触を入れた解析で聞くこと</p>
    <ul className="mt-0.5 list-disc space-y-0.5 pl-4">
      <li>どこを接触(離れる・滑る)にしたか。くっついたままにした所はないか</li>
      <li>接触の硬さ・摩擦係数・付着の性質の根拠</li>
      <li>めり込み(貫入)の量、接触の状態が変わった所</li>
      <li>収束の具合(接触の入れ替わりで解きにくくなる。11章)</li>
    </ul>
      <button onClick={() => openDerivation('map-other')} className="mt-2 block w-full rounded-xl border border-comp bg-studio-900 px-3 py-2 text-left text-sm font-bold text-comp">
        ▶ 補足: 接触・疲労・破壊の解析で決めること
        <span className="mt-0.5 hidden text-[12px] font-normal leading-snug text-ink-dim sm:block">当たる面・摩擦の係数・確かめ方の一覧</span>
      </button>
  </div>
);

const scenes: ChapterScene[] = [
  {
    text: {
      kicker: '浮き上がる基礎',
      head: '引張を伝えない所は、「浮き上がる」',
      body: '引張を伝えない地盤では、荷重が大きく偏ると片側が浮き、反対側の反力が増えます。どこで浮き始めるかは、基礎の形や地盤のモデルで変わります。この剛な長方形基礎の例では、連続ばねと図のばねでその違いを示します。',
    },
    seg: 0,
    at: 0,
    cond: '剛な基礎と、引張を伝えない独立したばね。地盤の連続性・支持力の破壊は入れていない',
  },
  {
    text: {
      kicker: 'くっついたまま',
      head: '「くっついたまま」のモデルは、力の流れを変える',
      body: '浮き上がる基礎や、引張を伝えない支承を「くっついたまま」にすると、離れるはずの所に引張の反力が出て、反対側の反力を小さく見積もり、部材の力の分担も変わります。',
    },
    seg: 0,
    at: 1,
    cond: '同じ荷重(偏心 0.45 m)を、引張も伝えるばねで解いた値と比べる',
  },
  {
    text: {
      kicker: '摩擦と滑り',
      head: '横の力が摩擦の限界を超えると、「滑る」',
      body: '底の摩擦は、押す力 × 摩擦係数までしか横の力を受けられません。超えると滑ります。鉛直のばねだけのモデルでは、滑りは出てきません。滑りを見るなら、接触と摩擦を入れるか、別に照査します。',
    },
    seg: 0,
    at: 2,
    cond: '模式図(摩擦係数 0.5、押す力 100 kN の例)',
  },
  {
    text: {
      kicker: '付着すべり',
      head: '鉄筋とコンクリートも、「少しずれる」',
      body: '鉄筋を引くと、ひび割れの近くでコンクリートとの間が少しずれます(付着すべり)。くっついたままにするか、ずれを入れるかで、ひび割れの幅や粘りの答えが変わります。',
    },
    seg: 0,
    at: 3,
    cond: '模式図',
    side: CHECK,
  },
];

/** 09章 接触と剥離 */
export default function Ch09({ start }: { start?: number }) {
  return (
    <ChapterStory
      start={start}
      ch={CHAPTERS[8]}
      segments={[SEG_N]}
      scenes={scenes}
      lab={{
        seg: 0,
        at: 4,
        text: { kicker: '実験室', head: '荷重の偏りと「つなぎ方」を変えて、反力を比べる', body: '偏心を動かし、引張を伝えない場合と、くっついたままの場合を比べます。合力が底面の外に出ると、押し返す力だけでは釣り合えません。' },
        cond: '剛な基礎と独立したばね',
      }}
      hint="基礎の傾き・ずれは見やすく誇張しています。反力は計算値、摩擦と付着の場面は模式図・なぞると回転・2本指で移動と拡大縮小(PC は右ドラッグ・ホイール)"
      note={`浮き上がる基礎: 幅 ${FOOT.B} m の剛な基礎の底に ${FOOT.n} 本の鉛直のばね(1 本の硬さ = 地盤反力係数 × 担当の幅)。基礎の沈下と回転を未知数に、引張を伝えないばねの反力が、鉛直の力 ${FOOT.N} kN と偏心のモーメントに釣り合うように、接触しているばねの組を入れ替えながら解いた値。一定の反力係数でばねを連続に敷いた場合、浮き始めは偏心 B/6(約 ${(FOOT.B / 6).toFixed(3)} m)。図のように ${FOOT.n} 本のばねを間隔をあけて置くと、外側のばねが底面の端より内側にあるため、約 ${E_LIFT.toFixed(3)} m で浮き始める。くっついたままの比べは、同じばねが引張も伝えるとした線形の答え。地盤の連続性・支持力の破壊・滑りは入れていない。摩擦と付着すべりの場面は模式図です。`}
    />
  );
}
