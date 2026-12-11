import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [directory, reportFile] = process.argv.slice(2);
if (!directory || !reportFile) throw new Error('Usage: node verify-paper.mjs MODEL_ROOT NEW_REPORT_JSON');
const result = { node: process.version, testedAt: new Date().toISOString(), models: {} };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
for (const work of ['wave', 'fuji', 'frog']) {
  const folder = join(directory, work);
  const read = name => readFile(join(folder, name));
  const files = {};
  for (const name of ['geometry.json', 'measurements.json', 'light-measurements.json', 'paper.blend',
    'paper.glb', 'front.png', 'cut.png', 'stack.png', 'relief.png', 'fold.png', 'light-right.png']) {
    const bytes = await read(name);
    files[name] = { bytes: bytes.length, sha256: digest(bytes) };
    if (name.endsWith('.png')) {
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [608, 376]);
    }
  }
  assert.equal(new Set(Object.entries(files).filter(([name]) => name.endsWith('.png')).map(([, file]) => file.sha256)).size, 6);
  const source = JSON.parse(await read('geometry.json'));
  const metrics = JSON.parse(await read('measurements.json'));
  const light = JSON.parse(await read('light-measurements.json'));
  assert.equal(light.geometrySha256, files['geometry.json'].sha256);
  assert.equal(light.geometryVariant, 'fold');
  assert.deepEqual(light.original, [-light.new[0], light.new[1], light.new[2]]);
  const glb = await read('paper.glb');
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(4), 2);
  assert.equal(glb.readUInt32LE(8), glb.length);
  assert.equal(glb.toString('ascii', 16, 20), 'JSON');
  const jsonEnd = 20 + glb.readUInt32LE(12);
  const document = JSON.parse(glb.toString('utf8', 20, jsonEnd));
  assert.equal(glb.readUInt32LE(jsonEnd) + jsonEnd + 8, glb.length);
  assert.equal(glb.subarray(jsonEnd + 4, jsonEnd + 8).toString('hex'), '42494e00');
  assert.ok(!('images' in document), 'Unexpected raster dependencies in GLB');
  assert.ok(!document.buffers.some(buffer => buffer.uri));
  const shapeIds = new Set(source.layers.flatMap(layer => layer.shapes.map(shape => `${layer.id}:${shape.index}`)));
  const ids = new Set();
  let meshes = 0;
  for (const node of document.nodes) {
    if (node.mesh === undefined) continue;
    meshes += 1;
    assert.ok(shapeIds.has(node.extras['source-id']), 'Unexpected GLB source-id');
    assert.equal(node.extras.treatment, 'fold');
    ids.add(node.extras['source-id']);
  }
  assert.equal(meshes, (metrics.objects.fold['cut-surfaces'] ?? 0) + (metrics.objects.fold['ink-curves'] ?? 0));
  assert.equal(ids.size, shapeIds.size);
  for (const mesh of document.meshes) {
    for (const primitive of mesh.primitives) {
      if (primitive.mode !== undefined) assert.equal(primitive.mode, 4);
      const vertices = document.accessors[primitive.attributes.POSITION];
      assert.ok(vertices.count >= 3 && vertices.min.every(Number.isFinite) && vertices.max.every(Number.isFinite));
    }
  }
  result.models[work] = { source: source.source, differentStills: 6, light, glb: { meshes, sourcePaths: ids.size },
    editableBlendHash: files['paper.blend'].sha256, files };
}
await writeFile(reportFile, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(Object.fromEntries(Object.entries(result.models).map(([name, model]) => [name, model.glb])), null, 2));
