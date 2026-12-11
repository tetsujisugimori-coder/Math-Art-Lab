import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [directory, output, previous] = process.argv.slice(2);
if (!directory || !output || !previous) {
  throw new Error('Usage: node export-paper.mjs GIT_CHECKOUT NEW_OUTPUT_DIR PRIOR_WAVE_GEOMETRY');
}
const source = resolve(directory);
const git = (...args) => execFileSync('git', args, { cwd: source, encoding: 'utf8' }).trim();
const [head, tree] = git('show', '-s', '--format=%H%n%T', 'HEAD').split('\n');
const paths = ['geometry', 'landscapes', 'animals'].map(name => 'research/ukiyoe/' + name + '.mjs');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const blobs = {};
for (const path of paths) {
  const actual = await readFile(join(source, path));
  const tracked = execFileSync('git', ['show', 'HEAD:' + path], { cwd: source });
  const normalized = actual.toString('utf8').replaceAll('\r\n', '\n');
  assert.equal(normalized, tracked.toString('utf8'), 'Source differs from tracked blob: ' + path);
  blobs[path] = { git: git('rev-parse', 'HEAD:' + path), actualSha256: sha256(actual), gitBytesSha256: sha256(tracked) };
}

const load = path => import(pathToFileURL(join(source, path)).href);
const [{ WIDTH, HEIGHT, buildScene }, { fuji, wave }, { frog }] = await Promise.all(paths.map(load));
const old = JSON.parse(await readFile(previous, 'utf8'));
const workList = [
  [wave, { time: 0, level: 2, values: { ...wave.defaults } }],
  [fuji, { time: 0, level: 2, values: { ...fuji.defaults } }],
  [frog, { time: 0.43, level: 1, values: { ...frog.defaults } }],
];
await mkdir(output);
const descriptors = {};
for (const [work, settings] of workList) {
  const layers = buildScene(work, settings).map(({ id, label, method, shapes }) => ({ id, label, method, shapes }));
  const shapes = layers.reduce((count, row) => count + row.shapes.length, 0);
  const points = layers.reduce((sum, layer) => sum + layer.shapes.reduce((count, shape) => {
    assert.ok(shape.points.every(p => p.length === 2 && p.every(Number.isFinite)));
    return count + shape.points.length;
  }, 0), 0);
  const descriptor = {
    schema: 'mathematical-paper/1', workId: work.code, work: work.id, title: work.title, width: WIDTH, height: HEIGHT,
    source: { head, tree, blobs }, settings, layers, counts: { layers: layers.length, shapes, points },
    coordinateSystem: { sourceUnit: 'canvas-pixel', sourceOrigin: 'top-left', sourceY: 'down',
      modelUnit: 'metre', modelOrigin: 'sheet-centre', modelScale: .01, modelTopPlane: 'XY' },
  };
  if (work.id === 'wave') {
    assert.deepEqual(old.settings, settings);
    assert.deepEqual(old.layers, layers);
    descriptor.previous = { head: old.source.head, tree: old.source.tree, geometryIdentical: true };
  }
  const payload = JSON.stringify(descriptor);
  await mkdir(join(output, work.id));
  await writeFile(join(output, work.id, 'geometry.json'), payload + '\n', { flag: 'wx' });
  descriptors[work.id] = { ...descriptor.counts, sha256: sha256(payload + '\n'), ...descriptor.previous };
}
console.log(JSON.stringify({ node: process.version, time: new Date().toISOString(), source: { head, tree, blobs }, models: descriptors }, null, 2));
