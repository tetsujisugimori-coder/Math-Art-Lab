import assert from 'node:assert/strict';
import test from 'node:test';
import { compare, evaluateFormula, expressionLatex, validateEdit, validateSettings } from '../../research/formula-analysis/engine.js';
import { works } from '../../research/formula-analysis/works.js';
import { catEar, catEyeVerticalLandmark, frogBodyStartAtApex, originalWorks } from './independent-oracle.mjs';

const cat = works.find(({id}) => id === 'cat');
const frog = works.find(({id}) => id === 'frog');
const formula = (work, suffix) => work.formulas.find(({id}) => id === work.id + '-' + suffix);

function assertPoint(actual, expected, context, tolerance = 1e-8) {
  assert.ok(actual && expected && actual.length === 2 && expected.length === 2, context);
  assert.ok(actual.every((n, i) => Math.abs(n - expected[i]) <= tolerance),
    context + ': expected ' + expected.join(', ') + '; actual ' + actual.join(', '));
}

test('cat head, lid and frog apex match independently derived landmarks', () => {
  const head = evaluateFormula(formula(cat, 'head-01'), 0, cat).elements[0];
  assertPoint(head.points[4], catEar(.25), 'cat first ear segment u=.25');
  assertPoint(head.points[8], catEar(.5), 'cat first ear segment u=.5');

  const eye = formula(cat, 'eyes-01');
  assertPoint(evaluateFormula(eye, 0, cat).elements[0].points[12], catEyeVerticalLandmark(false), 'cat eye u=pi/2 at t=0');
  const blinkPeak = .37 * cat.duration;
  assertPoint(evaluateFormula(eye, blinkPeak, cat).elements[0].points[12], catEyeVerticalLandmark(true), 'cat eye u=pi/2 at blink peak');

  const body = evaluateFormula(formula(frog, 'body-01'), .52 * frog.duration, frog).elements[0];
  assertPoint(body.rawPoints[0], [-90, 6], 'frog body first point before applying parent transform');
  assertPoint(body.points[0], frogBodyStartAtApex(), 'frog body first point at apex');
});

test('full original cat and frog paths, sampling and paint order match the pinned source', async () => {
  const original = await originalWorks();
  for (const work of [cat, frog]) {
    const reference = original[work.id];
    for (const fraction of [0, .17, .25, .37, .52, .77, .79, 1]) {
      const sourceShapes = reference.parts.flatMap((part) => part.make({...reference.defaults, time: fraction}));
      const results = work.formulas
        .map((definition) => evaluateFormula(definition, fraction * work.duration, work))
        .filter(({visible}) => visible)
        .flatMap(({elements}) => elements);
      assert.equal(results.length, sourceShapes.length, work.id + ' path count at ' + fraction);
      results.forEach((actual, index) => {
        const expected = sourceShapes[index];
        const tag = work.id + ' ' + fraction + ' ' + actual.id;
        assert.equal(actual.closed, expected.closed, tag + ' closed');
        assert.deepEqual(actual.style, {
          fill: expected.fill, stroke: expected.stroke, width: expected.width, opacity: expected.opacity,
        }, tag + ' style');
        assert.equal(actual.points.length, expected.points.length, tag + ' point count');
        actual.points.forEach((point, i) => assertPoint(point, expected.points[i], tag + ' point ' + i));
      });
    }
  }
});

test('time effects and parent transforms have distinct classifications and cycle endpoints compare equal', () => {
  const eye = formula(cat, 'eyes-01');
  const initial = evaluateFormula(eye, 0, cat);
  const peak = evaluateFormula(eye, .37 * cat.duration, cat);
  assert.deepEqual(compare(initial, peak).map(({key}) => key), ['time', 'effective']);
  assert.deepEqual(compare(initial, evaluateFormula(eye, cat.duration, cat)), []);
  assert.notEqual(initial.effective.opening, peak.effective.opening);

  const body = formula(frog, 'body-01');
  const waiting = evaluateFormula(body, 0, frog);
  const apex = evaluateFormula(body, .52 * frog.duration, frog);
  assert.deepEqual(waiting.elements[0].rawPoints, apex.elements[0].rawPoints);
  assert.ok(compare(waiting, apex).some(({key}) => key === 'parent'));
  assert.ok(compare(waiting, apex).every(({key}) => !['expression', 'coefficients', 'domain'].includes(key)));
  assert.deepEqual(apex, evaluateFormula(body, .52 * frog.duration, frog), 'direct seek is deterministic');
});

test('static expression, domain and input edits are classified; settings restore without changing the original', () => {
  const graph = frog.formulas.find((entry) => entry.partId === 'water' && entry.elements[0].geometry.kind === 'explicit');
  const initial = evaluateFormula(graph, 0, frog);
  const [lo, hi] = graph.domain;
  const domain = [lo + (hi - lo) * .25, hi];
  const domainEdit = validateEdit(graph, {domain}, frog);
  assert.deepEqual(compare(initial, evaluateFormula(graph, 0, frog, domainEdit)).map(({key}) => key), ['domain']);
  const expression = ['+', 11, ['*', 2, 'x']];
  const settings = validateSettings(JSON.parse(JSON.stringify({schemaVersion: 1, artworkId: 'frog',
    edits: {[graph.id]: {expression, domain}}})), frog);
  const edited = evaluateFormula(graph, 0, frog, settings[graph.id]);
  assert.deepEqual(compare(initial, edited).map(({key}) => key), ['expression', 'domain']);
  assertPoint(edited.elements[0].points[0], [domain[0], 11 + 2 * domain[0]], 'edited graph equation');
  assert.match(expressionLatex(edited.elements[0].geometry), /11/);
  assert.deepEqual(initial, evaluateFormula(graph, 0, frog));

  const shoulder = formula(cat, 'body-01');
  const oldBody = evaluateFormula(shoulder, 0, cat);
  const edit = validateEdit(shoulder, {params: {arch: 13}}, cat);
  assert.deepEqual(compare(oldBody, evaluateFormula(shoulder, 0, cat, edit)).map(({key}) => key), ['coefficients']);
  assert.throws(() => validateEdit(shoulder, {params: {arch: NaN}}, cat));
  assert.throws(() => validateEdit(shoulder, {params: {arch: 100}}, cat));
  assert.throws(() => validateEdit(graph, {domain: [hi, lo]}, frog));
  assert.throws(() => validateEdit(graph, {expression: ['constructor', 'x']}, frog));
  let formulaTree = 'x';
  for (let i = 0; i < 12; i++) formulaTree = ['sin', formulaTree];
  assert.throws(() => validateEdit(graph, {expression: formulaTree}, frog));
  assert.throws(() => validateSettings({schemaVersion: 1, artworkId: 'cat', edits: {}}, frog));
});
