// claude.ai の Artifact(非公開のページ)に出すための形を作る: artifact-out/index.html と artifact-out/assets/*
// JS は入口の1本から残り(assets/*.js)を相対の道で読むので、assets は全部出す。使い方: npm run artifact
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const js = html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1];
const css = html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1];
rmSync('artifact-out', { recursive: true, force: true });
mkdirSync('artifact-out/assets', { recursive: true });
cpSync('dist/assets', 'artifact-out/assets', { recursive: true });
writeFileSync(
  'artifact-out/index.html',
  `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>FEMラボ</title>
<meta name="claude:search" content="構造の FEM 解析を頼む人・受け取る人のための教材。1本の鋼の桁を 3D でつかんで動かし、要素、つり合い、応力、支え、メッシュの細かさ、降伏を8つの場面で学ぶ。くわしい章の映像と、報告書を読む演習もある。明るい画面の操作できる教科書。">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="theme-color" content="#f3f6fa">
<link rel="stylesheet" href="${css}">
<style>html,body{background:#eef2f8;color:#1b2740}</style>
</head>
<body>
<div id="root"></div>
<script type="module" src="${js}"></script>
</body>
</html>
`,
);
const files = readdirSync('artifact-out/assets').map((f) => ({ path: `assets/${f}` }));
writeFileSync('artifact-out/files.json', JSON.stringify(files));
console.log(`artifact-out: ${files.length} files (${js}, ${css})`);
