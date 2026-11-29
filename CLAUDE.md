# FEMラボ(fem-lab)

構造の FEM 解析の手法の分類を 3D の映像と補足ページで学ぶ Web アプリ。 Vite + React + TypeScript + Tailwind + three.js。**返答は日本語**。

## 作業を始める前に
- 引き継ぎの記録は Private のリポジトリ **kouzourikigaku/lab-notes** の `fem-lab/` にある。**まず `fem-lab/HANDOFF.md`(短い引き継ぎ書。Codex・Antigravity と共通)を読む。** 経緯・定石・落とし穴の長い記録は同じフォルダの CLAUDE.md・HANDOFF_NEW_TOPICS.md(要る所を検索して読む)。記録の更新もそちらへ commit・push する。入口の決まりは `AGENTS.md` と同じ。
- **このリポジトリは公開**。コード・コメント・画面の文・コミットの文に、依頼の言葉の引用や、個人・職場・自宅に関わることを書かない。

## コマンド
`npm install` → `npm run dev` / `npm run build`(型チェック込み)/ `npm test`
main に push すると GitHub Actions が GitHub Pages に公開する。
