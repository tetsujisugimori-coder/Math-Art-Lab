import { readFile, mkdir, copyFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { build } from 'esbuild';

const here = new URL('./', import.meta.url);
const output = resolve(process.argv[2] ?? 'test-results/ukiyoe-windows');
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('studio.mjs', here))],
  bundle: true, write: false, format: 'iife', target: ['es2022'],
  banner: { js: 'const ukiyoeBase = document.baseURI;' },
  define: { 'import.meta.url': 'ukiyoeBase' },
});
const template = await readFile(new URL('index.html', here), 'utf8');
const style = await readFile(new URL('studio.css', here), 'utf8');
const script = bundle.outputFiles[0].text;
const page = template
  .replace('<link rel="stylesheet" href="./studio.css">', () => '<style>\n' + style + '\n</style>')
  .replace('<script type="module" src="./studio.mjs"></script>', () => '<script defer src="./studio.js"></script>')
  .replaceAll('href="../../"', 'href="https://github.com/tetsujisugimori-coder/Math-Art-Lab"');
await mkdir(resolve(output, 'reference'), { recursive: true });
for (const filename of ['START.cmd', 'reference/fuji.jpg', 'reference/wave.jpg', 'README.md']) {
  await copyFile(new URL(filename, here), resolve(output, filename));
}
await writeFile(resolve(output, 'index.html'), page);
await writeFile(resolve(output, 'studio.js'), script);
process.stdout.write(output + '\n');
