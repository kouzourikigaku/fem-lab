// claude.ai の Artifact(非公開のページ)に出すための形を作る: artifact-out/index.html と artifact-out/assets/*
// Artifact のページは <html>・<head>・<body> を付けずに書く(公開のときに包まれる)。使い方: npm run artifact
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const js = html.match(/src="\.\/(assets\/[^"]+\.js)"/)[1];
const css = html.match(/href="\.\/(assets\/[^"]+\.css)"/)[1];
rmSync('artifact-out', { recursive: true, force: true });
mkdirSync('artifact-out/assets', { recursive: true });
cpSync('dist/assets', 'artifact-out/assets', { recursive: true });
writeFileSync(
  'artifact-out/index.html',
  `<title>FEMラボ</title>
<meta name="theme-color" content="#f3f6fa">
<link rel="stylesheet" href="${css}">
<style>html,body{background:#eef2f8;color:#1b2740}</style>
<div id="root"></div>
<script type="module" src="${js}"></script>
`,
);
const files = readdirSync('artifact-out/assets').map((f) => ({ path: `assets/${f}` }));
writeFileSync('artifact-out/files.json', JSON.stringify(files));
console.log(`artifact-out: ${files.length} files (${js}, ${css})`);
