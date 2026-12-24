import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Night Duel Baseball</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#060a14}#app{position:fixed;inset:0}</style>
</head><body><div id="app"></div><script>${js}</script></body></html>`);
console.log('dist/index.html', (js.length / 1024).toFixed(0) + ' KB');
