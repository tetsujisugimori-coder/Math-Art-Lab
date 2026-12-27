import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateFormula} from '../../research/formula-analysis/engine.js';
import {analysisStatus, comparePrediction, predictImpact, probeFormula} from '../../research/formula-analysis/phase4-analysis.js';
import {moveStep, naturalTimeline, openTimeline, timelineSteps} from '../../research/formula-analysis/phase4-timeline.js';
import {assemblyFrame, assemblySteps} from '../../research/formula-analysis/presentation.js';
import {FrameStreams, LatestJobGate} from '../../research/formula-analysis/streams.js';
import {makeSynthetic} from '../../research/formula-analysis/synthetic.js';
import {works} from '../../research/formula-analysis/works.js';

const [cat] = works;
const synthetic = makeSynthetic(100);

test('AZ-1: freshness ties the committed comparison to its own endpoints and epoch', () => {
  const streams = new FrameStreams();
  const job = streams.issue(1, 'cat');
  assert.equal(streams.accept(job, 'cat'), true);
  const comparison = {...job, a: 0, b: .5, condition: 'light'};
  assert.deepEqual(analysisStatus(streams, comparison, 1, 'cat', true),
    {state: 'settled', drawTime: 1, analysisTime: 1, a: 0, b: .5, condition: 'light'});
  assert.equal(analysisStatus(streams, comparison, 1.5, 'cat', true).state, 'older');
  streams.reset();
  assert.equal(analysisStatus(streams, comparison, 1, 'cat', false).state, 'unobserved');
});

test('AZ-2: reject forged, reversed, duplicated and canceled jobs before committing', () => {
  const streams = new FrameStreams();
  const a = streams.issue(1, 'm');
  const b = streams.issue(2, 'm');
  for (const job of [a, {...b, serial: b.serial + 1}, {...b, time: 500}]) assert.equal(streams.accept(job, 'm'), false);
  assert.equal(streams.accept(b, 'm'), true);
  assert.equal(streams.accept(b, 'm'), false);
  const gate = new LatestJobGate();
  const earlier = gate.issue(.2, 'original');
  const latest = gate.issue(.4, 'original');
  assert.equal(gate.accept(earlier), false);
  assert.equal(gate.accept({...latest, model: 'edited'}), false);
  assert.equal(gate.accept(structuredClone(latest)), true);
  assert.equal(gate.accept(latest), false);
  const pending = gate.issue(.5, 'original');
  gate.reset();
  assert.equal(gate.accept(pending), false);
});

test('AZ-3: explicit time boundaries reveal short events between fixed sampling points', () => {
  const fixed = synthetic.formulas[1];
  const narrow = {...fixed, motion: ['time'], parameterExpressions: {pulse: ['case', ['<', 't', .149], 0,
    ['case', ['<', 't', .151], 1, 0]]}};
  assert.ok(Array.from({length: 17}, (_, n) => evaluateFormula(narrow, n / 16, synthetic).effective.pulse).every((v) => v === 0));
  const record = probeFormula(synthetic, narrow, undefined, undefined, 0, 1);
  assert.equal(record.status, 'returned');
  assert.equal(record.at, .149);
  const hidden = {...fixed, motion: ['time'], parameterExpressions: {pulse: ['max', 0, ['-', .00002, ['^', ['-', 't', .15051], 2]]]}};
  assert.equal(probeFormula(synthetic, hidden, undefined, undefined, 0, 1).status, 'unobserved');
  assert.equal(probeFormula(synthetic, fixed, undefined, undefined, 0, 1).status, 'fixed');
  assert.equal(probeFormula(synthetic, fixed, undefined, {params: {a: 3}}, 0, 1).status, 'unobserved');
});

test('BE: blink dependencies predict opening and geometry at a fixed time, while stationary scope may not change', () => {
  const blink = cat.formulas.find((formula) => formula.params.blink === 1);
  assert.ok(blink);
  const closed = 1.776;
  const edit = {params: {blink: .5}};
  const forecast = predictImpact(cat, blink, undefined, closed, 'blink');
  assert.ok(forecast.derived.includes('opening'));
  assert.ok(forecast.elements.length);
  const hit = comparePrediction(cat, blink, undefined, edit, closed, forecast);
  assert.equal(hit.verdict, 'match');
  assert.ok(hit.categories.includes('coordinates'));
  assert.equal(comparePrediction(cat, blink, undefined, edit, 0,
    predictImpact(cat, blink, undefined, 0, 'blink')).verdict, 'unchanged');
  const formula = synthetic.formulas[1], constant = {expression: 777};
  assert.equal(predictImpact(synthetic, formula, constant, 0, 'a').predicted, false);
});

test('BG: edits and wait times round trip, with complete output in original paint order', () => {
  const steps = assemblySteps(cat, 'element', 'paint');
  const natural = naturalTimeline(cat, steps);
  const moved = moveStep(natural, 0, 1);
  moved.steps[0] = {...moved.steps[0], hold: 2};
  const restored = openTimeline(JSON.parse(JSON.stringify(moved)), cat, steps);
  assert.equal(restored.steps[0].hold, 2);
  const edited = timelineSteps(steps, restored);
  assert.notEqual(assemblyFrame(edited, 1).key, assemblyFrame(steps, 1).key);
  const authored = steps.flatMap(({elements}) => elements);
  const final = assemblyFrame(edited, edited.length);
  assert.deepEqual(authored.filter((id) => final.shown.has(id)), authored);
  assert.equal(final.focused.size, 0);
  assert.throws(() => openTimeline({...moved, model: 'obsolete'}, cat, steps), RangeError);
  assert.throws(() => openTimeline({...moved, steps: moved.steps.map(() => moved.steps[0])}, cat, steps), RangeError);
});
