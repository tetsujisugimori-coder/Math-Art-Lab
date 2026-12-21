import {createRequire} from 'node:module';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const {build} = require(process.env.FORMULA_ESBUILD || 'esbuild');
const [file, head = '', tree = ''] = process.argv.slice(2);
if (!file || Boolean(head) !== Boolean(tree) || [head, tree].some((oid) => oid && !/^[a-f0-9]{40}$/.test(oid))) {
  throw new Error('Usage: node research/formula-analysis/build.mjs OUTPUT.html [HEAD TREE]');
}

const output = resolve(file);
const sources = new Set(['studio.js', 'stage.js', 'engine.js', 'works.js', 'synthetic.js', 'bounds.js', 'history.js',
  'ukiyoe-works.js', 'ukiyoe-common.js', 'ukiyoe-landscapes.js', 'ukiyoe-people.js', 'presentation.js',
  'model-identity.js', 'original-works.js', 'hybrid.js', 'streams.js',
  'phase4-works.js', 'phase4-analysis.js', 'phase4-timeline.js', 'worker-diagnostics.js',
  'phase5-works.js', 'phase5-metrics.js', 'phase5-properties.js', 'phase5-cache.js', 'phase5-forecast.js',
  'phase5-worker-client.js', 'phase5-coordinate-worker.js',
  'phase6-works.js', 'phase6-proof.js', 'phase6-lod.js', 'phase6-observation.js', 'phase6-timing.js', 'phase6-raster.js',
  'phase7-artworks.js', 'phase7-proof-lab.js', 'phase7-replay-client.js', 'phase7-replay-worker.js', 'phase8-artworks.js', 'phase9-artworks.js']);
const sourceModules = {
  name: 'studio-sources',
  setup(builder) {
    builder.onResolve({filter: /^(?:studio:|\.\/)/}, ({path}) => {
      const name = path.replace(/^(?:studio:|\.\/)/, '');
      if (!sources.has(name)) throw new Error('Unrecognized studio module: ' + name);
      return {path: name, namespace: 'studio'};
    });
    builder.onLoad({filter: /\.js$/, namespace: 'studio'}, async ({path}) => ({
      contents: await readFile(resolve(directory, path), 'utf8'), loader: 'js',
    }));
  },
};
const [html, css, bundle, worker, replay] = await Promise.all([
  readFile(resolve(directory, 'index.html'), 'utf8'),
  readFile(resolve(directory, 'studio.css'), 'utf8'),
  build({entryPoints: ['studio:studio.js'], plugins: [sourceModules], bundle: true, format: 'iife', target: ['es2022'], write: false, legalComments: 'inline'}),
  build({entryPoints: ['studio:phase5-coordinate-worker.js'], plugins: [sourceModules], bundle: true, format: 'iife', target: ['es2022'], write: false}),
  build({entryPoints: ['studio:phase7-replay-worker.js'], plugins: [sourceModules], bundle: true, format: 'iife', target: ['es2022'], write: false}),
]);
const script = ('globalThis.formulaCoordinateWorker = ' + JSON.stringify(worker.outputFiles[0].text) + ';\n'
  + 'globalThis.formulaReplayWorker = ' + JSON.stringify(replay.outputFiles[0].text) + ';\n'
  + bundle.outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
const byVersion = head ? html.replace('<html lang="ja">', '<html lang="ja" data-revision="' + head + '" data-tree="' + tree + '">') : html;
const portable = byVersion
  .replace('<link rel="stylesheet" href="./studio.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="./studio.js"></script>', () => '<script>\n' + script + '</script>');
await mkdir(dirname(output), {recursive: true});
await writeFile(output, portable, {flag: 'wx'});
