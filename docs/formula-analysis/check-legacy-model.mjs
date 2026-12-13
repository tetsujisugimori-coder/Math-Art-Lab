import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { platform, release } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { works, sourceRevision } from '../../research/formula-analysis/works.js';
import { evaluateFormula } from '../../research/formula-analysis/engine.js';

const [legacyWorktree] = process.argv.slice(2);
assert.ok(legacyWorktree, 'Usage: node docs/formula-analysis/check-legacy-model.mjs <legacy-worktree>');

const legacy = (filename) => resolve(legacyWorktree, 'research/ukiyoe', filename);
const expectedBlobs = {
  'animals.mjs': 'f424392674e76354415b622d750a97a8fcedee5b',
  'geometry.mjs': '39557451c7ebc0b0db8cd867b6b6126d9347c504',
};

for (const [filename, expected] of Object.entries(expectedBlobs)) {
  // Compare the Git blob bytes after accounting for line-ending conversion in a checkout.
  const source = Buffer.from((await readFile(legacy(filename), 'utf8')).replaceAll('\r\n', '\n'));
  const observed = createHash('sha1').update(`blob ${source.length}\0`).update(source).digest('hex');
  assert.equal(observed, expected, filename);
}

const original = await import(pathToFileURL(legacy('animals.mjs')));
const phases = [0, .1, .13, .27, .37, .52, .64, .78, .96, 1];
const tolerance = 2e-10;
const results = [];

for (const work of works) {
  const reference = original[work.id];
  assert.deepEqual([...new Set(work.formulas.map(({ partId }) => partId))], reference.parts.map(({ id }) => id), work.id);
  const editedValues = work.id === 'cat' ? { arch: -14, swing: .5, blink: .7 } : { jump: .78, trail: 1 };
  const cases = [reference.defaults, editedValues];
  let maximumDeviation = 0;
  let pointPairs = 0;
  let shapePairs = 0;
  for (const values of cases) {
    for (const phase of phases) {
      for (const part of reference.parts) {
        const expected = part.make({ ...values, time: phase });
        const actual = work.formulas.filter(({ partId }) => partId === part.id).flatMap((formula) => {
          const params = Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(formula.params, key)));
          const state = evaluateFormula(formula, phase * work.duration, work, { params });
          return state.visible ? state.elements : [];
        });
        const context = `${work.id}/${part.id} phase ${phase}`;
        assert.equal(actual.length, expected.length, context);
        actual.forEach((shape, index) => {
          const referenceShape = expected[index];
          assert.equal(shape.closed, referenceShape.closed, context);
          for (const key of ['fill', 'stroke', 'width', 'opacity']) {
            assert.equal(shape.style[key], referenceShape[key], `${context} ${key}`);
          }
          assert.equal(shape.points.length, referenceShape.points.length, context);
          shape.points.forEach(([x, y], pointIndex) => {
            const [expectedX, expectedY] = referenceShape.points[pointIndex];
            const deviation = Math.hypot(x - expectedX, y - expectedY);
            assert.ok(deviation < tolerance, `${context} point ${pointIndex} deviation ${deviation}`);
            maximumDeviation = Math.max(maximumDeviation, deviation);
            pointPairs++;
          });
          shapePairs++;
        });
      }
    }
  }
  results.push({
    artworkId: work.id, partCases: reference.parts.length * phases.length * cases.length,
    formulaRecords: work.formulas.length, renderElements: work.formulas.reduce((count, formula) => count + formula.elements.length, 0),
    shapePairs, pointPairs, maximumDeviation, cases,
  });
}

console.log(JSON.stringify({
  outcome: 'PASS', sourceRevision, sourceBlobs: expectedBlobs,
  scope: 'Source shape parity: part and shape order, visibility, path closure, style and sampled coordinates',
  environment: { platform: platform(), osRelease: release(), node: process.version, timestamp: new Date().toISOString() },
  tolerance, phases, results,
}, null, 2));
