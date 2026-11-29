# FEMラボ(fem-lab) — 作業を始める人へ(Codex / Antigravity / Claude Code 共通)

構造の FEM 解析を、3D の映像(15章・6分野)と補足ページで学ぶ Web アプリ。Vite + React + TypeScript + Tailwind + three.js。**返答は日本語**。

## 最初に読むもの
- 引き継ぎ書は非公開のリポジトリ kouzourikigaku/lab-notes の `fem-lab/HANDOFF.md`(このフォルダの隣 `../lab-notes/fem-lab/HANDOFF.md`)。**まずこれだけ読む。** いまの状態・決まり・確かめ方・コードの地図が書いてある。
- 同じフォルダの長い記録(`CLAUDE.md` など)は、直す場面のファイル名や言葉で検索して、要る所だけ読む。
- 作業を始める前に `git status` で未コミットの変更がないか確かめる。同じリポジトリを2つの道具で同時に編集しない。

## このリポジトリは公開
- コード・コメント・画面の文・コミットの文に、依頼の言葉の引用や、個人・職場・自宅に関わることを書かない。経緯の記録は lab-notes に書く。
- 公開の前に、引き継ぎ書の「必ず守る決まり」にある語の確認を行う。
- 力学は正確に。模式図・誇張は画面で断る。場面を消す・映像を足す・順番を変えるときは、先に案を見せて了承を得る。

## コマンド
- `npm install` → `npm run dev` / `npm run build`(型チェック込み)/ `npm test`
- main に push すると GitHub Actions が GitHub Pages(https://kouzourikigaku.github.io/fem-lab/)に公開する。

## 終えるとき
- build と test が通ることを確かめ、直した場面を PC とスマホの大きさで見てから commit・push する。
- lab-notes の `fem-lab/HANDOFF.md` の「いまの状態」を更新し、日付と書いたもの(Claude / Codex / Antigravity)を添えて commit・push する。
