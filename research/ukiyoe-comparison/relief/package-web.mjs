import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [sourceArg, outputArg] = process.argv.slice(2);
const source = resolve(sourceArg);
const output = resolve(outputArg);
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(source, 'package.json'));
const esbuild = require('esbuild');
const html = `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>浪裏の層と視点</title>
<style>
:root{font:16px system-ui;color:#eef0ed;background:#172a34;color-scheme:dark}*{box-sizing:border-box}body{margin:0 auto;padding:clamp(16px,4vw,48px);max-width:1380px}h1{font-size:clamp(27px,5vw,45px);margin:0 0 16px;color:#e6d6ae}h2{font-size:16px;margin:0 0 10px}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.panels section{background:#233b4a;padding:12px;border-radius:7px}canvas{display:block;width:100%;height:auto}.controls{display:flex;flex-wrap:wrap;gap:12px 22px;margin:20px 0}.controls label{display:flex;align-items:center;gap:6px}select,input{font:inherit}:focus-visible{outline:3px solid #eed5a2;outline-offset:3px}.notes{line-height:1.6;max-width:70ch;color:#cfdbdc}@media(max-width:680px){.panels{grid-template-columns:1fr}}
</style>
<main><h1>浪裏の層と視点</h1>
<div class="panels"><section><h2>数式画 · Canvas 2D</h2><canvas id="flat" role="img" aria-label="神奈川沖浪裏をもとにした数式画"></canvas></section>
<section><h2>数式画の立体試作</h2><div id="study"></div></section></div>
<div class="controls"><label>投影と厚み<select id="view"><option value="orthographic">平行投影 · 薄い層</option><option value="perspective">透視投影 · 押し出し</option></select></label>
<label>層間隔<input id="depth" type="range" min="0" max="1" step="0.02" value="0.42"></label><label>視点<input id="angle" type="range" min="-36" max="36" step="1" value="0"></label></div>
<p class="notes" id="status" role="status"></p><p class="notes">同じ数式を精細度2・時刻0で評価。波の輪郭は固定し、層の間隔、カメラ、押し出しの厚みを比較できます。</p>
</main><script src="compare.js"></script></html>`;

await mkdir(output);
const bundle = await esbuild.build({
  entryPoints: [join(here, 'compare-web.mjs')],
  format: 'iife', bundle: true, minify: true, write: false,
  nodePaths: [join(source, 'node_modules')],
  alias: {
    'wave-formula-sample': join(here, 'wave-geometry.json'),
    'original-canvas-renderer': join(source, 'research/ukiyoe/render.mjs'),
  },
  legalComments: 'inline',
});

const threeLicense = join(dirname(require.resolve('three')), '..', 'LICENSE');
await Promise.all([
  writeFile(join(output, 'index.html'), html, { flag: 'wx' }),
  writeFile(join(output, 'compare.js'), bundle.outputFiles[0].contents, { flag: 'wx' }),
  writeFile(join(output, 'LICENSE-Three.js.txt'), await readFile(threeLicense), { flag: 'wx' }),
]);
console.log(`${basename(output)}: index.html, compare.js, LICENSE-Three.js.txt`);
