import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SEGMENTS, materials, samples, stylize, pixel, validatedSettings, defaults, effects } from './geometry.mjs';

test('unit circle and other closed curves, exact domains and finiteness', () => {
  for (const id of Object.keys(materials)) {
    const points = samples(id);
    assert.equal(points.length, SEGMENTS + 1);
    assert.ok(points.flat().every(Number.isFinite));
    assert.deepEqual(samples(id), points);
    if (id !== 'line') assert.ok(Math.hypot(...points[0].map((v,i)=>v-points.at(-1)[i])) < 2e-15);
  }
  for (const xy of samples('circle').concat(samples('inversion'))) {
    assert.ok(Math.abs(Math.hypot(...xy)-1) < 2e-15);
  }
  assert.deepEqual(samples('line')[0], [-1,-0.45]);
  assert.deepEqual(samples('line').at(-1), [1,0.45]);
  assert.deepEqual(pixel([1,1]), [384,96]);
});

test('decorations preserve canonical points, displacement is explicit and non-mutating', () => {
  const points = samples('circle');
  const original = structuredClone(points);
  for (const effect of Object.keys(effects)) {
    const result = stylize(points, {...defaults,effects:[effect],strength:1});
    if (effect === 'displacement') assert.notDeepEqual(result,original);
    else assert.deepEqual(result,original);
  }
  assert.deepEqual(points,original);
});

test('settings round-trip and reject unknown fields that affect rendering', () => {
  assert.deepEqual(validatedSettings(JSON.parse(JSON.stringify(defaults))), defaults);
  for (const patch of [{ renderer:'__proto__' },{material:'constructor'},{ level:5 },{ effects:['unknown'] },{ strength:Infinity }]) {
    assert.throws(() => validatedSettings({...defaults,...patch}));
  }
});
