import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { platform, release } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateFormula } from '../../research/formula-analysis/engine.js';
import { ukiyoeWorks } from '../../research/formula-analysis/ukiyoe-works.js';

const [legacyRoot] = process.argv.slice(2);
assert.ok(legacyRoot, 'Usage: node docs/formula-analysis-phase2/check-ukiyoe-model.mjs <legacy-worktree>');
const sourceRevision = '1af9119e99b922e88c2446a33aec7a39721b4628';
const sourceBlobs = {
  'landscapes.mjs': 'b499f55ca69c4702f239fab0004d43a7bbcea352',
  'people.mjs': 'e12658b2a80972e7358d8cdc763fcf31dece670c',
  'geometry.mjs': '39557451c7ebc0b0db8cd867b6b6126d9347c504',
};
const sourcePath = (filename) => resolve(legacyRoot, 'research/ukiyoe', filename);
for (const [filename, expected] of Object.entries(sourceBlobs)) {
  const buffer = Buffer.from((await readFile(sourcePath(filename), 'utf8')).replaceAll('\r\n', '\n'));
  const oid = createHash('sha1').update(`blob ${buffer.length}\0`).update(buffer).digest('hex');
  assert.equal(oid, expected, filename);
}

const originals = {
  ...await import(pathToFileURL(sourcePath('landscapes.mjs'))),
  ...await import(pathToFileURL(sourcePath('people.mjs'))),
};
const alternate = {
  wave: { spray: .75 }, fuji: { peak: 105 }, faces: originals.expressions.驚き,
  dance: { energy: 1.3, cloth: .3 }, ghost: { haunt: 1.61, jaw: 1.2 },
};
const phases = [0, .1, .27, .37, .52, .64, .78, .96, 1];
const tolerance = 2e-9;
const results = [];

for (const work of ukiyoeWorks) {
  const { id, duration, formulas } = work;
  const original = originals[id];
  assert.deepEqual([...new Set(formulas.map(({ partId }) => partId))], original.parts.map(({ id }) => id), id);
  const cases = [original.defaults, alternate[id]];
  let maxDeviation = 0;
  let pointPairs = 0;
  let shapePairs = 0;
  for (const values of cases) {
    for (const phase of phases) {
      for (const part of original.parts) {
        const context = `${id}/${part.id} phase ${phase}`;
        const shapes = part.make({ ...values, time: phase, level: 3 });
        const observed = formulas.filter(({ partId }) => partId === part.id).flatMap((formula) => {
          const params = Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(formula.params, key)));
          return evaluateFormula(formula, phase * duration, work, { params }).elements;
        });
        assert.equal(observed.length, shapes.length, context);
        observed.forEach(({ closed, style, points }, shapeIndex) => {
          const reference = shapes[shapeIndex];
          assert.equal(closed, reference.closed, context);
          for (const key of ['fill', 'stroke', 'width', 'opacity']) assert.equal(style[key], reference[key], context);
          assert.equal(points.length, reference.points.length, context);
          points.forEach(([x, y], index) => {
            const [referenceX, referenceY] = reference.points[index];
            const difference = Math.hypot(x - referenceX, y - referenceY);
            assert.ok(difference < tolerance, `${context} shape=${shapeIndex} sample=${index} difference=${difference}`);
            maxDeviation = Math.max(maxDeviation, difference);
            pointPairs++;
          });
          shapePairs++;
        });
      }
    }
  }
  const categories = Object.fromEntries(Object.entries(Object.groupBy(formulas, ({ kind }) => kind)).map(([kind, items]) => [kind, items.length]));
  results.push({
    id, parts: original.parts.length, formulaRecords: formulas.length, shapePairs, pointPairs, maxDeviation,
    motionRecords: formulas.filter(({ motion }) => motion.length > 0).length, categories, cases,
  });
}

console.log(JSON.stringify({
  verdict: 'PASS', sourceRevision, sourceBlobs, sourceLevel: 3, tolerance, phases,
  scope: 'Fixed source parity for part and shape order, path closure, style values and sampled coordinates',
  environment: { platform: platform(), osRelease: release(), node: process.version, timestamp: new Date().toISOString() },
  results,
}, null, 2));
