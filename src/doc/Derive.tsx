import { Callout, Eq, M, MovieLink, P, Section, Step, Table, Toc, UL } from './ui.tsx';

/**
 * 章「式の導出」。映像の「導き方 ›」は、ここの節の頭(d1・d2)へ飛ぶ。
 * 導出1 バネから K u = F へ(映像1 の棒)/ 導出2 面の要素(映像1 の板)/ 導出3 ニュートン法 / 導出4 固有値座屈 / 導出5 固有値解析 / 導出6 運動方程式
 */
export default function Derive({ onStage }: { onStage: (n: number, part?: number) => void }) {
  return (
    <div>
      <Toc
        items={[
          ['d1', '導出1 バネから K u = F へ(2章)'],
          ['d2', '導出2 面の要素(2章)'],
          ['d3', '導出3 荷重を刻んで解く(7章)'],
          ['d4', '導出4 固有値座屈(8章)'],
          ['d5', '導出5 固有値解析(11章)'],
          ['d6', '導出6 揺れの運動方程式(11章)'],
        ]}
      />
      <Section
        id="d1"
        no="導出1"
        title="バネから K u = F へ"
        goal={String.raw`K\,u=F`}
        goalNote="K = 全体の剛性(バネの硬さを足し込んだ表)、u = 節点の変位、F = 節点にかかる力"
        needs={[]}
        lead="1本のバネの「力と伸び」の関係を、節点ごとの力の釣り合いでつなぐと、連立方程式 K u = F になる。FEM の計算の骨組みはこれだけ。"
      >
        <Step n={1} title="1つの要素の硬さ k = EA/L">
          <P>
            長さ <M>L</M>、断面積 <M>A</M> の棒を <M>\Delta</M> だけ伸ばすと、ひずみは <M>{String.raw`\varepsilon=\Delta/L`}</M>、応力は <M>{String.raw`\sigma=E\varepsilon`}</M>、力はそれに断面積を掛けて
          </P>
          <Eq n="1" tex={String.raw`f=\sigma A=\dfrac{EA}{L}\,\Delta=k\,\Delta,\qquad k=\dfrac{EA}{L}`} note="棒の要素は、硬さ k のバネと同じ。太い(A が大きい)ほど、短い(L が小さい)ほど硬い。" />
        </Step>
        <Step n={2} title="要素の表(2×2)">
          <P>
            要素の左の節点の変位を <M>u_a</M>、右を <M>u_b</M> とすると、伸びは <M>{String.raw`\Delta=u_b-u_a`}</M>。ここで <M>f</M> は「この変形を保つために、要素の両端の節点に外から加える力」(節点力)とします。右の節点には伸ばす向きに <M>{String.raw`f_b=k(u_b-u_a)`}</M>、左は逆向きで <M>{String.raw`f_a=k(u_a-u_b)`}</M>。バネが節点を引き戻す力は、これと同じ大きさで向きが逆です。まとめて書くと
          </P>
          <Eq n="2" tex={String.raw`\begin{bmatrix} f_a\\ f_b\end{bmatrix}=k\begin{bmatrix} 1&-1\\-1&1\end{bmatrix}\begin{bmatrix} u_a\\ u_b\end{bmatrix}`} note="どの行も「自分の動き − 相手の動き」に k を掛けた形。行を足すと 0 になる(両端の力は釣り合っている)。" />
          <Callout title="表の読み方: 1列 = 片方だけを 1 動かす実験">
            a を押さえて b だけを 1 動かす(<M>{String.raw`u_a=0,\ u_b=1`}</M>)と、(2) は <M>{String.raw`f_a=-k,\ f_b=+k`}</M>。b にはその動きを保つ +k の力が要り、押さえた a は逆向きに −k で引っ張られます。これが表の2列目です。a だけを動かすと1列目(+k, −k)。両方が動いたときは、2つの実験を足し合わせるだけです(線形だから)。
          </Callout>
        </Step>
        <Step n={3} title="節点ごとの釣り合いで足し込む">
          <P>
            2章の棒(硬さ ① 3k₀、② 2k₀、③ k₀)の節点1 には、① と ② の2本がつながっています。節点1 で、2本のバネの力の合計が外から節点にかかる力 <M>F_1</M> と釣り合うので
          </P>
          <Eq n="3" tex={String.raw`\begin{aligned}&3k_0(u_1-u_0)+2k_0(u_1-u_2)=F_1\\ \Longrightarrow\;&k_0\,(-3u_0+5u_1-2u_2)=F_1\end{aligned}`} />
          <P>これが K の節点1 の行です。全部の節点で同じことをすると、要素の表 (2) を節点の番号の場所へ足し込んだのと同じ表になります。列で読むと「節点1 だけを 1 動かしたときに、各節点に要る力(−3、5、−2、0)」で、2章の「全体の表 K」の実験そのものです。K は対称なので、節点1 の行と列は同じ数字になります。</P>
          <Eq
            n="4"
            strong
            tex={String.raw`k_0\begin{bmatrix} 3&-3&0&0\\-3&5&-2&0\\0&-2&3&-1\\0&0&-1&1\end{bmatrix}\begin{bmatrix} u_0\\u_1\\u_2\\u_3\end{bmatrix}=\begin{bmatrix} R\\0\\0\\P\end{bmatrix}`}
            note="R は壁の反力、P は先端を引く力。要素でつながっていない節点どうしの所は 0。大きなモデルでも K の大半は 0 になる。"
          />
        </Step>
        <Step n={4} title="支えを入れて解く">
          <P>
            (4) はこのままでは解けません。どの行も足すと 0 になり、棒全体を同じだけずらしても(<M>u_0=u_1=u_2=u_3</M>)力が 0 のままだからです。壁の節点は動かない <M>u_0=0</M> を入れ、0 行目と 0 列目を外して残りを解きます。
          </P>
          <Eq n="5" tex={String.raw`k_0\begin{bmatrix} 5&-2&0\\-2&3&-1\\0&-1&1\end{bmatrix}\begin{bmatrix} u_1\\u_2\\u_3\end{bmatrix}=\begin{bmatrix} 0\\0\\P\end{bmatrix}\;\Longrightarrow\; u=\dfrac{P}{k_0}\left(\tfrac{1}{3},\,\tfrac{5}{6},\,\tfrac{11}{6}\right)`} />
          <P>
            反力は、外した 0 行目に解を入れて <M>{String.raw`R=k_0(3u_0-3u_1)=-P`}</M>。壁が P と同じ大きさで左へ引き戻しています。
          </P>
          <Callout tone="warn" title="解析ソフトで「解けない」と出るとき">
            支えが足りないと、K は解けない表(特異な行列)になります。ソフトによっては「ピボットが 0」「剛体移動」などの警告になります。支えをわずかに足して無理に解くと、それらしい答えが出てしまうことがあるので、支えの入れ方は報告書で必ず確かめます。
          </Callout>
        </Step>
        <Step n={5} title="変位から、ひずみと応力">
          <Eq n="6" tex={String.raw`\varepsilon_e=\dfrac{u_b-u_a}{L},\qquad \sigma_e=E\,\varepsilon_e`} note="2章の棒では σ = P/(3A₀)、P/(2A₀)、P/A₀。どの要素も力は P で、手計算の「力 ÷ 面積」と一致する。" />
          <P>FEM が直接求めるのは変位で、応力は変位の差から後で計算した値です。このため、同じ分割でも応力は変位より粗い精度になります。</P>
        </Step>
        <MovieLink n={1} label="要素 = バネ → 足し合わせ → 支えて解く" onStage={onStage} />
      </Section>

      <Section
        id="d2"
        no="導出2"
        title="面の要素(4節点の四角形)"
        goal={String.raw`k_e=\displaystyle\int_{A} B^{\mathsf T} D\,B\;t\,dA`}
        goalNote="B = 節点の変位からひずみを出す表、D = ひずみから応力を出す表(材料)、t = 板厚"
        needs={[['d1', '導出1 バネから K u = F へ']]}
        lead="板の要素も、やることは棒と同じ。「節点の変位 → 要素の中のひずみ → 応力 → 節点の力」の関係を表にして、足し込む。違うのは、節点が2方向に動くことと、要素の中のひずみが場所で変わること。"
      >
        <Step n={1} title="要素の中の変位は、角の4節点の変位で決める">
          <P>
            四角形を、<M>{String.raw`\xi,\eta`}</M>(それぞれ −1〜1)の正方形に写して考えます。角の節点 <M>i</M> の重み(形の関数)を
          </P>
          <Eq n="7" tex={String.raw`\begin{aligned}&N_i=\tfrac14(1+\xi_i\xi)(1+\eta_i\eta)\\ &u=\sum_{i=1}^{4}N_i\,u_i,\quad v=\sum_{i=1}^{4}N_i\,v_i\end{aligned}`} note="ξi・ηi は角の位置(±1)。重みは自分の角で 1、ほかの角で 0。辺の上では直線的に変わるので、辺はまっすぐのまま。これが2章の「要素の中の約束」。" />
        </Step>
        <Step n={2} title="ひずみ = B × 節点の変位">
          <P>
            ひずみは変位の傾き(<M>{String.raw`\varepsilon_x=\partial u/\partial x`}</M>、<M>{String.raw`\varepsilon_y=\partial v/\partial y`}</M>、<M>{String.raw`\gamma_{xy}=\partial u/\partial y+\partial v/\partial x`}</M>)なので、(7) を微分すると、8つの節点の変位に掛ける表 <M>B</M> ができます。
          </P>
          <Eq n="8" tex={String.raw`\begin{bmatrix}\varepsilon_x\\ \varepsilon_y\\ \gamma_{xy}\end{bmatrix}=B\,\begin{bmatrix}u_1& v_1& \cdots & u_4& v_4\end{bmatrix}^{\mathsf T}`} note="棒では ε = (u_b − u_a)/L で、B にあたるのは [−1/L, 1/L]。" />
        </Step>
        <Step n={3} title="応力 = D × ひずみ(平面応力)">
          <Eq n="9" tex={String.raw`\begin{bmatrix}\sigma_x\\ \sigma_y\\ \tau_{xy}\end{bmatrix}=\dfrac{E}{1-\nu^2}\begin{bmatrix}1&\nu&0\\ \nu&1&0\\0&0&\tfrac{1-\nu}{2}\end{bmatrix}\begin{bmatrix}\varepsilon_x\\ \varepsilon_y\\ \gamma_{xy}\end{bmatrix}=D\,\varepsilon`} note="ν はポアソン比(鋼で約 0.3)。縦に引くと横が縮む効果。棒の σ = Eε にあたる。" />
        </Step>
        <Step n={4} title="要素の剛性 = Bᵀ D B を面積で足す">
          <P>節点の力が仮の小さな変位にする仕事と、要素の中の応力が対応する仮のひずみにする仕事が等しい(仮想仕事の原理)、という関係から</P>
          <Eq n="10" strong tex={String.raw`k_e=\int_{A} B^{\mathsf T} D\,B\;t\,dA\qquad(8\times 8\ \text{の表})`} note="面積の積分は、要素の中の4点(ガウス点)で値を求めて重みを掛けて足す(2×2 の積分)。棒では k = (1/L)·E·(1/L)·A·L = EA/L で、(1) と同じになる。" />
          <P>あとは棒と同じで、要素の表を節点の番号の場所へ足し込み、支えを入れて K u = F を解きます。</P>
        </Step>
        <Step n={5} title="応力は、どこの値か">
          <P>
            応力は、変位を (8)(9) に入れて要素の中のガウス点で求めるのがいちばん正確です。色の図にするときは、それを節点へ延ばし、まわりの要素の値を平均することが多い(2章の色もこの方法)。設定によって、平均した値か要素ごとの値かが変わり、応力が急に変わる所(穴の縁など)では数字も変わります。報告書の最大応力を読むときは、どちらの値かを確かめます。
          </P>
          <Table
            head={['', '棒の要素', '板の要素(4節点の四角形)']}
            rows={[
              ['節点の未知数', '1つ(伸びる向き)', '2つ(横と縦)'],
              ['変位 → ひずみ', 'ε = (u_b − u_a)/L', 'ε = B u_e'],
              ['ひずみ → 応力', 'σ = E ε', 'σ = D ε'],
              ['要素の硬さ', 'k = EA/L(2×2)', 'k_e = ∫ BᵀDB t dA(8×8)'],
            ]}
          />
        </Step>
        <MovieLink n={1} label="板に戻る(未知数は節点 × 2)" onStage={onStage} />
      </Section>

      <Section
        id="d3"
        no="導出3"
        title="荷重を刻んで解く(ニュートン法)"
        goal={String.raw`K_t\,\Delta u=F-R(u)`}
        goalNote="K_t = 今の硬さ(接線剛性)、F = かけた荷重、R(u) = 今の形と応力から出る内力"
        needs={[['d1', '導出1 バネから K u = F へ']]}
        lead="降伏すると硬さが変わるので、K u = F を一度では解けない。荷重を刻み、各段で「今の硬さで解く → 釣り合いのずれを直す」を繰り返す。"
      >
        <Step n={1} title="釣り合いのずれ">
          <P>
            変位 <M>u</M> のときに部材の中から出る力(内力)を <M>R(u)</M> とします。線形なら <M>R=Ku</M> ですが、降伏すると力は頭打ちになり、<M>u</M> に比例しません。釣り合いは <M>{String.raw`R(u)=F`}</M>、ずれは <M>{String.raw`F-R(u)`}</M> です。
          </P>
        </Step>
        <Step n={2} title="今の硬さで、ずれを直す">
          <P>今の変位のまわりで、内力を直線で近似します(今の傾き = 接線剛性 K_t)。</P>
          <Eq n="11" strong tex={String.raw`K_t\,\Delta u=F-R(u),\qquad u\leftarrow u+\Delta u`} note="ずれが十分小さくなるまで繰り返す(収束)。降伏した所は K_t が小さくなる。7章の曲線の上の紫の折れ線がこれ。" />
        </Step>
        <Step n={3} title="頂上の先は、変位で刻む">
          <P>
            荷重で刻むと、荷重が頭打ちになる所(耐力)で「次の荷重」に届く答えがなくなり、計算が止まります。変位で刻む(変位制御)、または荷重と変位の両方を見ながら進む弧長法を使うと、頂上の先の下り坂まで追えます(10章)。
          </P>
        </Step>
        <MovieLink n={3} ch={10} label="非線形の解き方(荷重制御・変位制御・弧長法)" onStage={onStage} />
      </Section>

      <Section
        id="d4"
        no="導出4"
        title="押す力で柔らかくなる(固有値座屈)"
        goal={String.raw`(K+\alpha_{cr}K_G)\,\phi=0`}
        goalNote="K_G = 基準の荷重で生まれる幾何剛性(押す力で横に柔らかくなる分)、φ = 座屈の形"
        needs={[['d1', '導出1 バネから K u = F へ']]}
        lead="押されている部材は、横に押すと柔らかい(8章)。その柔らかくなる分を K_G として硬さから引き、硬さが 0 になる荷重を探すのが、線形固有値座屈。"
      >
        <Step n={1} title="いちばん簡単な例: 根元をバネで支えた棒">
          <P>
            長さ <M>L</M> の曲がらない棒を、根元の回転のバネ(硬さ <M>k_r</M>)で立て、上から <M>P</M> で押します。棒が <M>{String.raw`\theta`}</M> だけ傾くと、バネは <M>{String.raw`k_r\theta`}</M> で戻そうとし、押す力は腕 <M>{String.raw`L\theta`}</M>(小さな傾き)で <M>{String.raw`PL\theta`}</M> だけ倒そうとします。
          </P>
          <Eq n="12" tex={String.raw`(k_r-PL)\,\theta=M_{\text{横}}`} note="横から回す力 M_横 に対する硬さは k_r − PL。押す力が大きいほど柔らかい(8章の「押すと柔らかい」)。" />
        </Step>
        <Step n={2} title="硬さが 0 になる荷重 = 座屈">
          <Eq n="13" tex={String.raw`k_r-PL=0\quad\Rightarrow\quad P_{cr}=\dfrac{k_r}{L}`} note="これより大きいと、どれだけ小さな傾きも戻らない。" />
          <P>
            基準の荷重 <M>{String.raw`P_{ref}`}</M> を決めて <M>{String.raw`P=\alpha P_{ref}`}</M> と書くと、<M>{String.raw`(k_r-\alpha P_{ref}L)\theta=0`}</M>。<M>{String.raw`K=k_r`}</M>、<M>{String.raw`K_G=-P_{ref}L`}</M> とすれば、FEM の形
          </P>
          <Eq n="14" strong tex={String.raw`(K+\alpha_{cr}K_G)\,\phi=0`} note="たくさんの節点があるときも同じ形。この式を満たす α(固有値)と φ(固有ベクトル = 座屈の形)を求める。指定した向きに荷重を増やすときの、いちばん小さな正の α が α_cr(負の α は、荷重を逆向きにかけたときの座屈)。" />
        </Step>
        <Step n={3} title="前提">
          <UL
            items={[
              '座屈の前は線形(降伏しない、形の変化は小さい)。',
              'K_G は基準の荷重に比例させる。倍率を掛けたくない荷重(自重など)は、別に扱わないと意味が変わる。',
              '答えは理想の模型が弾性で座屈し始める倍率で、最終の耐力でも設計の照査でもない(柱は初期のゆがみと降伏で下がる。薄い板は座屈の後も耐えることがある)。',
            ]}
          />
        </Step>
        <MovieLink n={6} ch={8} at={9} label="座屈を解析する(線形固有値)" onStage={onStage} />
      </Section>

      <Section
        id="d5"
        no="導出5"
        title="揺れやすい形と周期(固有値解析)"
        goal={String.raw`(K-\omega^2M)\,\phi=0`}
        goalNote="M = 質量の表、ω = 固有円振動数、φ = 振動の形(モード)。周期 T = 2π/ω"
        needs={[['d1', '導出1 バネから K u = F へ']]}
        lead="揺れでは、ばねの力に「質量が加速度に逆らう力(慣性力)」が加わる。外から揺らさずに自由に揺れる形を探すと、固有値の問題になる。"
      >
        <Step n={1} title="重さ1つ・バネ1本">
          <P>
            重さ(質量)<M>m</M> がバネ <M>k</M> につながって揺れるとき、釣り合いは <M>{String.raw`m\ddot u+ku=0`}</M>(<M>{String.raw`\ddot u`}</M> は加速度)。<M>{String.raw`u=\phi\sin\omega t`}</M> と置くと <M>{String.raw`\ddot u=-\omega^2u`}</M> なので
          </P>
          <Eq n="15" tex={String.raw`(k-\omega^2m)\,\phi=0\quad\Rightarrow\quad \omega=\sqrt{\dfrac{k}{m}},\quad T=\dfrac{2\pi}{\omega}`} note="硬いほど、軽いほど周期は短い。水の付加質量で m が増えると、周期は長くなる(11章)。" />
        </Step>
        <Step n={2} title="たくさんの節点">
          <Eq n="16" strong tex={String.raw`(K-\omega^2M)\,\phi=0`} note="自由に動ける向きの数だけ、ω と φ の組(モード)が出る。11章の3階の塔なら3つ(0.50・0.18・0.12 秒)。" />
        </Step>
        <MovieLink n={7} ch={11} at={1} label="揺れを解析する(固有周期)" onStage={onStage} />
      </Section>

      <Section
        id="d6"
        no="導出6"
        title="揺れの運動方程式(時刻歴と応答スペクトル)"
        goal={String.raw`M\ddot u+C\dot u+Ku=-M\,\iota\,\ddot u_g`}
        goalNote="u = 地面に対するずれ、C = 減衰の表、ü_g = 地面の加速度、ι = 揺れの向きに 1 を並べた列"
        needs={[['d5', '導出5 揺れやすい形と周期']]}
        lead="地面が揺れると、地面に対するずれ u で見れば、各節点の質量に「地面の加速度 × 重さ」の力がかかったのと同じになる。"
      >
        <Step n={1} title="時刻歴: 小さな時間ずつ解く">
          <P>
            上の式を、0.01 秒のような小さな時間刻みで順に解きます(11章 はニューマーク法の平均加速度法)。各刻みで、加速度・速度・変位の関係を仮定して、K u = F と同じ形の連立方程式にして解きます。降伏などの非線形も、導出3 と同じ考え方で各刻みに入れられます。
          </P>
        </Step>
        <Step n={2} title="応答スペクトル: モードごとの最大を組み合わせる">
          <P>
            線形なら、ずれをモードの重ね合わせ <M>{String.raw`u=\sum_i \phi_i\,q_i(t)`}</M> で書けます。各モードは、周期 <M>T_i</M> の重さ1つ・バネ1本と同じ式になるので、その最大は応答スペクトル(周期ごとの最大の早見表)から読めます。最後に、モードごとの最大を組み合わせます。
          </P>
          <Eq n="17" tex={String.raw`u_{\max}\approx\sqrt{\sum_i\left(\beta_i\,\phi_i\,S_d(T_i)\right)^2}`} note="β_i は刺激係数(そのモードがどれだけ揺らされるか)、S_d は変位の応答スペクトル。二乗和の平方根(SRSS)。最大どうしの組合せなので、同じ時刻の値ではなく、向きもない。周期の近いモードが並ぶときは、モードどうしの相関を入れる CQC を使う。" />
        </Step>
        <MovieLink n={7} ch={11} at={2} label="揺れを解析する(時刻歴・応答スペクトル)" onStage={onStage} />
      </Section>
    </div>
  );
}
