import test from 'node:test';
import assert from 'node:assert/strict';
import {compare, compareCoordinates, evaluateFormula, validateEdit, validateSettings} from '../../research/formula-analysis/engine.js';
import {Journal, historyLimit} from '../../research/formula-analysis/history.js';
import {assemblyFrame, assemblySteps, dependencies} from '../../research/formula-analysis/presentation.js';
import {works} from '../../research/formula-analysis/works.js';
import {ukiyoeWorks} from '../../research/formula-analysis/ukiyoe-works.js';

const [cat, frog] = works;
const eyes = cat.formulas.find((formula) => formula.id === 'cat-eyes-01');
const ripple = frog.formulas.find((formula) => formula.id === 'frog-water-01');

test('P2-3: same-time input propagates through effective coefficient to SVG coordinates', () => {
  const before = evaluateFormula(eyes, 1.776, cat);
  const after = evaluateFormula(eyes, 1.776, cat, validateEdit(eyes, {params: {blink: .5}}, cat));
  assert.ok(Math.abs(before.effective.opening - .06) < 1e-12);
  assert.ok(Math.abs(after.effective.opening - .53) < 1e-12);
  assert.deepEqual(compare(before, after).map(({key}) => key), ['coefficients', 'effective']);
  assert.ok(compareCoordinates(before, after).after.maxDisplacement > 3);
  const graph = dependencies(eyes);
  for (const edge of [['blink', 'opening'], ['phase', 'opening'], ['opening', '局所形状'], ['局所形状', '描画座標']]) {
    assert.ok(graph.some((actual) => actual[0] === edge[0] && actual[1] === edge[1]));
  }
});

test('P2-1: recorded edit states survive later changes, generation mismatch and capacity', () => {
  const history = new Journal(cat);
  const old = {};
  const changed = { [eyes.id]: {params: {blink: 0}} };
  const item = history.append({kind: 'motion', before: old, after: old, a: 0, b: 1.776, condition: 'art', name: '動作',
    count: 8, summary: ['時間変数', '実効値']});
  history.append({kind: 'edit', before: old, after: changed, a: 1.776, b: 1.776, condition: 'art', name: '編集',
    count: 1, summary: ['入力係数', '実効値']});
  const data = JSON.parse(JSON.stringify(history.data()));
  assert.throws(() => Journal.open({...data, model: 'formula-studio/2.0/cat'}, cat));
  const restored = Journal.open(data, cat);
  const replay = restored.resolve(item.id);
  const observed = evaluateFormula(eyes, replay.b, cat, replay.after[eyes.id]);
  assert.ok(Math.abs(observed.effective.opening - .06) < 1e-12);
  assert.equal(restored.generations.get(restored.editCursor)[eyes.id].params.blink, 0);
  for (let i = 0; i < historyLimit + 3; i++) history.append({kind: 'motion', before: changed, after: changed, a: 0, b: 1,
    condition: 'art', name: '動作', count: 1, summary: ['時間変数']});
  assert.equal(history.entries.length, historyLimit);
  assert.throws(() => history.resolve(item.id));
});

test('P2-2: rejects a spike between all of the legacy x samples, excessive input and a partial settings update', () => {
  const spike = ['*', 101, 100, ['sin', ['*', 2 * Math.PI * 27 / 67, ['-', 'x', 30]]]];
  const x = 30 + 67 / (4 * 27);
  assert.ok(Math.abs(10100 * Math.sin(2 * Math.PI * 27 * (x - 30) / 67) - 10100) < 1e-9);
  assert.throws(() => validateEdit(ripple, {expression: spike}, frog), /安全範囲/);
  assert.throws(() => validateEdit(ripple, {expression: ['/', 1, 0]}, frog));
  assert.throws(() => validateEdit(ripple, {expression: ['*', Infinity, 'x']}, frog));
  const old = evaluateFormula(ripple, 0, frog);
  const other = frog.formulas.find((formula) => formula.id === 'frog-water-02');
  assert.throws(() => validateSettings({schemaVersion: 1, artworkId: frog.id,
    edits: {[ripple.id]: {expression: ['*', .5, 'x']}, [other.id]: {expression: spike}}}, frog));
  assert.deepEqual(evaluateFormula(ripple, 0, frog), old);
});

test('P2-2: rejects a finite but oversized displacement strictly between legacy t checkpoints', () => {
  const p = 'phase';
  const formula = {...ripple, motion: ['time'], params: {...ripple.params, offsetStrength: 1},
    paramLimits: {...ripple.paramLimits, offsetStrength: [0, 1000, 1]},
    parameterExpressions: {shift: ['*', 'offsetStrength', 1000, p, ['-', p, .37], ['-', p, .5], ['-', p, 1]]},
    localExpressions: [1, 0, 0, 1, 'shift', 0]};
  for (const phase of [0, .37, .5, 1]) {
    assert.doesNotThrow(() => evaluateFormula(formula, frog.duration * phase, frog, {params: {offsetStrength: 1000}}));
  }
  assert.throws(() => evaluateFormula(formula, frog.duration * .8, frog, {params: {offsetStrength: 1000}}), /有限値/);
  assert.throws(() => validateEdit(formula, {params: {offsetStrength: 1000}}, frog), /安全範囲/);
});

test('construction modes expose all elements exactly once and retain the artwork identity', () => {
  for (const work of [...works, ...ukiyoeWorks]) {
    const count = work.formulas.reduce((sum, formula) => sum + formula.elements.length, 0);
    for (const mode of ['formula', 'element', 'part', 'layer', 'kind']) {
      const steps = assemblySteps(work, mode, 'learn');
      assert.equal(steps.flatMap((step) => step.elements).length, count);
      assert.equal(assemblyFrame(steps, steps.length).shown.size, count);
      assert.equal(assemblyFrame(steps, 0).shown.size, 0);
    }
  }
});
