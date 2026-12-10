import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [sourceDirectory, output] = process.argv.slice(2);
if (!sourceDirectory || !output) {
  throw new Error('Usage: node export-wave.mjs REVISION_ROOT OUTPUT_JSON');
}

const lock = {
  head: 'c52880cae2b28cc48c5dd6aef387743cc606616c',
  tree: '96cc7b66eb6796006e1f8741612504c3d9e0dc92',
  blobs: {
    'research/ukiyoe/geometry.mjs': '39557451c7ebc0b0db8cd867b6b6126d9347c504',
    'research/ukiyoe/landscapes.mjs': 'b499f55ca69c4702f239fab0004d43a7bbcea352',
  },
};

for (const [file, expected] of Object.entries(lock.blobs)) {
  // Windows checkouts may convert the text EOLs while Git stores LF blobs.
  const source = await readFile(resolve(sourceDirectory, file), 'utf8');
  const bytes = Buffer.from(source.replaceAll('\r\n', '\n'));
  const blobHash = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (blobHash !== expected) throw new Error(`Wrong source blob for ${file}`);
}

const load = (name) => import(pathToFileURL(resolve(sourceDirectory, `research/ukiyoe/${name}.mjs`)).href);
const [{ WIDTH, HEIGHT, buildScene }, { wave }] = await Promise.all([load('geometry'), load('landscapes')]);
const settings = { time: 0, level: 2, values: wave.defaults };
const layers = buildScene(wave, settings).map(({ id, label, method, shapes }) => ({ id, label, method, shapes }));
const result = { schema: 1, work: wave.code, width: WIDTH, height: HEIGHT, source: lock, settings, layers };
await writeFile(output, `${JSON.stringify(result, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${layers.length} layers, ${layers.reduce((count, row) => count + row.shapes.length, 0)} shapes\n`);
