import { useState } from 'react';
import { ALL_SCENES, FlowMap, Overlay, SidePanel } from '../stages/Stage1.tsx';
import { Stage1Show } from '../three/stage1.ts';
import { ALL_SCENES as SCENES2, StackOverlay } from '../stages/Stage2.tsx';
import { Stage2Show } from '../three/stage2.ts';
import { useShow } from '../ui/Story.tsx';
import { Rich } from '../ui/glossary.tsx';
import { Callout, MovieLink, P, Section, Table } from './ui.tsx';

/** 映像1 から外した「仕組み」の 3 場面(バネ1本の表・全体の表 K・支えて解く)を、補足の中で見る図 */
const INNER = [3, 4, 5];
const NAMES = ['① バネ1本の表', '② 全体の表 K', '③ 支えて解く'];

function MechPlayer() {
  const [i, setI] = useState(0);
  const [ov, setOv] = useState({ phase: -1, peak: 0, elems: 0, nodes: 0, dof: 0, load: 1, iter: 0 });
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const sh = new Stage1Show(c);
      sh.map = INNER;
      return sh;
    },
    (sh) => {
      const f = sh.info;
      setOv((o) => (o.phase === f.phase ? o : { ...f }));
    },
  );
  const go = (n: number) => {
    setI(n);
    show.current?.setScene(n);
  };
  const inner = INNER[i];
  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-1.5">
        {NAMES.map((n, k) => (
          <button
            key={n}
            onClick={() => go(k)}
            aria-pressed={i === k}
            className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${i === k ? 'border-comp bg-comp text-white' : 'border-studio-600 bg-studio-900 text-ink-dim'}`}
          >
            {n}
          </button>
        ))}
        <button
          onClick={() => {
            if (show.current) show.current.clock = 0;
          }}
          className="rounded-lg border border-studio-600 bg-studio-900 px-3 py-1.5 text-sm font-bold text-ink-dim"
        >
          ↻ 最初から
        </button>
      </div>
      <div className="relative mt-2 overflow-hidden rounded-2xl border border-studio-600 bg-studio-950">
        <canvas ref={canvasRef} className="block h-[46dvh] min-h-[320px] w-full lg:h-[60dvh]" />
        <p
          ref={capRef}
          className="pointer-events-none absolute inset-x-4 top-3 text-center text-base font-bold leading-snug text-ink drop-shadow-[0_2px_4px_rgba(255,255,255,0.95)] transition-opacity duration-300 sm:text-xl"
          style={{ opacity: 0 }}
        />
        <Overlay scene={inner} {...ov} />
      </div>
      <p className="mt-2 rounded-xl bg-studio-800/70 px-3 py-2 text-[15px] leading-relaxed">
        <Rich text={ALL_SCENES[inner].body} />
      </p>
      <div className="mt-2">
        <SidePanel inner={inner} phase={ov.phase} />
      </div>
    </div>
  );
}

/** 映像5 から移した「束か、貼り合わせか」の場面(ファイバーは細いビームの束ではない)を、補足の中で見る図 */
function StackPlayer() {
  const [phase, setPhase] = useState(-1);
  const { canvasRef, capRef, show } = useShow(
    (c) => {
      const sh = new Stage2Show(c);
      sh.map = [2];
      sh.setScene(0);
      return sh;
    },
    (sh) => setPhase((p) => (p === sh.info.phase ? p : sh.info.phase)),
  );
  return (
    <div className="mt-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="text-sm font-bold">図: 束ねただけか、貼り合わせか</p>
        <button
          onClick={() => {
            if (show.current) show.current.clock = 0;
          }}
          className="rounded-lg border border-studio-600 bg-studio-900 px-3 py-1.5 text-sm font-bold text-ink-dim"
        >
          ↻ 最初から
        </button>
      </div>
      <div className="relative mt-2 overflow-hidden rounded-2xl border border-studio-600 bg-studio-950">
        <canvas ref={canvasRef} className="block h-[46dvh] min-h-[320px] w-full lg:h-[60dvh]" />
        <p
          ref={capRef}
          className="jp pointer-events-none absolute inset-x-4 top-3 text-center text-base font-bold leading-snug text-ink drop-shadow-[0_2px_4px_rgba(255,255,255,0.95)] transition-opacity duration-300 sm:text-xl"
          style={{ opacity: 0 }}
        />
        <div className="[--hdr:5.5rem]">{phase >= 0 && <StackOverlay phase={phase} />}</div>
      </div>
      <p className="mt-2 rounded-xl bg-studio-800/70 px-3 py-2 text-[15px] leading-relaxed">
        <Rich text={SCENES2[2].body} />
      </p>
    </div>
  );
}

/** 面の要素1つ: 四隅の節点と、節点ごとの横・縦の動き(8つ) */
function FigQuad() {
  const P: [number, number][] = [
    [40, 110],
    [150, 120],
    [160, 30],
    [50, 20],
  ];
  return (
    <svg viewBox="0 0 240 140" className="mx-auto block w-full max-w-[340px]">
      <polygon points={P.map((p) => p.join(',')).join(' ')} fill="#ddd6fe" stroke="#6d28d9" strokeWidth="2" />
      <text x="100" y="72" textAnchor="middle" fontSize="11" fill="#4c1d95" fontWeight="bold">
        E・板厚
      </text>
      <text x="100" y="86" textAnchor="middle" fontSize="9" fill="#4c1d95">
        (要素が持つ)
      </text>
      {P.map(([x, y], i) => (
        <g key={i}>
          <line x1={x} y1={y} x2={x + 22} y2={y} stroke="#0284c7" strokeWidth="1.6" markerEnd="url(#ah)" />
          <line x1={x} y1={y} x2={x} y2={y - 22} stroke="#ea580c" strokeWidth="1.6" markerEnd="url(#ah2)" />
          <circle cx={x} cy={y} r="5" fill="#6d28d9" />
        </g>
      ))}
      <defs>
        <marker id="ah" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="#0284c7" />
        </marker>
        <marker id="ah2" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill="#ea580c" />
        </marker>
      </defs>
      <text x="200" y="40" fontSize="9" fill="#0284c7">横の動き</text>
      <text x="200" y="54" fontSize="9" fill="#ea580c">縦の動き</text>
      <text x="200" y="68" fontSize="9" fill="#55637b">× 4節点</text>
      <text x="200" y="82" fontSize="9" fill="#55637b">= 8つ</text>
    </svg>
  );
}

/** 隣り合う2つの要素(E が違う)と、共有する節点 */
function FigTwoE() {
  return (
    <svg viewBox="0 0 240 120" className="mx-auto block w-full max-w-[340px]">
      <rect x="20" y="20" width="90" height="80" fill="#e0f2fe" stroke="#0284c7" strokeWidth="2" />
      <rect x="110" y="20" width="90" height="80" fill="#ffedd5" stroke="#ea580c" strokeWidth="2" />
      <text x="65" y="64" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#075985">
        E₁
      </text>
      <text x="155" y="64" textAnchor="middle" fontSize="12" fontWeight="bold" fill="#9a3412">
        E₂
      </text>
      {[
        [20, 20],
        [20, 100],
        [200, 20],
        [200, 100],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4" fill="#6d28d9" />
      ))}
      {[20, 100].map((y) => (
        <circle key={y} cx="110" cy={y} r="6.5" fill="#6d28d9" stroke="#fff" strokeWidth="2" />
      ))}
      <text x="110" y="14" textAnchor="middle" fontSize="9" fill="#6d28d9" fontWeight="bold">
        共有の節点
      </text>
      <text x="120" y="115" textAnchor="middle" fontSize="9" fill="#55637b">
        この節点の硬さ = 左の要素の分(E₁)+ 右の要素の分(E₂)
      </text>
    </svg>
  );
}

/** 章「仕組みをくわしく」: 映像を簡単にするために外した中身をここに置く */
export default function Mech({ onStage }: { onStage: (n: number, part?: number) => void }) {
  return (
    <div>
      <Section id="mx-flow" no="地図" title="FEM の7つの手順" lead="どんな FEM の解析も、この7つの手順で答えを出します。人がやるのは ① と ⑦(と ② の細かさを決めること)、間はソフトがやります。映像1 は、この順に1つずつ見せています。">
        <FlowMap on={[]} compact />
        <Table
          head={['手順', '中身', 'ここで決まること・注意']}
          rows={[
            ['① 入れる(人)', '形・材料・支え・荷重', '答えの良し悪しは、ほぼここで決まる。支えや荷重が実際と違えば、計算が正しくても答えは違う'],
            ['② 切る(人が細かさを決め、ソフトが切る)', '要素と節点。要素どうしは節点を共有してつながる', '細かさで精度が変わる(映像9)'],
            ['③ 硬さを作る(ソフト)', '形と材料から要素ごとの硬さ → 全体の表 K', '人はバネの硬さを直接は入れない'],
            ['④ 解く(ソフト)', '全部の節点の釣り合い K u = F を一度に → 変位・反力', '支えが足りないと解けない。非線形の解析では、荷重を刻んで繰り返す(映像3)'],
            ['⑤ 伸び(ソフト)', '隣の節点の変位の差 → ひずみ', '応力は変位から後で出すので、変位より粗い'],
            ['⑥ 応力(ソフト)', 'ひずみ × 材料の硬さ', '節点で平均した値か、要素ごとの値か'],
            ['⑦ 判断(人)', '限界・許容値と比べる', '線形なら「降伏に届くか」まで。届いた後は弾塑性の解析で'],
          ]}
        />
        <MovieLink n={1} label="FEM の考え方" onStage={onStage} />
      </Section>

      <Section id="mx" no="くわしく1" title="FEM の中で何が起きているか(映像1 の続き)" lead="映像1 では「コンピュータが全部の釣り合いを一度に解く」とだけ言いました。ここでは、その中身を同じ棒で見ます。協議のために必須ではありませんが、「支えの入れ方で答えが変わる」理由が分かります。">
        <MechPlayer />
        <Callout tone="point" title="ここで押さえたいこと">
          全体の表 K は「どの節点を動かすと、どこにどれだけ力が要るか」の一覧です。支え(どこが動かないか)を入れて初めて解けるので、支えの入れ方は報告書で必ず確かめる所です。
        </Callout>
        <MovieLink n={1} label="FEM の考え方" onStage={onStage} />
      </Section>

      <Section id="mx-mesh" no="くわしく1b" title="面の要素と、切り方の決まり(映像1 の続き)" lead="映像1 の棒では「要素1つ = バネ1本」でした。板の要素では、何がバネにあたり、材料が違う所はどうなり、どう切ればよいのかを並べます。">
        <P>
          <b>バネにあたるのは、要素(四角い板の小片)まるごと</b>です。網目の線は要素のさかい目を描いているだけで、線1本1本がバネなのではありません。面の要素は、四隅をピンで留めた小さなゴムの板のようなものです。4つの節点がそれぞれ横と縦に動けるので、8つの動きと8つの力の関係(8×8 の表)を、ソフトが E・ポアソン比・板厚・形から計算します。棒のバネ1本(2×2 の表)の、面の版です。
        </P>
        <FigQuad />
        <P>
          <b>材料の硬さ E や板厚は、要素(面積)が持ちます。</b>さかい目の線は硬さを持ちません。隣の要素と E が違っても、間に別のバネがあるわけではなく、2つの要素は共有する節点でつながるだけです。共有する節点の硬さは、両側の要素の分を足し合わせたものになります(映像1 の棒で、節点1 の硬さが両隣のバネの 3 + 2 = 5 になったのと同じ)。
        </P>
        <FigTwoE />
        <Callout tone="warn" title="だから: 材料や板厚の変わり目には、要素のさかい目を合わせる">
          ふつうの要素は、1つの要素の中で材料と板厚を一定として計算します(節点ごとに板厚を変えられるシェルもありますが、急な変わり目は表せません)。鋼とコンクリートの境目、板厚が変わる所、補剛材の付く線には、要素のさかい目(節点の列)を置きます。
        </Callout>
        <Table
          head={['切り方の決まり', '中身', 'なぜ']}
          rows={[
            ['要素の形', '正方形に近く。細長い形・つぶれた形は避ける(細長さの比はおおむね 3 程度まで、角は 90° から大きくずらさない。ソフトの手引きの目安を確かめる)', 'ゆがんだ要素は、硬さや応力の計算が不正確になる'],
            ['細かさ', '応力が集まる所(穴・角・溶接の止端)は細かく、遠くは粗く。大きさは少しずつ変える', '集まる所の値は細かさで変わる。全部を細かくすると重い'],
            ['曲がった縁', '穴のまわりは放射状に切って、円に沿わせる(映像1 の板もこの切り方)', '四角い網目で円を切ると、縁がギザギザになる'],
            ['節点を置く所', '支え・荷重をかける所・材料や板厚の変わり目に、節点やさかい目を置く', '支えは節点に入る。面や体積にかけた荷重も、計算では節点の力に直して入る(置き場所がずれると答えがずれる)'],
            ['確かめ方', '細かさを変えて解き直し、見たい値が落ち着くかを見る', '落ち着かない所は特異点のことがある(映像9)'],
          ]}
          note="実際の切り分けは、ソフトが自動で行います(自動メッシュ)。人が決めるのは、要素の種類・大きさ・細かくする所・さかい目を合わせる線です。"
        />
        <MovieLink n={1} label="FEM の考え方" onStage={onStage} />
      </Section>

      <Section id="mx-el" no="くわしく2" title="要素の中身(映像5 の続き)" lead="映像5 と同じく、4つの要素を同じ3つの問いで並べます。何を入れるか、何が出てくるか、何が見えないか。報告書の「モデル」の欄は、この表で読めます。">
        <Table
          head={['', '入れるもの', '出てくるもの', '見えないもの']}
          rows={[
            ['ビーム(弾性の断面)', '断面の数字(断面積・断面2次モーメントなど)と材料の硬さ', 'たわみ、断面力(軸力・曲げ・せん断)。縁の応力は式(σ = M/Z)で', '最初に降伏に届いた後の広がり。板の波打ち'],
            ['ファイバー(断面を区画に分けたビーム)', '断面の形と分け方、区画ごとの応力とひずみの関係(σy・硬化)', '区画ごとの応力。降伏の広がりと、内側への力の回り方', '区画どうしのずれ(せん断の流れ)、板の波打ち、断面のゆがみ'],
            ['シェル', '板の真ん中の面の形と、板厚の数字', '板の各点の応力、板の波打ち(局部座屈)', '板厚の中の細かい応力'],
            ['ソリッド', '立体の形そのもの', '板の波打ち(局部座屈)も。板厚の中まで(ピン・孔・溶接部)', '要素より細かい変化(要素の中は決めた変位の形)。重く、使い方で硬すぎる答えになる'],
          ]}
        />
        <P>
          ビームとファイバーは、どちらも「曲がっても断面は平らなまま」という約束で計算します。だから板の波打ちは、どちらでも出ません。2つの違いは1か所だけで、断面を<b>1本のバネ</b>としてまとめて計算するか、<b>細いバネの束</b>として区画ごとに降伏を判定するか、です。
        </P>
        <P>
          ファイバーは、要素の種類というより<b>ビーム要素の断面の表し方</b>の1つです。ビームでも、決めた所だけを降伏させる塑性ヒンジや、断面力の降伏条件で降伏を扱うソフトがあります。この節の「ビーム」は、断面を弾性の数字で持つものを指します。
        </P>
        <Callout title="ファイバーは「束ねた細いビーム」ではなく「貼り合わせた1本」">
          区画は自分の節点を持たず、1本の材の動きから伸び縮みが決まります(高さに比例)。だから区画をいくら細かくしても、未知数はビーム1本と同じです。ソフトの中では、① 節点の動きから断面の伸びと曲がりを出す → ② 区画ごとの伸び縮み → ③ 区画ごとの応力(降伏した区画は頭打ち) → ④ 足し合わせて断面の力、の順に計算しています。普通のビームと違うのは ③ だけです。
        </Callout>
        <StackPlayer />
        <Table
          head={['入力', 'ビーム', 'ファイバー']}
          rows={[
            ['断面', '数字(形を選べばソフトが計算)。要素ごとに指定', '形と分け方(何列・何行に分けるか)。要素ごとに指定し、要素の中の積分点ごとに計算'],
            ['材料', 'ヤング係数とポアソン比', 'それに加えて、降伏の応力 σy と降伏した後の性質(硬化)。くり返しなら硬化の決まり'],
            ['区画ごとに材料を変える', 'できない', 'できる(鉄筋とコンクリート、鋼種の違うフランジとウェブ)'],
            ['溶接の残留応力', '弾性の断面では入れられない', 'ソフトによっては区画ごとに入れられる'],
            ['せん断・ねじり', '数字で(弾性)', '多くのソフトはビームと同じ(弾性のまま)'],
            ['要素の中で断面を計算する所', '—', '積分点の数。降伏が集まる所では答えに効く'],
          ]}
          note="報告書がファイバーなら: 分け方・σy の値(規格値か実際の値か)・硬化・残留応力の有無・積分点を確かめる。弾性の範囲で普通のビームの答えと一致するかは、最初の簡単な確かめになる。"
        />
        <Callout tone="warn" title="要素は「形の表し方」。材料と形の非線形は別の欄">
          ファイバーを使っても、材料を弾性で入れれば答えはビームとほぼ同じです。弾塑性で入れても、どの区画も降伏しない荷重なら、材料の答えは弾性と同じです(形の非線形を入れていれば、その効果は降伏しなくても出ます)。柱の全体の座屈を解析で追うには、形の非線形(映像4)と、初期のゆがみ(映像6)または分かれ道を直接探す解き方が要ります。フランジだけが波打つ局部座屈は、ビームでもファイバーでも出ないので、シェルで見るか別に照査します。
        </Callout>
        <Table
          head={['', 'ビーム・ファイバー', 'シェル', 'ソリッド']}
          rows={[
            ['節点が動ける向き(未知数)', '移動3つ + 回転3つ', '移動3つ + 回転3つ(ソフトによって回転2つ)', '移動3つだけ'],
            ['約束', '曲がっても断面は平らなまま(平面保持)', '板厚の中のひずみは直線。応力は材料の性質に応じて、板厚の中の積分点ごとに計算', '要素の中の変位の形(補間)。板厚の方向も立体として切る(そのかわり要素が多い)'],
            ['この梁の未知数の目安', '78', '約 1.8 万(50 mm の要素)', '約 10 万(25 mm・板厚 2 層)'],
          ]}
          note="梁は映像5 と同じ H-600×300×12×20、長さ 6 m。未知数は節点の共有を数えたおおよその値。"
        />
        <Callout tone="warn" title="ソリッドの落とし穴: 硬すぎる答え(ロッキング)">
          1次のソリッド要素を薄い板の曲げに少ない層で使うと、実際より硬い答え(変形が小さめ)になりやすく、応力の分布にも誤差が出ます(応力が安全側になるとは限らず、本来ないせん断が出ることもある)。2次の要素を使う、板厚の方向の層を増やす、などで避けます。「ソリッドだから正確」とは限りません。
        </Callout>
        <Callout tone="check" title="サブモデルの前提">
          全体のモデルの変位を部分のモデルの切り口に与える方法です。切り口は応力が集まる所から十分に離すこと、部分を細かくしても全体の動きが変わらないことが前提です。部分が全体の硬さを大きく変えるなら、全体のモデルから作り直します。
        </Callout>
        <MovieLink n={5} label="要素の選び方" onStage={onStage} />
      </Section>

      <Section id="mx-pl" no="くわしく3" title="弾塑性解析の中身(映像3 の続き)" lead="映像3 では「降伏したら力が回る」「荷重を刻んで繰り返す」とだけ言いました。ここでは、報告書や協議で出てくる言葉を、その意味とあわせて並べます。">
        <Table
          head={['言葉', '意味', '答えへの効き方']}
          rows={[
            ['降伏の判定(ミーゼス)', '縦・横・ずれの応力をまとめた値が、引張試験の降伏の応力に達したら降伏', '降伏の応力の入力値(規格値か実測値か)で、降伏の始まりが変わる'],
            ['硬化(ひずみ硬化)', '降伏の後も、伸びるにつれて少しずつ力が増える性質', '「硬化なし(完全弾塑性)」は耐力を低めに出す。入れ方(等方・移動)は繰り返し荷重で効く'],
            ['荷重の刻み(増分)', '荷重を少しずつ増やして、1段ずつ解く', '刻みが粗いと、降伏の広がりを飛ばして答えがずれることがある'],
            ['収束(ニュートン法)', '1段の中で「今の硬さで解く → ずれを直す」を、ずれが十分小さくなるまで繰り返す', '収束しない段で計算が止まる。止まった所を「耐力」と読み違えない'],
            ['変位で制御', '荷重のかわりに、動きの量を少しずつ増やす', '荷重が下がり始める頂上の先まで追える(映像6 の弧長法も同じ目的)'],
          ]}
        />
        <Callout tone="check" title="報告書で確かめること(材料の非線形)">
          ① 材料の入力(降伏の応力・硬化の有無と形)② 荷重の刻み方と、どの段まで収束したか ③ 降伏した範囲の図(どこまで広がったか)④ 形の非線形も入れたか(入れていなければ座屈は出ていない)。
        </Callout>
        <MovieLink n={3} label="材料の非線形" onStage={onStage} />
      </Section>

      <Section id="mx-geo" no="くわしく4" title="形の非線形の中身(映像4 の続き)" lead="映像4 では「変形した形で釣り合いを取り直す」とだけ言いました。ここでは、報告書や協議で出てくる言葉を並べます。">
        <Table
          head={['言葉', '意味', '答えへの効き方']}
          rows={[
            ['幾何剛性(初期応力剛性)', '押されている部材は横に柔らかく、引かれている部材は硬くなる効果を、硬さの表に足したもの', '押す力が大きい部材ほど効く。固有値座屈解析(映像6)もこれを使う'],
            ['P-Δ・P-δ', '骨組みの傾き(Δ)、部材のたわみ(δ)で、押す力の位置がずれる効果', 'ビーム要素では P-δ を入れるかどうかが設定や要素の分け方で変わる。1部材1要素だと P-δ を取りこぼすことがある'],
            ['大変形(有限変形)', '回転や形の変化が大きく、小さい変形の式が使えない場合の扱い', 'ケーブル・薄い膜・大きく曲がる部材で要る。鋼の骨組みの座屈なら、多くは「変形した形で釣り合う」までで足りる'],
            ['追従荷重', '水圧のように、面が傾くと向きも変わる荷重', '水を受けて大きく変形する薄い板などで、荷重の向きを変えるかどうかで答えが変わることがある'],
          ]}
        />
        <Callout tone="check" title="報告書で確かめること(形の非線形)">
          ① 幾何学的非線形の設定が ON か(ソフトの「大変形」「NLGEOM」などの切り替え)② 部材を何要素に分けたか(P-δ を拾えるか)③ 荷重の向きを固定したか、面に追従させたか ④ 材料の非線形と組み合わせたか(形だけなら降伏は出ない)。
        </Callout>
        <MovieLink n={4} label="形の非線形" onStage={onStage} />
      </Section>

      <Section id="mx-buck" no="くわしく5" title="座屈の解析の中身(映像6 の続き)" lead="映像6 では3つの道を並べました。ここでは、報告書や協議で確かめる点を並べます。">
        <Table
          head={['項目', '確かめること', 'なぜ']}
          rows={[
            ['線形固有値座屈の基準の荷重', 'どの荷重に倍率 α_cr を掛けたか。自重など倍率をかけない荷重を分けたか', '全部の荷重に倍率を掛けると、自重まで何倍にもした値になる'],
            ['座屈の形(モード)', '1番目だけでなく、近い倍率の形がほかにないか', '局部座屈と全体座屈の倍率が近いと、互いに影響し合う(連成)'],
            ['初期のゆがみの入れ方', '形(座屈の形を使うことが多い)と大きさ(長さの 1/1000 など)、向き', '大きさと向きで耐力が変わる。最も弱くなる形を選ぶのが基本'],
            ['残留応力', '入れたか。入れないなら、その分をゆがみの大きさで見込んだか', '溶接の柱では耐力を下げる(座屈ラボの映像3)'],
            ['解き方', '頂上を越えたことを確かめたか(変位制御・弧長法)', '荷重制御で計算が止まった所を、耐力と読み違えない'],
            ['別途照査との関係', 'FEM で座屈させたのか、FEM の応力を許容値と比べたのか', '答えの意味が違う。後者は比べる応力の取り方が要'],
          ]}
        />
        <Callout title="頂上の先は、荷重ではなく変位で刻む(映像6 から移した話)">
          荷重を刻んで押すと、頂上(耐力)より大きな荷重では釣り合う答えがないので、計算がそこで止まります。止まった所を耐力と読むと、本当に頂上だったのか、計算が収束しなかっただけなのかが分かりません。曲がり(変位)を刻めば下り坂まで追えて、頂上を越えたことを確かめられます。弧長法も同じ目的の解き方です。
        </Callout>
        <Callout tone="point" title="座屈ラボとのつながり">
          理想の柱の座屈の力(オイラーの式)は座屈ラボの映像2、初期のゆがみと残留応力で強さが下がる理由は映像3、設計の式(許容値)は映像4〜6 で扱っています。
        </Callout>
        <MovieLink n={6} label="座屈を解析する" onStage={onStage} />
      </Section>

      <Section id="mx-dyn" no="くわしく6" title="揺れの解析の中身(映像7 の続き)" lead="映像7 では、固有値・応答スペクトル・時刻歴を並べました。ここでは、報告書や協議で確かめる点を並べます。">
        <Table
          head={['項目', '確かめること', 'なぜ']}
          rows={[
            ['モードの数', '重さの何割までのモードを使ったか(有効質量の和。目安は 9 割)', '少ないと、高い次の揺れを取りこぼす'],
            ['組み合わせ方', '二乗和の平方根(SRSS)か、近い周期どうしを考えた CQC か', '周期が近いモードが並ぶと、SRSS は外れることがある'],
            ['減衰', '何 % にしたか。どのモードに合わせたか', '揺れの大きさに直接効く。大きくすると答えが小さくなる'],
            ['揺れの記録', 'どの記録を何本使い、どう選んだか', '時刻歴の答えは、使った記録で変わる'],
            ['水の扱い', '付加質量・地震のときに水が押す力をどう入れたか(式か、水の要素か)', '周期と荷重の両方が変わる'],
            ['非線形の時刻歴', '降伏した部材と、揺れの後に残る変形', '線形では出ない。残る変形は、使い続けられるかに効く'],
          ]}
        />
        <Callout tone="warn" title="応答スペクトルの値は「同時」ではない">
          モードごとの最大を組み合わせた値なので、同じ時刻に起きる値ではなく、向き(プラスかマイナスか)も分かりません。違う部位の値を足し引きしたり、応力の成分を組み合わせてミーゼス応力を出したりするときは、扱い方に注意が要ります。
        </Callout>
        <MovieLink n={7} label="揺れを解析する" onStage={onStage} />
      </Section>

      <Section id="mx-check" no="くわしく7" title="答えの確かめ方(映像9 の続き)" lead="映像9 では、メッシュ・特異点・荷重の点・手計算を見ました(支え方は映像8)。ここでは、報告書で確かめる点と、特異点の扱い方を並べます。">
        <Table
          head={['項目', '確かめること', 'なぜ']}
          rows={[
            ['メッシュの収束', '読んだ所の細かさを2〜3通り変えて、値がどれだけ変わったか', '粗いと穴の縁などの値を小さく見積もる'],
            ['特異点', '鋭い入り隅・点の荷重・点の支えの値を読んでいないか', '細かくするほど増え続け、どの値も「正しい」と言えない'],
            ['読み方の決まり', 'ホットスポット応力(溶接の止端から決まった距離の値を外挿)・公称応力・断面力など、何で評価したか', '照査の式ごとに、どの応力と比べるかが決まっている'],
            ['支え方', 'ピン・固定・ばね。その値の根拠と、安全側か', 'たわみ・曲げ・反力が何倍も変わる'],
            ['荷重', '大きさ・向き・かけた範囲・組み合わせ。自重や水圧の入れ漏れ', '入力が違えば、きれいに違う答えが出る'],
            ['検証', '反力の合計、手計算・理論解・既往の解析との比較', '単位の取り違えなどの大きな誤りを見つける一番の近道'],
          ]}
        />
        <Callout tone="warn" title="特異点の値で「降伏した」「足りない」と言わない">
          鋭い入り隅や点の荷重の下の最大値は、要素を細かくすれば、いくらでも大きくなります。ここを根拠に判断しているときは、角の丸み(実際の形)を入れたか、決まった読み方(少し離れた所の値・ホットスポット応力・断面力)で評価したかを確かめます。
        </Callout>
        <Callout tone="point" title="収束の確かめ方の目安">
          読みたい所のまわりだけを細かくしていけばよく、全体を細かくする必要はありません。要素の大きさを半分にして、値の変化が数 % 以内なら、落ち着いたとみることが多いです(どこまでを許すかは目的による)。
        </Callout>
        <MovieLink n={9} label="答えを疑う" onStage={onStage} />
      </Section>
    </div>
  );
}
