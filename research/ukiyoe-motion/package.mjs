import { constants } from 'node:fs';
import { readFile, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { build } from 'esbuild';
import { films } from './films/catalog.mjs';
import { editionSpec, ticketSpec } from './edition.mjs';

const here = new URL('./', import.meta.url);
const output = resolve(process.argv[2] ?? 'test-results/ukiyoe-motion-windows');
const repo = fileURLToPath(new URL('../../', here));
const git = args => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim();
if (git(['status', '--porcelain', '--untracked-files=no'])) throw new Error('Commit tracked changes before generating an identified edition.');
const [head, tree] = git(['log', '-1', '--format=%H %T']).split(' ');
const pin = { editionId: 'ukiyoe-motion-windows-' + head.slice(0, 12), researchId: 'ukiyoe-phase2',
  head, tree, editionSpec, testSpec: ticketSpec, pullRequest: 76 };
const bundled = await build({
  entryPoints: [fileURLToPath(new URL('studio.mjs', here))],
  bundle: true,
  write: false,
  format: 'iife',
  target: ['es2022'],
  banner: { js: 'const offlineBase = document.baseURI;' },
  define: { 'import.meta.url': 'offlineBase' },
});
const style = await readFile(new URL('studio.css', here), 'utf8');
const content = await readFile(new URL('index.html', here), 'utf8');
const outputHTML = content
  .replace('id="edition-pin">null</script>', () => 'id="edition-pin">' + JSON.stringify(pin) + '</script>')
  .replace('<link rel="stylesheet" href="./studio.css">', () => '<style>\n' + style + '\n</style>')
  .replace('<script type="module" src="./studio.mjs"></script>', () => '<script defer src="./studio.js"></script>');
await mkdir(dirname(output), { recursive: true });
await mkdir(output);
async function copy(from, relative) {
  const destination = resolve(output, relative);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(new URL(from, here), destination, constants.COPYFILE_EXCL);
}
for (const name of ['README.md', 'ACCEPTANCE.md', 'START.cmd', 'START-LAN.cmd', 'serve-edition.mjs', 'STUDY.md', 'HANDOFF.md',
  'bench/evidence/render-comparison.md', 'bench/evidence/render-comparison.csv']) await copy(name, name);
const require = createRequire(import.meta.url);
const three = pathToFileURL(require.resolve('three'));
await copy(new URL('../LICENSE', three), 'LICENSE-Three.js.txt');
for (const name of ['fuji.jpg', 'wave.jpg']) await copy('../ukiyoe/reference/' + name, 'reference/' + name);
for (const film of films) {
  for (const asset of [film.source, film.poster, film.alternate]) {
    if (!asset) continue;
    if (!/^films\/[a-z\d-]+\.(webm|mp4|png|jpg)$/i.test(asset)) throw new Error('Unexpected film asset: ' + asset);
    await copy(asset, asset);
  }
}
await copy('films/motion-comparison.jpg', 'films/motion-comparison.jpg');
for (const file of ['fuji-print-comparison.png', 'wave-print-comparison.png']) {
  await copy('print/evidence/' + file, 'print/evidence/' + file);
}
await writeFile(resolve(output, 'studio.js'), bundled.outputFiles[0].text, { flag: 'wx' });
await writeFile(resolve(output, 'index.html'), outputHTML, { flag: 'wx' });
await writeFile(resolve(output, 'edition-pin.json'), JSON.stringify(pin, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(output + '\n');
