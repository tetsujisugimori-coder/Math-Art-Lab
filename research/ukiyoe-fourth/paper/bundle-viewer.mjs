import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const [dependencyRoot, formulaRoot, output] = process.argv.slice(2).map(resolvePath);
function resolvePath(path) { return resolve(path); }
if (!dependencyRoot || !formulaRoot || !output) throw new Error('Usage: node bundle-viewer.mjs WORKSPACE FORMULA_CHECKOUT NEW_OUTPUT');
const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(dependencyRoot, 'package.json'));
const esbuild = require('esbuild');
const bundle = await esbuild.build({
  entryPoints: [join(here, 'viewer-entry.mjs')],
  bundle: true,
  format: 'iife',
  write: false,
  minify: true,
  nodePaths: [join(dependencyRoot, 'node_modules')],
  alias: { 'original-canvas-renderer': join(formulaRoot, 'research/ukiyoe/render.mjs') },
  legalComments: 'inline',
});
await mkdir(output);
await Promise.all([
  copyFile(join(here, 'index.html'), join(output, 'index.html')),
  copyFile(join(here, 'viewer.css'), join(output, 'viewer.css')),
  copyFile(join(dirname(require.resolve('three')), '..', 'LICENSE'), join(output, 'LICENSE-Three.js.txt')),
  writeFile(join(output, 'viewer.js'), bundle.outputFiles[0].contents, { flag: 'wx' }),
]);
console.log(JSON.stringify({ esbuild: esbuild.version, three: require('three').REVISION, bytes: bundle.outputFiles[0].contents.length }));
